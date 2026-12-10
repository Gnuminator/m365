// Path scope fragments. Reader for the rule in content/validate_kb.py (load_scope_fragments).
//
// A source pin has a base pathScope in content/kb/pins/<pin>.json. Extra paths live in NEW files,
// content/kb-pin-scope/<pin id>/<name>.txt, one repo path per line, lines starting with # are comments.
// The effective scope of a pin is its pathScope plus every fragment. A record PR adds a fragment file
// instead of editing the pin file, so two PRs never change the same file.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.txt$/;

/** Where fragments live for a pins folder laid out as content/kb/pins: content/kb-pin-scope. */
export function defaultScopeDir(pinsDir) {
  return join(pinsDir, '..', '..', 'kb-pin-scope');
}

export function fragmentPaths(scopeDir, pinId) {
  if (!scopeDir || !/^[a-z0-9][a-z0-9-]*$/.test(pinId || '')) return [];
  const dir = join(scopeDir, pinId);
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    if (!NAME.test(name)) continue;
    for (const raw of readFileSync(join(dir, name), 'utf8').split('\n')) {
      const line = raw.trim();
      if (line && !line.startsWith('#')) out.push(line);
    }
  }
  return out;
}

/** pathScope of the pin file plus its fragments, without repeats. */
export function effectiveScope(pin, scopeDir) {
  const base = Array.isArray(pin.pathScope) ? pin.pathScope : [];
  return [...new Set([...base, ...fragmentPaths(scopeDir, pin.id)])];
}
