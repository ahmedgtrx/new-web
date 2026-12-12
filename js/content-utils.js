const SEARCH_STOP = new Set([
  "the", "of", "and", "for", "with", "are", "was", "were", "has", "have",
  "not", "but", "which", "can", "may", "been", "their", "there", "these",
  "those", "you", "your", "our", "they", "them", "than", "then", "also",
  "more", "most", "such", "when", "where", "how", "who", "what", "all",
  "any", "each", "other", "into", "over", "under", "between", "during",
  "within", "after", "before", "above", "below", "out", "up", "down",
  "only", "same", "some", "very", "its", "this", "that", "from", "will",
  "would", "should", "could", "does", "did", "one", "two", "use", "used",
  "using", "might", "must", "per", "via", "etc",
]);

// Lines the extraction left behind. They are navigation, not content, and
// they would otherwise win searches: there are 3,708 slide markers alone,
// all of them in 402.
const SKIP = [
  /^Slide \d+ · Original PowerPoint$/i,
  /^No extractable slide text/i,
  /^Contains \d+ visual element/i,
  /^Page \d+$/i,
  /^Original extraction/i,
];

const WORDS = /[a-z0-9\u0600-\u06ff\u0370-\u03ff]{3,}/g;

// Stable keys survive option cleanup and bank reordering.
function questionKey(question) {
  if (question.id) return question.id;
  const text = String(question.question ?? "");
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `q${hash.toString(16).padStart(8, "0")}`;
}

function searchWords(text) {
  const out = [];
  const lower = text.toLowerCase();
  WORDS.lastIndex = 0;
  let match;
  while ((match = WORDS.exec(lower))) {
    const word = match[0];
    if (!SEARCH_STOP.has(word)) out.push(word);
  }
  return out;
}

// A block's own text, without the fields that are not prose.
function blockText(block) {
  const parts = [];
  for (const key of ["text", "summary", "title", "caption"]) {
    if (typeof block[key] === "string") parts.push(block[key]);
  }
  if (Array.isArray(block.items)) {
    for (const item of block.items) if (typeof item === "string") parts.push(item);
  }
  if (Array.isArray(block.nested)) {
    for (const group of block.nested) {
      if (Array.isArray(group)) parts.push(...group.filter((x) => typeof x === "string"));
    }
  }
  for (const values of [block.columns, ...(block.rows ?? [])]) {
    if (Array.isArray(values)) parts.push(...values.map(String));
  }
  return parts.join(" ");
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function searchText(block, glyphs) {
  if (block.type === "details" || block.type === "source") return "";
  const text = blockText(block).trim();
  if (!text || SKIP.some(pattern => pattern.test(text))) return "";
  if (!glyphs?.size) return text;
  return Array.from(text, ch => glyphs.get(ch) ?? ch).join("");
}

// Some exams repeat a question with different option letters. Keep each
// placement's original ID, explanation and sources while sharing its content.
function resolvePlacements(bank) {
  const originals = new Map(bank.map(q => [q.id, q]));
  return bank.map(q => {
    if (!q.sameQuestionAs) return q;
    const source = originals.get(q.sameQuestionAs);
    const order = q.optionOrder ?? source.options.map(option => option.id);
    const options = order.map((letter, index) => ({
      id: source.options[index].id,
      text: source.options.find(option => option.id === letter).text
    }));
    return {
      ...q, question: source.question, options,
      correctOptionId: options[order.indexOf(source.correctOptionId)].id
    };
  });
}

if (typeof module !== "undefined") module.exports = { resolvePlacements, searchWords, questionKey, searchText, blockText };
