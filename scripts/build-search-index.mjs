// Builds one search index per semester from the content files.
//
// Run it by hand after content changes, like the other generators:
//   node scripts/build-search-index.mjs          all semesters
//   node scripts/build-search-index.mjs 402      one semester
//
// Output: content/<semester>/search-index.js, read by js/search.js.
// The browser ranks these entries and fetches snippets for the best matches.

import { fileURLToPath } from "node:url";
import utils from "../js/content-utils.js";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const { resolvePlacements, searchWords, searchText, blockText, questionKey } = utils;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");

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
      for (const word of searchWords(searchText(block, glyphs))) {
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
  const mcqs = { ids: [], texts: [], topics: [], lectures: [], modules: [], written: [], terms: [], postings: [] };
  const mcqFile = path.join(folder, "mcqs.js");
  if (fs.existsSync(mcqFile)) {
    const bank = readScript(mcqFile, "practiceQuestions");
    const legacy = readScript(mcqFile, "lectureMcqs");
    const questions = Array.isArray(bank)
      ? resolvePlacements(bank)
      : Object.entries(legacy ?? {}).flatMap(([lectureId, list]) =>
          list.map((question) => ({ ...question, lectureIds: [lectureId] })));
    const panels = readScript(mcqFile, "practiceExamPanels") ?? {};
    for (const panel of Object.values(panels)) {
      if (panel.separateQuestionFile) {
        const file = path.join(ROOT, panel.separateQuestionFile);
        questions.push(...readScript(file, "separateExamQuestions"));
      }
    }
    const lectureIndex = new Map(lectures.map((lecture, index) => [lecture.id, index]));
    const byTerm = new Map();

    for (const question of questions) {
      const text = [question.question, ...(question.options ?? []).map((option) => option.text), question.explanation]
        .filter((part) => typeof part === "string")
        .join(" ");
      const counts = new Map();
      for (const word of searchWords(text)) counts.set(word, (counts.get(word) ?? 0) + 1);
      if (!counts.size) continue;
      const at = mcqs.ids.length;
      mcqs.ids.push(questionKey(question));
      mcqs.modules.push(question.moduleId ?? "");
      mcqs.written.push(Boolean(question.showAsWritten));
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
        for (const word of searchWords(text)) vocabulary.add(word);
      }
    }
  }
  return vocabulary;
}

const wanted = process.argv[2] ? [process.argv[2]] : listSemesters();
const vocabulary = corpusVocabulary(listSemesters());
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

// Library can offer exam practice without downloading a question bank.
const examModules = {};
for (const semester of listSemesters()) {
  const file = path.join(CONTENT, semester, "mcqs.js");
  if (!fs.existsSync(file)) continue;
  const modules = new Set(Object.keys(readScript(file, "practiceExamPanels") ?? {}));
  for (const q of readScript(file, "practiceQuestions") ?? []) {
    if (q.moduleId && (q.examStages?.length || q.showAsWritten || q.showInExamPractice)) modules.add(q.moduleId);
  }
  examModules[semester] = [...modules].sort();
}
fs.writeFileSync(path.join(CONTENT, "exam-modules.js"),
  "window.examModules = " + JSON.stringify(examModules, null, 2) + ";\n");
