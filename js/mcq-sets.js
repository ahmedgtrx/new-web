// How the module MCQ list names its rows.
//
// Every row reads "Subject · Topic" with a kind chip (past exam, high-yield,
// training, practice, bank). The subject is the panel the questions sit in, and
// the topic, kind and year are read from the source names already stored on each
// question, so no set is tagged by hand.
//
// Loaded before js/module-practice.js.

const SET_KIND_ORDER = ["high-yield", "past", "practice", "bank", "training", "other"];
const SET_KIND_LABEL = {
  "high-yield": "High-yield",
  past: "Past exam",
  practice: "Practice",
  bank: "Bank",
  training: "Training",
  other: "",
};

// Upload names that carry no words at all. The Drive file of the same id is
// called "مهمه جدا - 01 - MSK101-1 - Scanned Important PDF - Topic Unreadable",
// so the kind comes from that name and the topic is what it says the set is: a
// scan of the important questions with no readable topic of its own.
const SET_SOURCE_OVERRIDES = {
  "4_5953808116687577059.pdf": { name: "مهمه جدا - 01 - MSK101-1 - Scanned Important PDF", topic: "Important scan" },
};

// Subject names, so a source called "⭐️ - 02 - Pharmacology - Anticoagulants"
// keeps "Anticoagulants" as the topic, and the subject it names becomes the
// row's subject where the panel has none.
const SET_SUBJECT_LABELS = {
  anatomy: "Anatomy", physiology: "Physiology", physio: "Physiology",
  biochemistry: "Biochemistry", biochem: "Biochemistry", pharmacology: "Pharmacology",
  pharma: "Pharmacology", pathology: "Pathology", patho: "Pathology",
  microbiology: "Microbiology", micro: "Microbiology", parasitology: "Parasitology",
  para: "Parasitology", histology: "Histology", histo: "Histology",
  community: "Community", ent: "ENT", ophthalmology: "Ophthalmology",
  psychiatry: "Psychiatry", psychology: "Psychology", pediatrics: "Pediatrics",
  paediatrics: "Pediatrics", medicine: "Medicine", surgery: "Surgery",
  gynaecology: "Gynaecology", gynecology: "Gynaecology", obstetrics: "Obstetrics",
  radiology: "Radiology", biostatistics: "Biostatistics", biostat: "Biostatistics",
  embryology: "Embryology", genetics: "Genetics", anat: "Anatomy", metabolism: "Metabolism",
};
const SET_SUBJECT_WORDS = new Set(Object.keys(SET_SUBJECT_LABELS));

// Bare module and university markers: MSK, FHB, HIM, Kasr, MUST.
const SET_CODE_WORDS = new Set([
  "msk", "fhb", "bio", "psy", "sta", "him", "res", "cvs", "met", "dhb", "ent",
  "com", "lmt", "cns", "urs", "kasr", "must",
]);
const SET_CODE_NUMBER = /^[a-z]{2,5}\d{2,3}(-\d+)?$/i;

// Words that name the kind of document rather than its topic.
const SET_STOP_WORDS = new Set([
  "questions", "question", "mcqs", "mcq", "msq", "qs", "q", "sheet", "sheets",
  "scanned", "solved", "answered", "answers", "answer", "no", "clean", "copy",
  "notes", "revision", "rev", "extra", "imp", "important", "highlighted",
  "quiz", "case", "cases", "study", "test", "bank", "by", "dr", "prof",
  "part", "chapter", "ch", "unit", "section", "set", "new", "updated",
  "edited", "editied", "night", "old", "online", "trial", "formative", "practice",
  "training", "corrected", "general", "solo", "pdf", "doc", "docx", "pptx",
  "on", "of", "the", "for", "to", "in", "at", "ex", "past", "maybe", "ai", "not",
  "with", "previous", "written", "scan", "university",
]);

// Stage words survive as a topic when nothing else is left, so a set whose only
// name is "Final Questions" still reads "Final".
const SET_STAGE_LABELS = {
  final: "Final", midterm: "Midterm", midterms: "Midterm", mid: "Midterm", exam: "Exam", exams: "Exam",
};
const SET_STAGE_WORDS = new Set(Object.keys(SET_STAGE_LABELS));

// Arabic source phrases, translated to what they mean. A phrase that names the
// kind of set carries that kind, so the chip and the label agree.
const SET_ARABIC_PHRASES = [
  ["امتحانات سنين فاتت", "Past exams", "past"],
  ["امتحان سنين فاتت", "Past exams", "past"],
  ["باست عملي ونظري", "Past practical and theoretical", "past"],
  ["مهمه بيجي منها", "Commonly asked", "high-yield"],
  ["مهم بيجي منها", "Commonly asked", "high-yield"],
  ["مهمه بتتكرر", "Repeated", "high-yield"],
  ["مهمه بتتتكرر", "Repeated", "high-yield"],
  ["أسئلة جامعة", "University questions", ""],
  ["اسئلة جامعة", "University questions", ""],
  ["ميدات سابقة", "Previous midterms", ""],
  ["مهمه جدا", "Very important", "high-yield"],
  ["مهم جدا", "Very important", "high-yield"],
  ["سنين فاتت", "Past exams", "past"],
  ["امتحانات", "Exams", "past"],
  ["امتحان", "Exam", "past"],
  ["مهمه", "Important", "high-yield"],
  ["مهم", "Important", "high-yield"],
  ["تدريب", "Training", "training"],
  ["فارما", "Pharmacology", ""],
  ["ريتن", "Written", ""],
  ["ورق", "Papers", ""],
  ["أسئلة", "Questions", ""],
  ["اسئلة", "Questions", ""],
  ["سابقة", "Previous", ""],
  ["ميدات", "Midterms", ""],
  ["عملي", "Practical", ""],
  ["نظري", "Theoretical", ""],
  ["دهب", "", ""],
  ["مصطفى هلال", "", ""],
  ["مصطفى", "", ""],
  ["هلال", "", ""],
  ["د.", "", ""],
].map(([phrase, english, kind]) => [setArabicForm(phrase), english, kind])
  .sort((first, second) => second[0].length - first[0].length);

// Names of doctors and authors that appear in the source file names. They say
// where a set came from, not what it is about.
const SET_NAME_WORDS = new Set([
  "abdelaziz", "abdel", "aziz", "ansari", "helal", "sahar", "mahran", "harhash",
  "eissa", "kasreiny", "nageh", "shaker", "dina", "azim", "mostafa", "mohamed",
  "pentagram", "penta", "junqueira",
]);

function setCleanName(raw) {
  const text = String(raw ?? "")
    .replace(/\.(pdf|docx?|md|txt|jpe?g|png|webp)$/i, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // The Arabic sets are named "<module> / <label>"; the module is already the
  // panel, so only the label names the set.
  const folder = /[\u0600-\u06FF]/.test(text) && text.includes(" / ");
  return folder ? text.split(" / ").pop().trim() : text;
}

// Arabic writes the same letter several ways; matching one spelling misses the
// others, so the text and the phrase table are compared in one form.
function setArabicForm(text) {
  return text
    .replace(/[\u0653\u0654\u0655]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ة/g, "ه");
}

function setKindOf(text) {
  const lower = text.toLowerCase();
  // A trial or formative paper is practice, not a past exam.
  if (/trial|formative/.test(lower)) return "practice";
  if (/training|تدريب/.test(lower)) return "training";
  if (/👑|past\s*exam|past\s*paper|\bfinal ex\b|\bmidterm ex\b|\bex\s*20\d{2}/.test(lower)) return "past";
  if (/\bbank\b|بنك/.test(lower)) return "bank";
  if (/⭐|high.?yield|important|\bimp\b|مهم/.test(lower)) return "high-yield";
  if (/\bexams?\b/.test(lower)) return "past";
  return "practice";
}

function setYearOf(text) {
  const match = text.match(/\b(20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

// Longest first, so "physiology" is taken before "physio" when a name is only
// subject words and codes glued together ("Physio.msk-2").
const SET_NOISE_PARTS = [...new Set([
  ...Object.keys(SET_SUBJECT_LABELS), ...SET_STOP_WORDS, ...SET_CODE_WORDS, ...SET_STAGE_WORDS,
])].sort((a, b) => b.length - a.length);

function setLetters(token) {
  return token.toLowerCase().replace(/[^a-z]/g, "");
}

// A token made only of subject words, module codes and stop words says nothing
// about the topic: "Physio.msk-2" and "Pharmacology" both go.
function setTokenIsNoise(token) {
  if (token === "&" || token === "/") return false;
  if (!/[\p{L}\p{N}]/u.test(token)) return true;
  if (SET_CODE_NUMBER.test(token)) return true;
  const core = setLetters(token);
  // A word in another script (Arabic) is a topic word, not noise.
  if (!core) return !/\p{L}/u.test(token);
  if (SET_SUBJECT_WORDS.has(core) || SET_STOP_WORDS.has(core) || SET_STAGE_WORDS.has(core)) return true;
  if (SET_CODE_WORDS.has(core)) return true;
  if (/^l\d+$/.test(core)) return true;
  let rest = core;
  let changed = true;
  while (rest && changed) {
    changed = false;
    for (const part of SET_NOISE_PARTS) {
      if (rest.startsWith(part)) {
        rest = rest.slice(part.length);
        changed = true;
        break;
      }
    }
  }
  return rest === "";
}

function setEnglishTopic(text, year, kind) {
  // Brackets usually hold a stage ("(Midterm)") but sometimes the topic
  // ("(Cytology)"), so they are opened up rather than thrown away.
  const cleaned = text.replace(/[()]/g, " ").replace(/&/g, " & ").replace(/·/g, " ").replace(/\s*\/\s*/g, " / ");
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const arabicWords = [];
  const latinWords = [];
  const stages = [];
  let subject = "";
  for (const token of tokens) {
    if (/^\d/.test(token)) {
      // Keep the set's own year on a past exam, drop counts and upload stamps.
      if (kind === "past" && Number(token) === year) latinWords.push(String(year));
      continue;
    }
    const core = setLetters(token);
    if (SET_SUBJECT_LABELS[core]) {
      subject = subject || SET_SUBJECT_LABELS[core];
      continue;
    }
    if (SET_STAGE_WORDS.has(core)) {
      if (!stages.includes(core)) stages.push(core);
      continue;
    }
    if (setTokenIsNoise(token)) continue;
    // "m.shaker" is a name written with an initial; every part of it is one.
    const nameParts = token.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    if (SET_NAME_WORDS.has(core) || (nameParts.length && nameParts.every(part => part.length === 1 || SET_NAME_WORDS.has(part)))) continue;
    if (/^[a-z]$/i.test(token)) continue;
    const word = token.replace(/^[-.,;:]+|[-.,;:]+$/g, "");
    if (/[\u0600-\u06FF]/.test(word)) arabicWords.push(word);
    else latinWords.push(word);
  }
  // A name written in two scripts ("فارما ... - Previous midterm questions")
  // keeps the script that carries more of the name.
  const words = arabicWords.length && arabicWords.length >= latinWords.length ? arabicWords : latinWords;
  // "Final exam questions" reads as "Final", not "Final exam".
  const stage = stages.find(name => /^(final|midterm|mid|paper|papers)$/.test(name)) ?? stages[0] ?? "";
  const stageLabel = stage ? SET_STAGE_LABELS[stage] : "";
  const kept = words.filter(word => !SET_STAGE_WORDS.has(setLetters(word)));
  const seen = new Set();
  const unique = [];
  const arabicTopic = kept.some(word => /[\u0600-\u06FF]/.test(word));
  if (stageLabel && !arabicTopic) unique.push(stageLabel);
  for (const word of kept) {
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(word);
  }
  const topic = unique.join(" ")
    .replace(/\s+/g, " ")
    .replace(/^[&/]+\s*|\s*[&/]+$/g, "")
    .replace(/\s+(and|or|with)$/i, "")
    .trim();
  const spaced = topic.replace(/\b([a-z])\.\s*(\S)/gi, (all, initial, next) => `${initial.toUpperCase()}. ${next.toUpperCase()}`);
  return {
    topic: spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "",
    subject,
  };
}

const SET_NAME_CACHE = new Map();

function describeSetName(raw) {
  const cacheKey = String(raw ?? "");
  if (SET_NAME_CACHE.has(cacheKey)) return SET_NAME_CACHE.get(cacheKey);
  const set = readSetName(cacheKey);
  SET_NAME_CACHE.set(cacheKey, set);
  return set;
}

function readSetName(raw) {
  const override = SET_SOURCE_OVERRIDES[String(raw ?? "").trim()];
  const original = setCleanName(override?.name ?? raw);
  if (!original) return { kind: "other", topic: "", year: null, subject: "" };
  const index = (String(raw ?? "").match(/\((\d+)\)/) ?? [])[1] ?? "";
  // Arabic phrases become their English meaning before anything else, so the
  // rest of the naming works on one language.
  let text = setArabicForm(original);
  let arabicLabel = "";
  let arabicKind = "";
  for (const [phrase, english, kind] of SET_ARABIC_PHRASES) {
    if (!text.includes(phrase)) continue;
    text = text.split(phrase).join(english ? ` ${english} ` : " ");
    if (english && !arabicLabel) arabicLabel = english;
    if (kind && !arabicKind) arabicKind = kind;
  }
  text = text.replace(/\s+/g, " ").trim();
  const kind = arabicKind || setKindOf(text) || setKindOf(original);
  const year = setYearOf(original);
  if (override?.topic) return { kind, topic: override.topic, year, subject: setSubjectOf(text) };
  // Every "Final question bank" file is one bank, not one row per PDF.
  if (kind === "bank") {
    return {
      kind,
      topic: /\bfinal\b/i.test(text) ? "Final question bank" : "Question bank",
      year,
      subject: setSubjectOf(text),
    };
  }
  const fromText = setEnglishTopic(text, year, kind);
  let topic = fromText.topic;
  // An Arabic label beats a bare stage word left in the English part: the set
  // says "past exams" and the file only adds "Metabolism".
  if (arabicLabel && (!topic || /^(exam|midterm|final|paper)$/i.test(topic))) {
    topic = [arabicLabel, index].filter(Boolean).join(" ");
  } else if (kind === "past" && /^(exam|paper)$/i.test(topic)) {
    topic = "Past exams";
  }
  if (topic) return { kind, topic, year, subject: fromText.subject };
  if (!/[\p{L}]/u.test(text)) return { kind: "other", topic: "Unnamed source", year, subject: fromText.subject };
  // Nothing but a name was left, so the row says what kind of set it is.
  const fallback = { past: "Past paper", practice: "Practice set", training: "Training set", bank: "Question bank", "high-yield": "Important questions" }[kind] ?? "Set";
  const labelled = kind === "past" && year ? `${fallback} ${year}` : fallback;
  return { kind, topic: labelled, year, subject: fromText.subject };
}

function setSubjectOf(text) {
  for (const token of text.split(/\s+/)) {
    const label = SET_SUBJECT_LABELS[setLetters(token)];
    if (label) return label;
  }
  return "";
}

// One question's set: its subtopic when that already names the collection, and
// the source file name otherwise. Both are cleaned by the same rules.
function describeQuestionSet(question, fallbackSubject = "") {
  const subtopic = typeof question?.subtopic === "string" ? question.subtopic.trim() : "";
  const source = (question?.sources ?? []).find(src => typeof src?.file === "string" && src.file.trim())?.file ?? "";
  const fromSubtopic = subtopic ? describeSetName(subtopic) : null;
  const fromSource = source ? describeSetName(source) : null;
  const set = (fromSubtopic && fromSubtopic.topic ? fromSubtopic : fromSource ?? fromSubtopic) ??
    { kind: "other", topic: "Set", year: null, subject: "" };
  // The panel's subject covers a subject panel, and the source name covers the
  // module-level panel where the questions carry no lecture subject.
  const subject = fallbackSubject || set.subject || "";
  // Sets that read the same inside one subject are one row: two files that both
  // name themselves "Midterm" are the same set to study from.
  const topic = set.topic.toLowerCase() === "training" ? "Training set" : set.topic;
  return {
    kind: set.kind,
    topic,
    year: set.year,
    subject,
    // Only a past exam is told apart by its year; other kinds merge by name.
    key: `${subject}|${set.kind}|${set.kind === "past" ? set.year ?? "" : ""}|${topic.toLowerCase()}`,
  };
}

function setChipLabel(kind, year) {
  const label = SET_KIND_LABEL[kind] ?? "";
  if (!label) return "";
  return kind === "past" && year ? `${label} ${year}` : label;
}

function setLabel(subject, topic) {
  return subject && topic ? `${subject} · ${topic}` : topic || subject || "";
}

// High-yield first, then past exams newest to oldest, then topic practice A to Z,
// then banks and training sets, and anything unnamed last.
function compareSets(first, second) {
  const firstOrder = SET_KIND_ORDER.indexOf(first.kind);
  const secondOrder = SET_KIND_ORDER.indexOf(second.kind);
  if (firstOrder !== secondOrder) return firstOrder - secondOrder;
  if (first.kind === "past" && first.year !== second.year) {
    if (!first.year) return 1;
    if (!second.year) return -1;
    return second.year - first.year;
  }
  const byTopic = String(first.topic).localeCompare(String(second.topic), "en", { sensitivity: "base" });
  if (byTopic) return byTopic;
  return second.questions.length - first.questions.length;
}
