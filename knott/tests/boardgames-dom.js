// Isolated controller fixture. No browser layout, networking or application code.
const camel = name => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

export class BoardgameElement {
  constructor(tag, ownerDocument) {
    this.tagName = tag.toUpperCase(); this.ownerDocument = ownerDocument;
    this.children = []; this.dataset = {}; this.attributes = {}; this.events = new Map();
    this.className = ''; this._text = ''; this._html = ''; this._value = ''; this.style = {};
    this.hidden = false; this.checked = false; this.disabled = false; this.parentElement = null;
  }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this.replaceChildren(); this._text = String(value ?? ''); }
  get innerHTML() { return this._html; }
  set innerHTML(value) { this.replaceChildren(); this._html = String(value); }
  get value() { return this._value; }
  set value(value) { this._value = String(value); }
  get options() { return this.querySelectorAll('option'); }
  get open() { return Object.hasOwn(this.attributes, 'open'); }
  set open(value) { if (value) this.attributes.open = ''; else delete this.attributes.open; }
  append(...nodes) {
    for (const node of nodes) {
      node.remove(); node.parentElement = this; this.children.push(node);
    }
  }
  prepend(...nodes) {
    for (const node of [...nodes].reverse()) {
      node.remove(); node.parentElement = this; this.children.unshift(node);
    }
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parentElement = null;
    this.children = []; this._text = ''; this._html = ''; this.append(...nodes);
  }
  remove() {
    if (this.parentElement) this.parentElement.children = this.parentElement.children.filter(node => node !== this);
    this.parentElement = null;
  }
  after(...nodes) {
    const parent = this.parentElement; if (!parent) return;
    let previous = this;
    for (const node of nodes) {
      if (node === this) continue;
      node.remove();
      const index = parent.children.indexOf(previous);
      node.parentElement = parent; parent.children.splice(index + 1, 0, node); previous = node;
    }
  }
  closest(selector) {
    for (let node = this; node; node = node.parentElement) if (node.matches(selector)) return node;
    return null;
  }
  contains(other) {
    for (let node = other; node; node = node.parentElement) if (node === this) return true;
    return false;
  }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name.startsWith('data-')) this.dataset[camel(name.slice(5))] = String(value);
    if (name === 'class') this.className = String(value);
    if (name === 'id') this.id = String(value);
  }
  getAttribute(name) {
    if (name.startsWith('data-')) return this.dataset[camel(name.slice(5))] ?? null;
    if (name === 'class') return this.className;
    if (name === 'id') return this.id ?? null;
    return this.attributes[name] ?? null;
  }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name.startsWith('data-')) delete this.dataset[camel(name.slice(5))];
  }
  matches(selector) {
    if (selector.includes(',')) return selector.split(',').some(item => this.matches(item.trim()));
    const tag = selector.match(/^([a-z][\w-]*)/i)?.[1];
    if (tag && this.tagName !== tag.toUpperCase()) return false;
    const id = selector.match(/#([\w-]+)/)?.[1];
    if (id && this.id !== id) return false;
    for (const [, name] of selector.matchAll(/\.([\w-]+)/g)) if (!this.className.split(/\s+/).includes(name)) return false;
    for (const [, name, value] of selector.matchAll(/\[([\w-]+)(?:=["']([^"']*)["'])?\]/g)) {
      const actual = this.getAttribute(name);
      if (actual === null || (value !== undefined && actual !== value)) return false;
    }
    return true;
  }
  querySelectorAll(selector) {
    return this.children.flatMap(node => [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  addEventListener(type, listener) {
    const set = this.events.get(type) || new Set(); set.add(listener); this.events.set(type, set);
  }
  removeEventListener(type, listener) { this.events.get(type)?.delete(listener); }
  async fire(type, detail = {}) {
    if (type === 'click' && this.disabled) return;
    const event = {target: this, ...detail, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }};
    for (const listener of this.events.get(type) || []) await listener(event);
    return event;
  }
  click() { return this.fire('click'); }
  focus() { this.ownerDocument.activeElement = this; }
  reportValidity() { return true; }
}

/** A test-owned document with the theme's public mounting hooks. */
export function boardgameDocument({page = 'catalog', built = false, extraWeave} = {}) {
  const doc = {
    createElement(tag) { return new BoardgameElement(tag, doc); },
    createElementNS(namespace, tag) { const node = new BoardgameElement(tag, doc); node.namespaceURI = namespace; return node; },
    querySelector(query) { return doc.documentElement.querySelector(query); },
    querySelectorAll(query) { return doc.documentElement.querySelectorAll(query); },
    addEventListener(...args) { doc.documentElement.addEventListener(...args); },
    removeEventListener(...args) { doc.documentElement.removeEventListener(...args); },
    fire(type, detail = {}) { return doc.documentElement.fire(type, {target: doc, ...detail}); }
  };
  doc.documentElement = doc.createElement('html');
  doc.head = doc.createElement('head'); doc.body = doc.createElement('body');
  doc.documentElement.append(doc.head, doc.body);
  if (built) {
    const marker = doc.createElement('meta'); marker.setAttribute('name', 'knott-built'); marker.setAttribute('content', 'test'); doc.head.append(marker);
  }
  const hooks = {};
  const hook = (name, tag = 'div', parent = doc.body) => {
    const node = doc.createElement(tag); node.setAttribute(`data-bg-${name}`, ''); parent.append(node); hooks[name] = node; return node;
  };
  hook('home', 'a');
  const main = hook('page', 'main'); main.dataset.bgPage = page;
  hook('title', 'h1', main); hook('status', 'p', main);
  if (page === 'catalog') {
    const catalog = hook('catalog', 'div', main); catalog.hidden = true;
    hook('search', 'input', catalog); hook('players', 'input', catalog);
    hook('category', 'select', catalog); hook('neglected', 'input', catalog);
    for (const value of ['shelf', 'table']) {
      const button = doc.createElement('button'); button.dataset.bgView = value; button.textContent = value; catalog.append(button);
    }
    hook('pick', 'button', catalog); hook('picker-status', 'p', catalog);
    const selection = hook('selection', 'div', catalog); selection.hidden = true;
    hook('selected-title', 'h2', selection); hook('selected-meta', 'p', selection); hook('selected-link', 'a', selection); hook('played', 'section', selection);
    hook('summary', 'p', catalog); hook('collection', 'div', catalog);
  } else {
    hook('back', 'a', main);
    const detail = hook('detail', 'section', main); detail.hidden = true;
    hook('cover', 'div', detail); hook('stats', 'div', detail); hook('played', 'section', detail);
  }
  hook('static', 'section', main).textContent = 'Published fallback content';
  const extra = hook('extra-weaves', 'section', main);
  if (extraWeave) {
    const section = doc.createElement('section'); section.dataset.knottWeave = extraWeave; extra.append(section);
  }
  hook('drafts', 'p');
  return {doc, hooks};
}
