import { renderChoice } from './choice.js';
import { renderCommand } from './command.js';
import { renderDragDrop } from './dragdrop.js';
import { renderMisconfig } from './misconfig.js';

// Add a new puzzle type by adding one renderer here. A renderer takes the puzzle JSON and
// returns { el, check() } where check() returns { ok, message }.
export const PUZZLE_TYPES = {
  choice: renderChoice,
  command: renderCommand,
  dragdrop: renderDragDrop,
  misconfig: renderMisconfig,
};
