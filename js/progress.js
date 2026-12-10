// Local progress, stored in localStorage. Falls back to memory if storage is blocked.
const KEY = 'm365.progress.v1';
let mem = { rooms: {} };

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* storage blocked or corrupt */ }
  return mem;
}
function save(data) {
  mem = data;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
}
function room(data, id) {
  data.rooms ||= {};
  return (data.rooms[id] ||= { solved: {}, hints: {}, completed: false });
}

export const progress = {
  get(id) { return room(load(), id); },
  markSolved(id, puzzleId, totalPuzzles) {
    const d = load(); const r = room(d, id);
    r.solved[puzzleId] = true;
    if (Object.keys(r.solved).length >= totalPuzzles) r.completed = true;
    save(d);
  },
  setHints(id, puzzleId, n) {
    const d = load(); const r = room(d, id);
    r.hints[puzzleId] = Math.max(r.hints[puzzleId] || 0, n);
    save(d);
  },
  reset(id) { const d = load(); delete d.rooms[id]; save(d); },
};
