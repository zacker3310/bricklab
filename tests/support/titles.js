// The rule the titles of the studio keep, written apart from the code that makes them. Title Case: the first word, the
// last and every main word take a capital, and a small word between them takes none. `faults` gives the words of a title
// that break it, and nothing of a title that keeps it.
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'by', 'for', 'from', 'with', 'as']);
// What is measured is written as it always is.
const UNITS = new Set(['mm', 'cm', 'px', 'studs', 'stud', 'plates', 'plate']);
// "On" is no small word here: it says how the steps are, as Off does.
const ADVERBS = /^Half Steps On or Off$/;
const bare = (word) => (/^\(\./.test(word) ? '' : word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''));

// `line` is for one line of what is drawn: a title set on two of them can have a small word at the end of the first.
export function faults(title, { line = false } = {}) {
  if (ADVERBS.test(title)) return [];
  const words = title.split(/\s+/).map(bare),
    said = words.filter(Boolean),
    unit = (word) => {
      const at = title.indexOf(word);
      return UNITS.has(word) && (title[at - 1] === '(' || /[\d.,] $/.test(title.slice(0, at)));
    };
  return said.filter((word, i) => {
    const edge = i === 0 || i === said.length - 1,
      low = /^\p{Ll}/u.test(word);
    if (!/^\p{L}/u.test(word) || unit(word)) return false;
    if (!SMALL.has(word.toLowerCase())) return low;
    return edge ? low && !line : !low && word.length > 1 && word !== word.toUpperCase();
  });
}
