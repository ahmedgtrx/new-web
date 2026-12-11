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

// Upload names that carry no words at all. Resolved once from the Drive file of
// the same id, so the set keeps its real name instead of "Unnamed source".
const SET_SOURCE_ALIASES = {
  "4_5953808116687577059.pdf": "مهمه جدا - 01 - MSK101-1 - Scanned Important PDF - Topic Unreadable.pdf",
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
  embryology: "Embryology", genetics: "Genetics", anat: "Anatomy",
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
  "with", "previous",
]);

// Stage words survive as a topic when nothing else is left, so a set whose only
// name is "Final Questions" still reads "Final".
const SET_STAGE_LABELS = {
  final: "Final", midterm: "Midterm", mid: "Midterm", exam: "Exam", exams: "Exam",
  paper: "Paper", papers: "Paper",
};
const SET_STAGE_WORDS = new Set(Object.keys(SET_STAGE_LABELS));

// Arabic source labels: what the label says decides the kind, and it becomes the
// topic only when the name carries nothing else.
const SET_ARABIC_LABELS = [
  [/بيجي منها/, "Commonly asked"],
  [/بتتتكرر|بتتكرر/, "Repeated"],
  [/جداا+|جدا\s*جدا|جدا/, "Very important"],
  [/تدريب/, "Training"],
  [/امتحان/, "Past exams"],
  [/مهمه|مهم/, "Important"],
];

function setCleanName(raw) {
  return String(raw ?? "")
    .replace(/\.(pdf|docx?|md|txt|jpe?g|png|webp)$/i, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function setKindOf(text) {
  const lower = text.toLowerCase();
  // A trial or formative paper is practice, not a past exam.
  if (/trial|formative/.test(lower)) return "practice";
  if (/training|تدريب/.test(lower)) return "training";
  if (/👑|past\s*exam|امتحان|سنين فاتت|\bfinal ex\b|\bmidterm ex\b|\bex\s*20\d{2}/.test(lower)) return "past";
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
  return {
    topic: topic ? topic.charAt(0).toUpperCase() + topic.slice(1) : "",
    subject,
  };
}

function setArabicLabel(text) {
  const label = text.includes(" / ") ? text.split(" / ").pop().trim() : text;
  if (!/[\u0600-\u06FF]/.test(label)) return null;
  const index = label.match(/\((\d+)\)/);
  let base = "";
  for (const [pattern, name] of SET_ARABIC_LABELS) {
    if (pattern.test(label)) {
      base = name;
      break;
    }
  }
  const rest = label
    .replace(/\((\d+)\)/g, " ")
    .replace(/مهمه|مهم|جداا+|جدا|بتتكرر|بتتتكرر|بيجي منها|تدريب|امتحانات|امتحان|سنين فاتت/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { base, rest, index: index?.[1] ?? "" };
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
  const aliased = SET_SOURCE_ALIASES[String(raw ?? "").trim()];
  const text = setCleanName(aliased ?? raw);
  if (!text) return { kind: "other", topic: "", year: null, subject: "" };
  const kind = setKindOf(text);
  const year = setYearOf(text);
  // Every "Final question bank" file is one bank, not one row per PDF.
  if (kind === "bank") {
    return {
      kind,
      topic: /\bfinal\b/i.test(text) ? "Final question bank" : "Question bank",
      year,
      subject: setSubjectOf(text),
    };
  }
  const arabic = setArabicLabel(text);
  // The rest of an Arabic label still holds the real topic when it has one.
  const fromRest = arabic?.rest ? setEnglishTopic(arabic.rest, year, kind) : { topic: "", subject: "" };
  const fromText = setEnglishTopic(text, year, kind);
  const subject = fromRest.subject || fromText.subject;
  let topic = "";
  if (arabic) {
    if (fromRest.topic) topic = fromRest.topic;
    else if (arabic.base) topic = [arabic.base, arabic.index].filter(Boolean).join(" ");
  }
  if (!topic) topic = fromText.topic;
  if (topic) return { kind, topic, year, subject };
  if (!/[\p{L}]/u.test(text)) return { kind: "other", topic: "Unnamed source", year, subject };
  const fallback = { past: "Past paper", practice: "Practice set", training: "Training set", bank: "Question bank", "high-yield": "Important questions" }[kind] ?? "Set";
  return { kind, topic: fallback, year, subject };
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
