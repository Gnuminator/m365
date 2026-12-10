import { h } from './dom.js';
import { progress } from './progress.js';
import { PUZZLE_TYPES } from './puzzles/index.js';

export async function loadJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json();
}

export function validateRoom(room) {
  const errs = [];
  if (!room.id || !room.title) errs.push('room needs id and title');
  if (!Array.isArray(room.puzzles) || !room.puzzles.length) errs.push('room needs puzzles');
  const ids = new Set();
  for (const p of room.puzzles || []) {
    if (!p.id || ids.has(p.id)) errs.push(`puzzle id missing or duplicated: ${p.id}`);
    ids.add(p.id);
    if (!PUZZLE_TYPES[p.type]) errs.push(`puzzle ${p.id}: unknown type "${p.type}"`);
  }
  return errs;
}

// Renders a room into `root`. `onExit` is called for the back link.
export function renderRoom(root, room) {
  const total = room.puzzles.length;
  let current = null; // index being shown, null = intro

  function firstUnsolved() {
    const s = progress.get(room.id).solved;
    const i = room.puzzles.findIndex(p => !s[p.id]);
    return i === -1 ? total : i;
  }
  const unlocked = i => i <= firstUnsolved();

  function draw() {
    const state = progress.get(room.id);
    const solvedCount = Object.keys(state.solved).length;
    const keys = h('ul', { class: 'keys', 'aria-label': 'Items collected' },
      room.puzzles.map((p, i) => h('li', { class: state.solved[p.id] ? 'got' : '' },
        state.solved[p.id] ? (p.reward || `Key ${i + 1}`) : '???')));
    const steps = h('ol', { class: 'steps' }, room.puzzles.map((p, i) =>
      h('li', {}, h('button', {
        type: 'button', class: 'step' + (i === current ? ' active' : '') + (state.solved[p.id] ? ' done' : ''),
        disabled: !unlocked(i), 'aria-current': i === current ? 'step' : false,
        onclick: () => { current = i; draw(); },
      }, `${i + 1}. ${p.title}`))));

    let body;
    if (current === null) body = introView();
    else if (current >= total) body = escapedView();
    else body = puzzleView(room.puzzles[current], current);

    root.replaceChildren(
      h('a', { class: 'back', href: '#/play' }, '< All rooms'),
      h('div', { class: 'room-head' },
        h('h1', {}, room.title),
        h('div', { class: 'muted' }, `${solvedCount} of ${total} solved`)),
      steps, keys, body);
    root.focus({ preventScroll: true });
  }

  function introView() {
    const started = Object.keys(progress.get(room.id).solved).length > 0;
    return h('section', { class: 'card' },
      h('p', { class: 'story' }, room.intro),
      room.skills?.length ? h('p', { class: 'muted' }, 'Skills: ' + room.skills.join(', ')) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => { current = firstUnsolved(); draw(); } },
          started ? 'Continue' : 'Enter the room'),
        started ? h('button', { class: 'btn', onclick: () => { if (confirm('Reset progress for this room?')) { progress.reset(room.id); current = null; draw(); } } }, 'Reset progress') : null));
  }

  function escapedView() {
    return h('section', { class: 'card win' },
      h('h2', {}, 'You escaped!'),
      h('p', { class: 'story' }, room.outro || 'Door open. Well done.'),
      room.takeaways?.length ? h('div', {}, h('h3', {}, 'What you practised'), h('ul', {}, room.takeaways.map(t => h('li', {}, t)))) : null,
      h('div', { class: 'row' },
        h('a', { class: 'btn primary', href: '#/play' }, 'More rooms'),
        h('button', { class: 'btn', onclick: () => { progress.reset(room.id); current = null; draw(); } }, 'Play again')));
  }

  function puzzleView(p, index) {
    const state = progress.get(room.id);
    const solved = !!state.solved[p.id];
    const mod = PUZZLE_TYPES[p.type](p);
    const feedback = h('div', { class: 'feedback', role: 'status', 'aria-live': 'polite' });
    const hintBox = h('div', { class: 'hints' });
    const hints = p.hints || [];

    function showHints() {
      const n = Math.min(progress.get(room.id).hints[p.id] || 0, hints.length);
      hintBox.replaceChildren(...hints.slice(0, n).map((t, i) => h('p', { class: 'hint' }, h('strong', {}, `Hint ${i + 1}: `), t)));
    }
    showHints();
    const hintBtn = h('button', {
      type: 'button', class: 'btn',
      onclick: () => {
        const n = (progress.get(room.id).hints[p.id] || 0) + 1;
        progress.setHints(room.id, p.id, n); showHints(); updateHintBtn();
      },
    });
    function updateHintBtn() {
      const n = progress.get(room.id).hints[p.id] || 0;
      hintBtn.textContent = n >= hints.length ? 'No more hints' : `Show hint (${n}/${hints.length})`;
      hintBtn.disabled = n >= hints.length;
    }
    updateHintBtn();

    const checkBtn = h('button', {
      type: 'button', class: 'btn primary',
      onclick: () => {
        const r = mod.check();
        if (!r.ok) { feedback.className = 'feedback bad'; feedback.textContent = r.message; return; }
        progress.markSolved(room.id, p.id, total);
        current = index; // stay to show explanation
        showSolved();
      },
    }, 'Check');

    function showSolved() {
      feedback.className = 'feedback good';
      feedback.replaceChildren(
        h('strong', {}, 'Correct. '), p.reward ? `You found: ${p.reward}. ` : '',
        p.explanation ? h('p', {}, p.explanation) : null,
        h('button', { class: 'btn primary', onclick: () => { current = index + 1; draw(); } },
          index + 1 >= total ? 'Open the door' : 'Next puzzle'));
      checkBtn.disabled = true; hintBtn.disabled = true;
    }

    const card = h('section', { class: 'card' },
      h('h2', {}, p.title),
      p.story ? h('p', { class: 'story' }, p.story) : null,
      h('p', { class: 'prompt' }, p.prompt),
      mod.el,
      h('div', { class: 'row' }, checkBtn, hints.length ? hintBtn : null),
      hintBox, feedback);
    if (solved) showSolved();
    return card;
  }

  draw();
}
