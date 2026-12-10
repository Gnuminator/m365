import { h } from '../dom.js';

// { type:"dragdrop", items:[{id,label}], targets:[{id,label}], answer:{ targetId: itemId } }
// Works with mouse drag, or tap/click an item then a slot (keyboard and touch friendly).
export function renderDragDrop(p) {
  const placed = {};            // targetId -> itemId
  let selected = null;          // itemId currently selected for click-placing
  const label = id => p.items.find(i => i.id === id).label;

  const pool = h('div', { class: 'dd-pool', 'aria-label': 'Items' });
  const rows = h('div', { class: 'dd-targets' });
  const el = h('div', { class: 'dragdrop' }, pool, rows);

  function itemBtn(id) {
    const b = h('button', {
      type: 'button', class: 'dd-item' + (selected === id ? ' selected' : ''),
      draggable: 'true', 'data-item': id,
      onclick: () => { selected = selected === id ? null : id; draw(); },
      ondragstart: e => { e.dataTransfer.setData('text/plain', id); selected = null; },
    }, label(id));
    return b;
  }
  function place(targetId, itemId) {
    for (const t of Object.keys(placed)) if (placed[t] === itemId) delete placed[t]; // one slot per item
    placed[targetId] = itemId;
    selected = null;
    draw();
  }
  function draw() {
    pool.replaceChildren(...p.items.filter(i => !Object.values(placed).includes(i.id)).map(i => itemBtn(i.id)),
      !selected ? '' : '');
    if (!pool.children.length) pool.append(h('span', { class: 'muted' }, 'All items placed. Click a placed item to take it back.'));
    rows.replaceChildren(...p.targets.map(t => {
      const cur = placed[t.id];
      const slot = h('div', {
        class: 'dd-slot' + (cur ? ' filled' : ''), tabindex: '0', role: 'button',
        'aria-label': `${t.label}: ${cur ? label(cur) : 'empty'}`,
        onclick: () => {
          if (selected) place(t.id, selected);
          else if (cur) { delete placed[t.id]; draw(); }
        },
        onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.currentTarget.click(); } },
        ondragover: e => { e.preventDefault(); slot.classList.add('over'); },
        ondragleave: () => slot.classList.remove('over'),
        ondrop: e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id) place(t.id, id); },
      }, cur ? h('span', { class: 'dd-placed' }, label(cur)) : h('span', { class: 'muted' }, 'Drop here'));
      return h('div', { class: 'dd-row' }, h('div', { class: 'dd-label' }, t.label), slot);
    }));
  }
  draw();
  return {
    el,
    check() {
      if (Object.keys(placed).length < p.targets.length) return { ok: false, message: 'Fill every slot first.' };
      const wrong = p.targets.filter(t => placed[t.id] !== p.answer[t.id]).length;
      return { ok: wrong === 0, message: wrong ? `${wrong} of ${p.targets.length} are in the wrong place.` : '' };
    },
  };
}
