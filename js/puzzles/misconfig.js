import { h } from '../dom.js';

// { type:"misconfig", language?:"json", lines:["..."], issues:[3,5], issueCount? }
// issues are 1-based line numbers. The player clicks every line that is wrong.
export function renderMisconfig(p) {
  const picked = new Set();
  const wanted = new Set(p.issues);
  const rows = p.lines.map((text, i) => {
    const n = i + 1;
    const row = h('button', {
      type: 'button', class: 'code-line', 'aria-pressed': 'false',
      onclick: () => {
        picked.has(n) ? picked.delete(n) : picked.add(n);
        row.classList.toggle('flagged', picked.has(n));
        row.setAttribute('aria-pressed', String(picked.has(n)));
        counter.textContent = `${picked.size} flagged`;
      },
    }, h('span', { class: 'ln' }, n), h('code', {}, text || ' '));
    return row;
  });
  const counter = h('div', { class: 'muted' }, '0 flagged');
  const el = h('div', { class: 'misconfig' },
    h('div', { class: 'code-title' }, p.filename || 'config'), h('div', { class: 'code' }, rows), counter);
  return {
    el,
    check() {
      if (!picked.size) return { ok: false, message: 'Click the lines you think are wrong.' };
      const ok = picked.size === wanted.size && [...picked].every(n => wanted.has(n));
      const right = [...picked].filter(n => wanted.has(n)).length;
      let message = '';
      if (!ok) message = right === picked.size
        ? `Everything you flagged is a real problem, but there ${wanted.size - right === 1 ? 'is 1 more' : `are ${wanted.size - right} more`}.`
        : `${picked.size - right} of your flagged lines ${picked.size - right === 1 ? 'is' : 'are'} fine as written.`;
      return { ok, message };
    },
  };
}
