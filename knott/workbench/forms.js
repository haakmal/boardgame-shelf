import { el, helpHint } from './dom.js';

let controlSequence = 0;

/** Shared labels and help for the Workbench and Loom; the control stays mounted. */
export function labelledField(label, control, {
  hint,
  className = 'field',
  headClassName = 'field-head',
  descriptionId
} = {}) {
  control.id ||= `control-${++controlSequence}`;
  const wrapper = el('div', null, className);
  const head = el('div', null, headClassName);
  const text = el('label', label);
  text.htmlFor = control.id;
  head.append(text);

  if (hint) {
    const help = helpHint(hint, `Help: ${label}`);
    const description = help.querySelector('p');
    description.id = descriptionId || `${control.id}-help`;
    control.setAttribute('aria-describedby', description.id);
    head.append(help);
  }

  wrapper.append(head, control);
  return wrapper;
}

/** A project/schema control. Record field conversion belongs to field-values.js. */
export function formField(label, value, onInput, {
  type = 'text', hint, readOnly = false, options
} = {}) {
  let input;
  if (options) {
    input = el('select');
    for (const option of options) {
      const item = el('option', typeof option === 'string' ? option : option.label);
      item.value = typeof option === 'string' ? option : option.value;
      input.append(item);
    }
  } else if (type === 'textarea') {
    input = el('textarea');
    input.rows = 3;
  } else {
    input = el('input');
    input.type = type;
  }

  input.id = `control-${crypto.randomUUID()}`;
  input.value = value ?? '';
  input.readOnly = readOnly;
  input.addEventListener(options ? 'change' : 'input', () => onInput(input.value, input));
  const wrapper = labelledField(label, input, {
    hint,
    descriptionId: `${input.id}-hint`
  });
  return { wrapper, input };
}

export function toggle(label, checked, change) {
  const text = el('label', label, 'checkbox-label');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.onchange = () => change(input.checked);
  text.prepend(input);
  return text;
}
