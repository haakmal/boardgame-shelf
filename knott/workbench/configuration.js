import { el, button } from './dom.js';
import { escapeHTML } from '../core/content.js?v=1.5.0-alpha.2';
import { parse } from '../core/yaml.js';

// Lightweight lexical highlighting. All source, including incomplete edits,
// is escaped before it becomes markup; the actual input is a native textarea.
export function highlightSource(source, language) {
  const pattern = language === 'js'
    ? /(?<comment>\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|(?<string>"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)|(?<keyword>\b(?:export|import|from|const|let|var|return|function|default|new|if|else|async|await)\b)|(?<literal>\b(?:true|false|null|undefined|\d+(?:\.\d+)?)\b)|(?<key>\b[A-Za-z_$][\w$]*(?=\s*:))/g
    : /(?<comment>(?:^|(?<=\s))#[^\n]*)|(?<string>"(?:\\.|[^"\\\n])*"?|'(?:''|[^'\n])*'?)|(?<key>[\w.-]+(?=[ \t]*:(?:[ \t]|$)))|(?<literal>\b(?:true|false|null|yes|no|\d+(?:\.\d+)?)\b)|(?<anchor>[&*][\w.-]+)/gm;
  let output = '', index = 0;
  for (const match of source.matchAll(pattern)) {
    const token = match[0], kind = Object.keys(match.groups).find(key => match.groups[key] !== undefined);
    output += escapeHTML(source.slice(index, match.index)) + `<span class="syntax-${kind}">${escapeHTML(token)}</span>`;
    index = match.index + token.length;
  }
  return output + escapeHTML(source.slice(index));
}

export async function mountConfiguration({root, actions, store, current, changed, save, notify, confirmDiscard}) {
  const files = await store.configurationFiles();
  if (!current()) return;
  let path = files[0], original = '', dirty = false, request = 0;
  const layout = el('div', null, 'configuration-layout'), nav = el('div', null, 'configuration-nav'), main = el('div', null, 'configuration-main');
  layout.append(nav, main); root.append(layout);
  const title = el('label', path, 'field-label'); title.htmlFor = 'configuration-source';
  const gutterWindow = el('div', null, 'configuration-gutter-window'), gutter = el('pre', null, 'configuration-gutter'); gutterWindow.setAttribute('aria-hidden','true'); gutterWindow.append(gutter);
  const surface = el('div', null, 'configuration-source-wrap'), highlightWindow = el('div', null, 'configuration-highlight-window'), preview = el('pre', null, 'configuration-highlight'), source = el('textarea', null, 'configuration-source');
  preview.setAttribute('aria-hidden','true'); source.id = 'configuration-source'; source.spellcheck = false; source.wrap = 'off'; source.setAttribute('aria-label','Configuration source');
  highlightWindow.setAttribute('aria-hidden','true'); highlightWindow.append(preview); surface.append(highlightWindow, source); const editor = el('div', null, 'configuration-code'); editor.append(gutterWindow, surface);
  const hint = el('p', null, 'hint'); main.append(title, editor, hint);
  const weaveRow = el('div', null, 'configuration-weaves'), select = el('select'); select.setAttribute('aria-label','Saved weave ID');
  const manifest = await store.config(); const saved = parse(await store.readFile(manifest.weaves || 'fabric/weaves/saved.yaml', {optional:true}) || '[]');
  for (const weave of Array.isArray(saved) ? saved : []) { const option = el('option', `${weave.name || weave.title || weave.label || weave.id} (${weave.id})`); option.value = weave.id; select.append(option); }
  const copyID = button('Copy ID', async () => { try { if (select.value) { await navigator.clipboard.writeText(select.value); notify('Weave ID copied.','success'); } } catch { notify('Clipboard unavailable. Select the ID in the dropdown and copy it manually.','error'); } }, 'quiet', 'copy');
  weaveRow.append(select,copyID); main.append(weaveRow);
  const saveButton = button('Save', () => save(path, source.value, original), 'primary', 'floppy-disk');
  const discard = button('Discard edits', () => { source.value = original; sync(); }, 'quiet destructive');
  actions.append(el('span', null, 'grow'), discard, saveButton);
  const buttons = new Map();
  function syncScroll() {
    // The textarea alone owns the scroll. The two inert layers follow its exact
    // offsets, including at the bottom when a horizontal scrollbar is present.
    const x = source.scrollLeft || 0, y = source.scrollTop || 0;
    gutter.style.transform = `translateY(${-y}px)`;
    preview.style.transform = `translate(${-x}px, ${-y}px)`;
    if (source.clientWidth > 0) highlightWindow.style.width = `${source.clientWidth}px`;
    if (source.clientHeight > 0) {
      highlightWindow.style.height = `${source.clientHeight}px`;
      gutterWindow.style.height = `${source.clientHeight}px`;
    }
  }
  function sync() {
    preview.innerHTML = highlightSource(source.value, path.endsWith('.js') ? 'js' : 'yaml') + ' ';
    const lines = source.value.split('\n');
    gutter.textContent = lines.map((_,i)=>i+1).join('\n');
    gutterWindow.style.width = `calc(${Math.max(2, String(lines.length).length)}ch + 21px)`;
    syncScroll();
    dirty = source.value !== original; changed(dirty); saveButton.disabled = discard.disabled = !dirty;
  }
  async function open(next) {
    if (dirty && !confirmDiscard()) return;
    const ticket = ++request;
    source.disabled = true; saveButton.disabled = discard.disabled = true;
    try {
      const text = await store.readFile(next, {fresh:true});
      if (!current() || ticket !== request) return;
      path = next; original = text; source.value = text; source.scrollTop = source.scrollLeft = 0;
      title.textContent = path; source.setAttribute('aria-label',path);
      hint.textContent = path.endsWith('.js') ? 'JavaScript is syntax-checked, not executed. Export drafts or publish before the website uses these settings.' : 'Edit project settings. String registrations and managed paths must be changed through Workbench or a migration.';
      weaveRow.hidden = !path.endsWith('.js') || !saved?.length;
      for (const [key,node] of buttons) node.setAttribute('aria-pressed',String(key===path));
      sync();
    } catch (error) { notify(error.message,'error'); } finally { if (current() && ticket===request) { source.disabled=false; saveButton.disabled=discard.disabled=!dirty; } }
  }
  source.addEventListener('input',sync); source.addEventListener('scroll',syncScroll);
  // Resize follows layout and native scrollbar changes; no global listener.
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => { if (current()) syncScroll(); else observer.disconnect(); });
    observer.observe(source);
  }
  for (const file of files) { const node=button(file==='knott.yaml'?file:`${file.split('/')[2]}/settings.js`,()=>open(file),'quiet'); buttons.set(file,node);nav.append(node); }
  await open(path);
  return { submit: () => { if(dirty) return save(path,source.value,original); } };
}
