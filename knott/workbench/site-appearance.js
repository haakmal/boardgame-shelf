import { themeIds, checkTheme } from '../core/themes.js?v=0.6.0-rc.5';
import { el, button, icon, helpHint } from './dom.js';
import { formField } from './forms.js';

/** Website settings stay pending here until the project dialog saves them. */
export function mountSiteAppearance({host, knott, fabric = {}, projectRoot, isCurrent, onChange, onError}) {
  const originalTheme = fabric.theme || 'index';
  let selected = originalTheme, ids = themeIds(fabric), checking = false, request = 0;
  const additions = new Set();
  const dirty = () => selected !== originalTheme || additions.size > 0;
  const heading = el('div', null, 'section-heading');
  heading.append(el('h3', 'Website'), helpHint('Choose the website theme, then Save and Publish. This setting belongs to the project; Workbench mode and density stay in this browser.', 'Help: Website appearance'));
  const theme = formField('Theme', selected, value => {
    request++; checking = false; selected = value; update();
  }, {options: ids, hint: 'The selected theme supplies website styles and page templates. Preview opens its source page without saving this choice.'});
  theme.input.name = 'website-theme';
  const preview = el('a', null, 'button quiet'); preview.id = 'theme-preview';
  preview.target = '_blank'; preview.rel = 'noopener'; preview.append(icon('eye'), el('span', 'Preview'));
  const previewRow = el('div', null, 'field'); previewRow.append(preview);
  const addArea = el('details', null, 'field');
  addArea.append(el('summary', 'Add theme'));
  const folder = formField('Theme folder', '', () => {
    request++; checking = false; update();
  }, {hint: 'Copy a theme folder into fabric/themes/ first, then enter its folder name here, such as boardgames. Adding checks its files and keeps the registration pending until Save.'});
  folder.input.name = 'theme-folder'; folder.input.placeholder = 'boardgames'; folder.input.spellcheck = false;
  const add = button('Add', async () => {
    if (checking || !isCurrent()) return;
    const id = folder.input.value.trim(), ticket = ++request;
    checking = true; update();
    try {
      await checkTheme(knott, id);
      if (!isCurrent() || ticket !== request) return;
      if (!ids.includes(id)) { ids = [...ids, id]; additions.add(id); }
      selected = id; folder.input.value = ''; addArea.open = false;
      renderOptions();
    } catch (error) {
      if (isCurrent() && ticket === request) onError(error);
    } finally {
      if (isCurrent() && ticket === request) { checking = false; update(); }
    }
  }, 'quiet', 'plus');
  add.id = 'theme-add';
  addArea.append(folder.wrapper, add);
  host.append(heading, theme.wrapper, previewRow, addArea);

  function renderOptions() {
    theme.input.replaceChildren(...ids.map(id => {
      const item = el('option', id); item.value = id; return item;
    }));
    theme.input.value = selected;
  }
  function update() {
    const valid = /^[a-z][a-z0-9_-]*$/.test(selected);
    preview.hidden = !valid;
    if (valid) {
      preview.href = new URL(`fabric/themes/${selected}/`, projectRoot).href;
      preview.setAttribute('aria-label', `Preview ${selected} theme`);
    }
    add.disabled = checking || !folder.input.value.trim();
    add.replaceChildren(icon(checking ? 'arrow-down' : 'plus'), el('span', checking ? 'Checking…' : 'Add'));
    onChange({dirty: dirty(), checking});
  }
  update();

  return {
    get dirty() { return dirty(); },
    get checking() { return checking; },
    async prepareSave() {
      if (!dirty()) return {};
      if (checking || !isCurrent()) return null;
      const ticket = ++request, choice = selected;
      checking = true; update();
      try {
        await checkTheme(knott, choice);
        if (!isCurrent() || ticket !== request) return null;
        const patch = {};
        if (choice !== originalTheme) patch.theme = choice;
        if (additions.size) {
          // Registration is append-only. Preserve themes another editor added
          // while this dialog was open instead of saving an older whole list.
          const latest = await knott.config();
          if (!isCurrent() || ticket !== request) return null;
          patch.themes = [...new Set([...themeIds(latest.fabric), ...additions])];
        }
        return patch;
      } finally {
        if (isCurrent() && ticket === request) { checking = false; update(); }
      }
    }
  };
}
