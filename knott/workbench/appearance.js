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
    const labels = { auto:'Automatic', light:'Light', dark:'Dark' };
    const next = { auto:'light', light:'dark', dark:'auto' }[mode];
    button.replaceChildren(icon({auto:'monitor',light:'sun',dark:'moon'}[mode]));
    button.dataset.mode = mode;
    button.title = button.ariaLabel = `Appearance: ${labels[mode]}. Switch to ${labels[next]}`;
    const fields = {'appearance-mode':mode,'appearance-density':density,'appearance-accent':accent};
    for (const [key,value] of Object.entries(accessibility)) fields[`accessibility-${key}`]=value;
    for (const [id,value] of Object.entries(fields)) {
      const selector=document.getElementById(id);
      if(selector) selector.value=value;
    }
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
    setMode({ auto:'light', light:'dark', dark:'auto' }[mode]);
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
    resetAccessibility() {
      Object.assign(accessibility,defaults);
      for(const [key,value] of Object.entries(defaults)) save(`knott-a11y-${key}`,value);
      render();
    },
    resetPreferences() {
      mode='auto'; density='comfortable'; accent='monochrome';
      save('knott-theme',mode); save('knott-density',density); save('knott-accent',accent);
      render();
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
