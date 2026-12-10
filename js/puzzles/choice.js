import { h } from '../dom.js';

// { type:"choice", options:[...], answer: 1 | [0,2], multiple?: bool }
export function renderChoice(p) {
  const multiple = Array.isArray(p.answer) || p.multiple;
  const correct = new Set([].concat(p.answer));
  const name = 'opt-' + p.id;
  const inputs = p.options.map((opt, i) =>
    h('input', { type: multiple ? 'checkbox' : 'radio', name, value: i, id: `${name}-${i}` }));
  const el = h('fieldset', { class: 'choice' },
    h('legend', { class: 'sr-only' }, p.prompt),
    p.options.map((opt, i) =>
      h('label', { class: 'option', for: `${name}-${i}` }, inputs[i], h('span', {}, opt))));
  return {
    el,
    check() {
      const picked = new Set(inputs.filter(i => i.checked).map(i => Number(i.value)));
      if (!picked.size) return { ok: false, message: 'Pick an answer first.' };
      const ok = picked.size === correct.size && [...picked].every(i => correct.has(i));
      return { ok, message: ok ? '' : multiple ? 'Not quite. Check which options really apply.' : 'Not that one.' };
    },
  };
}
