import { h } from './dom.js';
import { progress } from './progress.js';
import { loadJSON, renderRoom, validateRoom } from './engine.js';

const main = document.getElementById('main');
const ROOMS_INDEX = 'content/rooms/index.json';

function setNav(name) {
  document.querySelectorAll('[data-nav]').forEach(a =>
    a.toggleAttribute('aria-current', a.dataset.nav === name));
}
function error(msg) {
  main.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'Something went wrong'), h('p', {}, msg)));
}

function home() {
  setNav('');
  main.replaceChildren(
    h('section', { class: 'hero' },
      h('h1', {}, 'Escape rooms for Microsoft 365 and Azure admins'),
      h('p', {}, 'Solve real admin puzzles to unlock the door. Pick the right role, run the right command, spot the misconfiguration.'),
      h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '#/play' }, 'Start playing'))),
    h('section', { class: 'grid3' },
      card('Play', 'Escape rooms with hints and saved progress.', '#/play'),
      card('Learn', 'Short guides that go with each room. Coming soon.', '#/learn'),
      card('Tools', 'Small helpers for everyday admin work. Coming soon.', '#/tools')));
}
function card(title, text, href) {
  return h('a', { class: 'card link', href }, h('h2', {}, title), h('p', {}, text));
}

async function play() {
  setNav('play');
  let rooms;
  try { rooms = await loadJSON(ROOMS_INDEX); } catch (e) { return error(e.message); }
  main.replaceChildren(h('h1', {}, 'Choose a room'),
    h('div', { class: 'grid3' }, rooms.rooms.map(r => {
      const st = progress.get(r.id);
      const done = Object.keys(st.solved).length;
      return h('a', { class: 'card link', href: `#/play/${r.id}` },
        h('h2', {}, r.title),
        h('p', {}, r.summary),
        h('p', { class: 'muted' }, [r.difficulty, r.estMinutes && `~${r.estMinutes} min`, r.puzzleCount && `${done}/${r.puzzleCount} solved`].filter(Boolean).join(' | ')),
        st.completed ? h('span', { class: 'badge' }, 'Escaped') : null);
    })));
}

async function room(id) {
  setNav('play');
  let idx;
  try { idx = await loadJSON(ROOMS_INDEX); } catch (e) { return error(e.message); }
  const entry = idx.rooms.find(r => r.id === id);
  if (!entry) return error(`No room called "${id}".`);
  try {
    const data = await loadJSON(entry.file);
    const errs = validateRoom(data);
    if (errs.length) return error('Room data problem: ' + errs.join('; '));
    renderRoom(main, data);
  } catch (e) { error(e.message); }
}

function stub(name, title, text) {
  setNav(name);
  main.replaceChildren(h('h1', {}, title), h('div', { class: 'card' }, h('p', {}, text)));
}

function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b] = parts;
  if (!a) return home();
  if (a === 'play') return b ? room(decodeURIComponent(b)) : play();
  if (a === 'learn') return stub('learn', 'Learn', 'Guides and cheat sheets that pair with each room will live here. Coming soon.');
  if (a === 'tools') return stub('tools', 'Tools', 'Small admin helpers (licence lookups, policy checkers and so on) will live here. Coming soon.');
  error('Page not found.');
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
route();
