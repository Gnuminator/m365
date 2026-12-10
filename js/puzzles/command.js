import { h } from '../dom.js';

// { type:"command", shell?:"PowerShell", promptPrefix?:"PS>", accepts:["regex", ...] }
// Input is trimmed and whitespace is collapsed before matching. Matching is case-insensitive
// unless caseSensitive is true (PowerShell and most M365 CLIs are case-insensitive).
export function renderCommand(p) {
  const input = h('input', {
    type: 'text', class: 'term-input', autocomplete: 'off', autocapitalize: 'off',
    spellcheck: 'false', 'aria-label': p.prompt,
  });
  const el = h('div', { class: 'terminal' },
    h('div', { class: 'term-title' }, p.shell || 'Shell'),
    h('div', { class: 'term-line' }, h('span', { class: 'term-prefix' }, p.promptPrefix || 'PS>'), input));
  const patterns = p.accepts.map(s => new RegExp(s, p.caseSensitive ? '' : 'i'));
  return {
    el,
    check() {
      const v = input.value.trim().replace(/\s+/g, ' ');
      if (!v) return { ok: false, message: 'Type a command first.' };
      const ok = patterns.some(r => r.test(v));
      return { ok, message: ok ? '' : 'That command did not do what we need. Check the cmdlet and parameters.' };
    },
  };
}
