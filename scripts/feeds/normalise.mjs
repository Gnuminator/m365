// Page text normaliser and hash (issue #464, epic #124).
// Turns the rendered HTML of a page into clean text, a list of headings and a sha256 of that text, so that
// a changed footer, timestamp or view counter does not look like a change to the page.
// Standard library only. No network. Never writes anything.
//
// Terms: we keep the hash and the headings. The clean text is returned so a caller can hash and compare it,
// but a caller must not store it (Learn terms, docs/research/retiring-docs-angle.md move 3).
//
// What is removed, on purpose and no more:
//   - whole elements: script, style, noscript, template, svg, nav, footer, aside, form, button, iframe
//     (header is kept on purpose: a simple page may put its title there)
//   - HTML comments
//   - <time> elements (publish and update stamps)
//   - a whole line that is only metadata: "Last updated on <date>", "Updated <date>", "Article, <date>, N minutes to read",
//     "N views", "N contributors", "Was this page helpful?"
// Dates inside normal sentences are kept, because "retires on 31 March 2027" is exactly the change we want to see.
import { createHash } from 'node:crypto';

const DROP_ELEMENTS = ['script', 'style', 'noscript', 'template', 'svg', 'nav', 'footer', 'aside', 'form', 'button', 'iframe'];
const BLOCK_TAGS = 'address|article|blockquote|br|dd|details|div|dl|dt|fieldset|figcaption|figure|h[1-6]|hr|li|main|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul';

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', copy: '(c)', bull: '*' };

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4}|${MONTH}\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}\\s+${MONTH}\\s+\\d{4})`;
const META_LINES = [
  new RegExp(`^(?:last\\s+)?(?:updated|modified|reviewed)(?:\\s+on)?\\s*:?\\s*${DATE}$`, 'i'),
  new RegExp(`^(?:article|module|training)\\s*[|*:-]*\\s*${DATE}.*$`, 'i'),
  /^[\d,.]+\s*(?:views?|readers?|contributors?|visits?)$/i,
  /^\d+\s+(?:minutes?|min)\s+to\s+read$/i,
  // Only the helpful prompt. Bare Yes, No or Feedback lines are kept, because a table cell that flips from Yes to No is a real change.
  /^was this page helpful\??$/i,
];

function decodeEntities(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

function dropElement(html, tag) {
  // Non-greedy match of an element and everything in it. Nested copies of the same tag are handled by repeating.
  const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi');
  let prev;
  do {
    prev = html;
    html = html.replace(re, ' ');
  } while (html !== prev);
  // An unclosed element: drop from its opening tag to the end, which is the safe side for scripts and styles.
  return html.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*$`, 'i'), ' ');
}

function tidyLines(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/[ \t ]+/g, ' ').trim();
    if (!line) continue;
    if (META_LINES.some((re) => re.test(line))) continue;
    out.push(line);
  }
  return out;
}

export function normalise(html) {
  if (typeof html !== 'string') throw new TypeError('normalise needs a string of HTML');
  let h = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<!--[\s\S]*$/, ' ');
  for (const tag of DROP_ELEMENTS) h = dropElement(h, tag);
  h = dropElement(h, 'time');

  // Headings first, from the cleaned HTML, so they are in page order.
  const headings = [];
  h = h.replace(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (m, tag, inner) => {
    const t = decodeEntities(inner.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (t) headings.push(t);
    return `\n${t}\n`;
  });

  h = h.replace(new RegExp(`</?(?:${BLOCK_TAGS})\\b[^>]*>`, 'gi'), '\n');
  h = h.replace(/<[^>]*>/g, ' ');
  h = decodeEntities(h);
  const text = tidyLines(h).join('\n');
  return { text, headings, sha256: createHash('sha256').update(text, 'utf8').digest('hex') };
}

// Command line: node scripts/feeds/normalise.mjs <file.html>  prints the hash and the headings, never the text.
if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const { readFileSync } = await import('node:fs');
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/feeds/normalise.mjs <file.html>');
    process.exit(2);
  }
  const { headings, sha256 } = normalise(readFileSync(file, 'utf8'));
  console.log(JSON.stringify({ sha256, headings }, null, 2));
}
