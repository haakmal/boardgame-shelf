import { icon } from './dom.js';

const modes = new Set(['auto', 'light', 'dark']);
const densities = new Set(['comfortable', 'compact']);
export const accentOptions = ['monochrome','blue','teal','violet','ochre'];

/** Browser preferences are separate from project data and repository settings. */
export function createAppearance({
  button,
  root = document.documentElement,
  media = matchMedia('(prefers-color-scheme: dark)'),
  notify = () => {}
}) {
  let mode = 'auto';
  let density = 'comfortable';
  let accent = 'monochrome';
  const defaults = { motion:'system', contrast:'system', invert:'off', textSize:'normal', typeface:'system' };
  const choices = { motion:['system','off'], contrast:['system','high'], invert:['off','on'], textSize:['normal','large','largest'], typeface:['system','serif','mono'] };
  const accessibility = {...defaults};

  try {
    for (const [key, values] of Object.entries(choices)) {
      const value=localStorage.getItem(`knott-a11y-${key}`);
      if(values.includes(value)) accessibility[key]=value;
    }
    const savedMode = localStorage.getItem('knott-theme');
    const savedDensity = localStorage.getItem('knott-density');
    const savedAccent = localStorage.getItem('knott-accent');
    if (accentOptions.includes(savedAccent)) accent = savedAccent;
    if (modes.has(savedMode)) mode = savedMode;
    if (densities.has(savedDensity)) density = savedDensity;
  } catch {}

  function save(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      notify('This preference will last for this visit only.');
    }
  }

  function render() {
    const dark = (mode === 'dark' || (mode === 'auto' && media.matches)) !== (accessibility.invert==='on');
    Object.assign(root.dataset,accessibility);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.density = density;
    root.dataset.accent = accent;
    button.replaceChildren(icon(dark ? 'moon' : 'sun'));
    button.title = button.ariaLabel = dark ? 'Switch to light' : 'Switch to dark';
    const selector = document.getElementById('appearance-mode');
    if (selector) selector.value = mode;
  }

  function setMode(value) {
    if (!modes.has(value)) return;
    mode = value;
    save('knott-theme', mode);
    render();
  }

  function setDensity(value) {
    if (!densities.has(value)) return;
    density = value;
    save('knott-density', density);
    render();
  }

  function setAccent(value) {
    if (!accentOptions.includes(value)) return;
    accent = value; save('knott-accent', accent); render();
  }

  function systemChanged() {
    if (mode === 'auto') render();
  }

  function toggle() {
    setMode((root.dataset.theme === 'dark') !== (accessibility.invert==='on') ? 'light' : 'dark');
  }

  media.addEventListener('change', systemChanged);
  button.addEventListener('click', toggle);
  render();

  return {
    get mode() { return mode; },
    get density() { return density; },
    get accent() { return accent; },
    get accessibility() { return {...accessibility}; },
    setAccessibility(key,value) {
      if(!Object.hasOwn(choices,key)||!choices[key].includes(value))return;
      accessibility[key]=value;save(`knott-a11y-${key}`,value);render();
    },
    setAccent,
    setMode,
    setDensity,
    destroy() {
      media.removeEventListener?.('change', systemChanged);
      button.removeEventListener?.('click', toggle);
    }
  };
}
