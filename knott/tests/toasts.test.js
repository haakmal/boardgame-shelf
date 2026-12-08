import test from 'node:test';
import assert from 'node:assert/strict';
import { createToast } from '../workbench/toasts.js';

function harness({ reducedMotion = false, animate = true } = {}) {
  let clock = 0, sequence = 0;
  const tasks = new Map(), animations = [];
  class Element {
    constructor() { this.events = new Map(); this.attributes = {}; this.dataset = {}; this.textContent = ''; this.hidden = true; }
    addEventListener(type, callback) { const callbacks = this.events.get(type) || []; callbacks.push(callback); this.events.set(type, callbacks); }
    removeEventListener(type, callback) { this.events.set(type, this.events.get(type).filter(fn => fn !== callback)); }
    fire(type, event = {}) { for (const callback of this.events.get(type) || []) callback(event); }
    setAttribute(key, value) { this.attributes[key] = String(value); }
  }
  const root = new Element(), message = new Element(), close = new Element(), progress = new Element();
  const before = { focused: false, focus() { this.focused = true; doc.activeElement = this; } };
  const doc = { activeElement: before, defaultView: { matchMedia: () => ({ matches: reducedMotion }) } };
  root.ownerDocument = doc;
  root.querySelector = selector => ({ '#toast-message': message, '#toast-close': close, '[data-toast-progress]': progress })[selector];
  root.contains = node => [message, close, progress].includes(node);
  root.matches = selector => selector === ':hover' && root.hovered;
  root.getBoundingClientRect = () => ({ width: 400, height: 80 });
  if (animate) progress.animate = (frames, options) => {
    const animation = { frames, options, state: 'running', pause() { this.state = 'paused'; }, play() { this.state = 'running'; }, cancel() { this.state = 'cancelled'; } };
    animations.push(animation);
    return animation;
  };
  const toast = createToast(root, {
    now: () => clock,
    schedule(callback, delay) { const id = ++sequence; tasks.set(id, { callback, time: clock + delay }); return id; },
    cancel(id) { tasks.delete(id); }
  });
  function advance(milliseconds) {
    const end = clock + milliseconds;
    while (tasks.size) {
      const [id, next] = [...tasks.entries()].sort((a, b) => a[1].time - b[1].time)[0];
      if (next.time > end) break;
      clock = next.time; tasks.delete(id); next.callback();
    }
    clock = end;
  }
  return {
    toast, root, message, close, progress, doc, before, tasks, animations, advance,
    hover(value) { root.hovered = value; root.fire(value ? 'mouseenter' : 'mouseleave'); },
    focus(value) { doc.activeElement = value ? close : before; root.fire(value ? 'focusin' : 'focusout', { relatedTarget: doc.activeElement }); }
  };
}

test('one notification lasts ten seconds and uses a literal, accessible message', () => {
  const h = harness();
  h.toast.show('<img src=x onerror=alert(1)>', { kind: 'error' });
  assert.equal(h.message.textContent, '<img src=x onerror=alert(1)>');
  assert.equal(h.message.attributes.role, 'alert');
  assert.equal(h.message.attributes['aria-live'], 'assertive');
  assert.equal(h.root.dataset.kind, 'error');
  assert.equal(h.progress.attributes.width, '398');
  assert.equal(h.progress.attributes.height, '78');
  assert.equal(h.animations[0].options.duration, 10000);
  assert.equal(h.animations[0].state, 'running');
  h.advance(9999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
  assert.equal(h.animations[0].state, 'cancelled');
});

test('hover pauses the countdown and border, then resumes the remaining time', () => {
  const h = harness(); h.toast.show('Saved', { kind: 'success' });
  h.advance(3000); h.hover(true);
  assert.equal(h.animations[0].state, 'paused');
  h.advance(50000); assert.equal(h.root.hidden, false);
  assert.equal(h.tasks.size, 0);
  h.hover(false); assert.equal(h.animations[0].state, 'running');
  h.advance(6999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
});

test('keyboard focus pauses independently of hover; moving inside does not resume', () => {
  const h = harness(); h.toast.show('Check this');
  h.advance(2000); h.hover(true); h.focus(true);
  h.hover(false); h.advance(50000);
  assert.equal(h.root.hidden, false); assert.equal(h.tasks.size, 0);
  h.root.fire('focusout', { relatedTarget: h.message });
  assert.equal(h.tasks.size, 0);
  h.focus(false); h.advance(7999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
});

test('close dismisses immediately, cancels the old timer and restores prior focus', () => {
  const h = harness(); h.toast.show('First');
  let hidden = h.root.hidden;
  Object.defineProperty(h.root, 'hidden', {
    get: () => hidden,
    set(value) { hidden = value; if (value) h.doc.activeElement = null; }
  }); // A browser may move focus as soon as display:none takes effect.
  h.advance(2000); h.focus(true); h.close.fire('click');
  assert.equal(h.root.hidden, true); assert.equal(h.tasks.size, 0);
  assert.equal(h.before.focused, true);
  h.toast.show('Next'); h.advance(9999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
});

test('a new message replaces the old one and resets the single countdown', () => {
  const h = harness(); h.toast.show('First'); h.advance(9000);
  h.toast.show('Second', { kind: 'success' });
  assert.equal(h.message.textContent, 'Second');
  assert.equal(h.root.dataset.kind, 'success');
  assert.equal(h.message.attributes.role, 'status');
  assert.equal(h.tasks.size, 1); assert.equal(h.animations[0].state, 'cancelled');
  h.advance(9999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
});

test('replacement while hovered stays paused; reopening after dismissal rechecks hover', () => {
  const h = harness(); h.toast.show('First'); h.advance(4000); h.hover(true);
  h.toast.show('Second'); h.advance(50000); assert.equal(h.root.hidden, false);
  h.hover(false); h.advance(9999); assert.equal(h.root.hidden, false);
  h.advance(1); assert.equal(h.root.hidden, true);
  h.toast.show('Third'); h.hover(true); h.close.fire('click');
  h.root.hovered = false; // Hidden elements may not receive a mouseleave event.
  h.toast.show('Fourth'); h.advance(10000); assert.equal(h.root.hidden, true);
});

test('reduced motion and browsers without animation retain the full timer and close control', () => {
  for (const options of [{ reducedMotion: true }, { animate: false }]) {
    const h = harness(options); h.toast.show('Plain border');
    assert.equal(h.animations.length, 0);
    h.advance(10000); assert.equal(h.root.hidden, true);
    h.toast.show('Dismiss'); h.close.fire('click'); assert.equal(h.root.hidden, true);
  }
});

test('Escape closes only the toast receiving keyboard input; destruction removes listeners', () => {
  const h = harness(); h.toast.show('Message');
  let prevented = false, stopped = false;
  h.root.fire('keydown', { key: 'Escape', preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } });
  assert.equal(prevented, true); assert.equal(stopped, true); assert.equal(h.root.hidden, true);
  h.toast.show('Message'); h.toast.destroy();
  assert.equal(h.tasks.size, 0); assert.equal(h.root.hidden, true);
  assert.equal([...h.root.events.values()].flat().length, 0);
  assert.equal([...h.close.events.values()].flat().length, 0);
});
