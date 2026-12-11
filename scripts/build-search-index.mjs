// Builds one search index per semester from the content files.
//
// Run it by hand after content changes, like the other generators:
//   node scripts/build-search-index.mjs          all semesters
//   node scripts/build-search-index.mjs 402      one semester
//
// Output: content/<semester>/search-index.js, read by js/search.js.
// Nothing on the site is searched at runtime: the browser only ever reads
// this file, which is a word -> lecture list, not the text itself.

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CONTENT = path.join(ROOT, "content");

const STOP = new Set([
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

// Must match questionKey() in js/practice.js: a search result for a question
// carries this key, and the page finds the card that has it.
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

function words(text) {
  const out = [];
  const lower = text.toLowerCase();
  WORDS.lastIndex = 0;
  let match;
  while ((match = WORDS.exec(lower))) {
    const word = match[0];
    if (!STOP.has(word)) out.push(word);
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
  return parts.join(" ");
}

function indexable(block) {
  if (block.type === "details") return false; // the raw extraction dump, a duplicate of the page
  const text = blockText(block).trim();
  if (!text) return false;
  return !SKIP.some((pattern) => pattern.test(text));
}

function readScript(file, key) {
  const source = fs.readFileSync(file, "utf8");
  const window = {};
  new Function("window", source)(window);
  return window[key];
}

// A PDF font can replace letters with private-use code points: in one 402
// lecture "pituitary" is stored as "\ue048ituit\ue039ry". Each glyph stands for
// one letter, always the same one inside a file, so the mapping is learned by
// trying all 26 letters and keeping the one that turns the most broken words
// into words the rest of the corpus already uses.
function learnGlyphs(texts, vocabulary) {
  const glyphs = new Set();
  for (const text of texts) {
    for (const ch of text) {
      const code = ch.codePointAt(0);
      if (code >= 0xe000 && code <= 0xf8ff) glyphs.add(ch);
    }
  }
  if (!glyphs.size) return new Map();
  const map = new Map();
  for (const glyph of glyphs) {
    let best = { letter: "", hits: 0 };
    for (const letter of "abcdefghijklmnopqrstuvwxyz") {
      let hits = 0;
      for (const text of texts) {
        if (!text.includes(glyph)) continue;
        for (const raw of text.toLowerCase().match(/[a-z\ue000-\uf8ff]{3,}/g) || []) {
          if (!raw.includes(glyph)) continue;
          if (vocabulary.has(raw.split(glyph).join(letter))) hits++;
        }
      }
      if (hits > best.hits) best = { letter, hits };
    }
    if (best.letter) map.set(glyph, best.letter);
  }
  return map;
}

function repair(text, map) {
  if (!map.size) return text;
  let out = "";
  for (const ch of text) out += map.get(ch) ?? ch;
  return out;
}

function listSemesters() {
  return fs.readdirSync(CONTENT).filter((name) => /^\d{3}$/.test(name)).sort();
}

function buildSemester(semester, vocabulary) {
  const folder = path.join(CONTENT, semester);
  const lecturesFolder = path.join(folder, "lectures");
  const catalog = readScript(path.join(folder, "catalog.js"), "libraryCatalog");
  const byId = new Map(catalog.lectures.map((entry) => [entry.id, entry]));

  const files = fs.readdirSync(lecturesFolder).filter((name) => name.endsWith(".js")).sort();
  const lectures = [];
  const postings = new Map();

  for (const file of files) {
    const id = file.replace(/\.js$/, "");
    const data = readScript(path.join(lecturesFolder, file), "lectureData");
    if (!data || !Array.isArray(data.blocks)) continue;

    const blocks = data.blocks.map(blockText).filter(Boolean);
    const glyphs = learnGlyphs(blocks, vocabulary);
    const entry = byId.get(id) ?? { title: id, subjectTitle: "", branch: null };

    const counts = new Map();
    for (const block of data.blocks) {
      if (!indexable(block)) continue;
      for (const word of words(repair(blockText(block), glyphs))) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
    if (!counts.size) continue;

    const index = lectures.length;
    lectures.push({
      id,
      title: entry.title,
      subject: entry.subjectTitle || "",
      branch: entry.branch || "",
      blocks: data.blocks.length,
      words: [...counts.values()].reduce((a, b) => a + b, 0),
      // Only the lectures whose PDF font replaced letters carry this.
      glyphs: glyphs.size ? [...glyphs].map(([glyph, letter]) => [glyph.codePointAt(0), letter]) : undefined,
    });
    for (const [word, count] of counts) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push(index, Math.min(count, 9));
    }
  }

  // MCQs: the question, its options and its explanation are searchable, and a
  // result opens the lecture's question list at that question.
  const mcqs = { ids: [], texts: [], topics: [], lectures: [], terms: [], postings: [] };
  const mcqFile = path.join(folder, "mcqs.js");
  if (fs.existsSync(mcqFile)) {
    const bank = readScript(mcqFile, "practiceQuestions");
    const legacy = readScript(mcqFile, "lectureMcqs");
    const questions = Array.isArray(bank)
      ? bank
      : Object.entries(legacy ?? {}).flatMap(([lectureId, list]) =>
          list.map((question) => ({ ...question, lectureIds: [lectureId] })));
    const lectureIndex = new Map(lectures.map((lecture, index) => [lecture.id, index]));
    const byTerm = new Map();

    for (const question of questions) {
      const text = [question.question, ...(question.options ?? []).map((option) => option.text), question.explanation]
        .filter((part) => typeof part === "string")
        .join(" ");
      const counts = new Map();
      for (const word of words(text)) counts.set(word, (counts.get(word) ?? 0) + 1);
      if (!counts.size) continue;
      const at = mcqs.ids.length;
      mcqs.ids.push(questionKey(question));
      mcqs.texts.push(String(question.question ?? "").slice(0, 220));
      mcqs.topics.push(String(question.topic ?? "").slice(0, 80));
      mcqs.lectures.push(lectureIndex.get((question.lectureIds ?? [])[0]) ?? -1);
      for (const [word, count] of counts) {
        if (!byTerm.has(word)) byTerm.set(word, []);
        byTerm.get(word).push(at, Math.min(count, 9));
      }
    }
    mcqs.terms = [...byTerm.keys()].sort();
    mcqs.postings = mcqs.terms.map((term) => byTerm.get(term));
  }

  const terms = [...postings.keys()].sort();
  return {
    semester,
    built: new Date().toISOString().slice(0, 10),
    lectures,
    terms,
    postings: terms.map((term) => postings.get(term)),
    mcqs,
  };
}

// The vocabulary is every word the clean text already uses, so a repaired word
// can be checked against it.
function corpusVocabulary(semesters) {
  const vocabulary = new Set();
  for (const semester of semesters) {
    const folder = path.join(CONTENT, semester, "lectures");
    for (const file of fs.readdirSync(folder).filter((name) => name.endsWith(".js"))) {
      const data = readScript(path.join(folder, file), "lectureData");
      for (const block of data?.blocks ?? []) {
        const text = blockText(block);
        if (/[\ue000-\uf8ff]/.test(text)) continue;
        for (const word of words(text)) vocabulary.add(word);
      }
    }
  }
  return vocabulary;
}

const wanted = process.argv[2] ? [process.argv[2]] : listSemesters();
const vocabulary = corpusVocabulary(wanted);
let rawTotal = 0;
let gzipTotal = 0;

for (const semester of wanted) {
  const index = buildSemester(semester, vocabulary);
  const file = path.join(CONTENT, semester, "search-index.js");
  const body =
    "window.searchIndexBySemester ??= {};\n" +
    `window.searchIndexBySemester[${JSON.stringify(semester)}] = ${JSON.stringify(index)};\n`;
  fs.writeFileSync(file, body);
  const bytes = Buffer.byteLength(body);
  const gz = zlib.gzipSync(body).length;
  rawTotal += bytes;
  gzipTotal += gz;
  console.log(
    `${semester}: ${index.lectures.length} lectures, ${index.terms.length} terms, ` +
      `${index.mcqs.ids.length} MCQs, ${(bytes / 1024 / 1024).toFixed(2)} MB raw, ` +
      `${(gz / 1024 / 1024).toFixed(2)} MB gzip`
  );
}
console.log(
  `total ${(rawTotal / 1024 / 1024).toFixed(2)} MB raw, ${(gzipTotal / 1024 / 1024).toFixed(2)} MB gzip`
);
