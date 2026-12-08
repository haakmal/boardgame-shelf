// One notification, with a countdown that pauses while it is being read.
export function createToast(root, {
  duration = 10000,
  now = () => globalThis.performance.now(),
  schedule = (callback, delay) => globalThis.setTimeout(callback, delay),
  cancel = timer => globalThis.clearTimeout(timer)
} = {}) {
  const message = root.querySelector('#toast-message');
  const close = root.querySelector('#toast-close');
  const progress = root.querySelector('[data-toast-progress]');
  const doc = root.ownerDocument || globalThis.document;
  const view = doc?.defaultView || globalThis;
  const pauses = new Set();
  const listeners = [];
  let timer, animation, remaining = duration, started = 0, visible = false, previousFocus;
  const within = node => !!node && (root === node || root.contains?.(node));

  function listen(node, event, handler) {
    node?.addEventListener(event, handler);
    listeners.push(() => node?.removeEventListener?.(event, handler));
  }
  function stopTimer() {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  }
  function resizeBorder() {
    if (!progress || !root.getBoundingClientRect) return;
    const { width, height } = root.getBoundingClientRect();
    progress.setAttribute('width', Math.max(0, width - 2));
    progress.setAttribute('height', Math.max(0, height - 2));
  }
  function dismiss() {
    const restoreFocus = within(doc?.activeElement);
    stopTimer();
    animation?.cancel();
    animation = undefined;
    visible = false;
    root.hidden = true;
    if (restoreFocus) previousFocus?.focus?.();
  }
  function resume() {
    if (!visible || pauses.size || timer !== undefined) return;
    if (remaining <= 0) { dismiss(); return; }
    started = now();
    timer = schedule(dismiss, remaining);
    timer?.unref?.(); // Node test harnesses need not wait for a browser notification.
    animation?.play();
  }
  function pause(reason) {
    if (!pauses.size && timer !== undefined) {
      remaining = Math.max(0, remaining - (now() - started));
      stopTimer();
      animation?.pause();
    }
    pauses.add(reason);
  }
  function release(reason) {
    pauses.delete(reason);
    resume();
  }
  function show(text, { kind = 'info' } = {}) {
    stopTimer();
    animation?.cancel();
    animation = undefined;
    if (!within(doc?.activeElement)) previousFocus = doc?.activeElement;
    remaining = duration;
    visible = true;
    root.dataset.kind = ['success', 'error'].includes(kind) ? kind : 'info';
    message.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    message.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
    root.hidden = false;
    message.textContent = String(text);
    resizeBorder();
    // Recheck state after showing: dismissing a hovered toast need not fire mouseleave.
    if (root.matches) root.matches(':hover') ? pauses.add('hover') : pauses.delete('hover');
    within(doc?.activeElement) ? pauses.add('focus') : pauses.delete('focus');
    if (progress?.animate && !view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      animation = progress.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 1 }], {
        duration, easing: 'linear', fill: 'forwards'
      });
      animation.pause();
      animation.currentTime = 0;
    }
    resume();
  }

  listen(root, 'mouseenter', () => pause('hover'));
  listen(root, 'mouseleave', () => release('hover'));
  listen(root, 'focusin', () => pause('focus'));
  listen(root, 'focusout', event => { if (!within(event.relatedTarget)) release('focus'); });
  listen(root, 'keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation?.(); dismiss(); }
  });
  listen(close, 'click', dismiss);
  const resize = view.ResizeObserver ? new view.ResizeObserver(resizeBorder) : null;
  resize?.observe(root);
  return {
    show, dismiss,
    destroy() { dismiss(); resize?.disconnect(); listeners.forEach(remove => remove()); }
  };
}
