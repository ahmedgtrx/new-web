// Search over every lecture, topic and MCQ in a semester.
//
// The index is built by scripts/build-search-index.mjs and shipped as
// content/<semester>/search-index.js. Nothing here runs until the student
// touches the box, so the library page never pays for the index.
//
// A result is not a lecture title. It is a passage: the search fetches the two
// or three lectures that scored highest, finds the block that holds the words,
// and links to lecture.html?id=...&block=N&q=..., which is the page's own
// jump-to-block mechanism.

const SEARCH = {
  indexes: new Map(),      // semester -> index object
  loading: new Map(),      // semester -> promise
  query: "",
  results: [],
  active: -1,
  scope: "semester",       // "semester" or "all"
  run: 0,
};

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

function searchWords(text) {
  const out = [];
  for (const raw of String(text).toLowerCase().match(/[a-z0-9\u0600-\u06ff\u0370-\u03ff]{2,}/g) || []) {
    if (!SEARCH_STOP.has(raw)) out.push(raw);
  }
  return out;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function searchSemester() {
  return document.documentElement.dataset.semester || "402";
}

function searchSemesters() {
  return ["101", "102", "201", "202", "301", "302", "401", "402", "501", "502"];
}

// Its own loader, so this file works on pages that do not include page-utils.
function loadSearchScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.addEventListener("load", () => {
      script.remove();
      resolve();
    });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error(`Could not load ${src}.`));
    });
    document.head.append(script);
  });
}

async function loadSearchIndex(semester) {
  if (SEARCH.indexes.has(semester)) return SEARCH.indexes.get(semester);
  if (!SEARCH.loading.has(semester)) {
    const promise = loadSearchScript(`content/${semester}/search-index.js`)
      .then(() => {
        const index = window.searchIndexBySemester?.[semester];
        if (!index) throw new Error(`No search index for ${semester}.`);
        SEARCH.indexes.set(semester, index);
        return index;
      })
      .catch((error) => {
        SEARCH.loading.delete(semester);
        throw error;
      });
    SEARCH.loading.set(semester, promise);
  }
  return SEARCH.loading.get(semester);
}

// A prefix is a range in the sorted term list, so "hyperthyro" reaches
// hyperthyroidism without any stemming.
function termIndexes(terms, prefix) {
  let low = 0;
  let high = terms.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (terms[mid] < prefix) low = mid + 1;
    else high = mid;
  }
  const found = [];
  for (let i = low; i < terms.length && found.length < 10; i++) {
    if (!terms[i].startsWith(prefix)) break;
    found.push(i);
  }
  return found;
}

const K1 = 1.2;
const B = 0.75;

function rankLectures(index, query, limit) {
  const groups = searchWords(query).map((word) => termIndexes(index.terms, word));
  if (!groups.length) return [];
  const average = index.lectures.reduce((sum, lecture) => sum + lecture.words, 0) / (index.lectures.length || 1);
  const scores = new Map();

  for (const group of groups) {
    if (!group.length) continue;
    const partial = new Map();
    for (const at of group) {
      const list = index.postings[at];
      const df = list.length / 2;
      const idf = Math.log(1 + (index.lectures.length - df + 0.5) / (df + 0.5));
      for (let i = 0; i < list.length; i += 2) {
        const lecture = list[i];
        const tf = list[i + 1];
        const length = index.lectures[lecture].words / average || 1;
        const weight = (idf * (tf * (K1 + 1))) / (tf + K1 * (1 - B + B * length));
        partial.set(lecture, (partial.get(lecture) || 0) + weight);
      }
    }
    for (const [lecture, score] of partial) {
      scores.set(lecture, (scores.get(lecture) || 0) + score / group.length);
    }
  }

  // A word in the title is worth more than the same word in a paragraph.
  const lowered = searchWords(query);
  for (const lecture of scores.keys()) {
    const title = index.lectures[lecture].title.toLowerCase();
    if (lowered.every((word) => title.includes(word))) scores.set(lecture, scores.get(lecture) * 1.8);
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([lecture, score]) => ({ kind: "passage", semester: index.semester, lecture: index.lectures[lecture], score }));
}

function rankMcqs(index, query, limit) {
  const { mcqs } = index;
  if (!mcqs || !mcqs.terms.length) return [];
  const groups = searchWords(query).map((word) => termIndexes(mcqs.terms, word));
  const scores = new Map();
  for (const group of groups) {
    if (!group.length) continue;
    for (const at of group) {
      const list = mcqs.postings[at];
      const df = list.length / 2;
      const idf = Math.log(1 + (mcqs.ids.length - df + 0.5) / (df + 0.5));
      for (let i = 0; i < list.length; i += 2) {
        const question = list[i];
        const tf = list[i + 1];
        scores.set(question, (scores.get(question) || 0) + (idf * tf) / (tf + K1) / group.length);
      }
    }
  }
  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([question, score]) => ({
      kind: "mcq",
      semester: index.semester,
      question: mcqs.ids[question],
      text: mcqs.texts[question],
      topic: mcqs.topics?.[question] ?? "",
      lecture: mcqs.lectures[question] >= 0 ? index.lectures[mcqs.lectures[question]] : null,
      score,
    }));
}

// Fetching a lecture gives the passage text; the index only says where the
// words are, never what the sentence says.
async function lectureBlocks(semester, id) {
  const response = await fetch(`content/${semester}/lectures/${encodeURIComponent(id)}.js`);
  if (!response.ok) throw new Error("Lecture could not be loaded.");
  const source = await response.text();
  const start = source.indexOf("{");
  return JSON.parse(source.slice(start, source.lastIndexOf("}") + 1)).blocks;
}

function blockText(block) {
  const parts = [];
  for (const key of ["text", "summary", "title", "caption"]) {
    if (typeof block[key] === "string") parts.push(block[key]);
  }
  if (Array.isArray(block.items)) parts.push(...block.items.filter((item) => typeof item === "string"));
  if (Array.isArray(block.nested)) {
    for (const group of block.nested) if (Array.isArray(group)) parts.push(...group.filter((item) => typeof item === "string"));
  }
  return parts.join(" ");
}

// Coverage first, then how close the words sit, then density: a short block
// holding every query word beats a long paragraph that repeats one of them.
function scoreBlock(text, query) {
  const tokens = text.toLowerCase().match(/[a-z0-9\u0600-\u06ff\u0370-\u03ff]{2,}/g) || [];
  const positions = new Map();
  tokens.forEach((token, at) => {
    for (const word of query) {
      if (token === word || token.startsWith(word)) {
        if (!positions.has(word)) positions.set(word, []);
        positions.get(word).push(at);
      }
    }
  });
  if (!positions.size) return null;
  const hits = [...positions.values()];
  const coverage = positions.size / query.length;
  let tightness = 0;
  if (positions.size > 1) {
    const flat = [];
    for (const list of hits) for (const at of list) flat.push(at);
    tightness = 1 / (Math.max(...flat) - Math.min(...flat) + 1);
  }
  return { coverage, tightness, density: tokens.length ? [...positions.values()].reduce((n, l) => n + l.length, 0) / Math.sqrt(tokens.length) : 0 };
}

function bestBlock(blocks, query) {
  let best = null;
  blocks.forEach((block, index) => {
    if (block.type === "details") return;
    const text = blockText(block).trim();
    if (!text) return;
    const score = scoreBlock(text, query);
    if (!score) return;
    if (!best || score.coverage > best.score.coverage ||
        (score.coverage === best.score.coverage && score.tightness > best.score.tightness) ||
        (score.coverage === best.score.coverage && score.tightness === best.score.tightness && score.density > best.score.density)) {
      best = { index, block, text, score };
    }
  });
  return best;
}

// The same repair the index build applies, so a passage from a lecture whose
// font replaced letters reads as words instead of boxes.
function repairText(text, lecture) {
  if (!lecture?.glyphs?.length) return text;
  const map = new Map(lecture.glyphs);
  let out = "";
  for (const ch of text) out += map.get(ch.codePointAt(0)) ?? ch;
  return out;
}

function snippetNodes(text, query, radius = 90) {
  const lower = text.toLowerCase();
  const at = Math.max(0, lower.search(new RegExp(query.map(escapeRegExp).join("|"), "i")));
  const from = Math.max(0, at - radius);
  const to = Math.min(text.length, at + radius * 2);
  const cut = (from > 0 ? "…" : "") + text.slice(from, to).replace(/\s+/g, " ").trim() + (to < text.length ? "…" : "");
  const pattern = new RegExp("(" + query.map(escapeRegExp).join("|") + ")", "gi");
  const nodes = [];
  cut.split(pattern).forEach((part, index) => {
    if (!part) return;
    if (index % 2) {
      const mark = document.createElement("mark");
      mark.textContent = part;
      nodes.push(mark);
    } else {
      nodes.push(document.createTextNode(part));
    }
  });
  return nodes;
}

function resultLink(result) {
  if (result.kind === "mcq") {
    const lecture = result.lecture ? result.lecture.id : "";
    return `lecture.html?id=${encodeURIComponent(lecture)}&mcq=${encodeURIComponent(result.question)}`;
  }
  const words = encodeURIComponent(searchWords(SEARCH.query).join(" "));
  return `lecture.html?id=${encodeURIComponent(result.lecture.id)}&block=${result.index}&q=${words}`;
}

function resultLabel(result) {
  if (result.kind === "mcq") return "MCQ";
  const heading = result.block?.type === "heading";
  return heading ? "Topic" : "Passage";
}

function resultWhere(result) {
  const lecture = result.lecture ?? {};
  const prefix = result.semester && result.semester !== searchSemester() ? `${result.semester} · ` : "";
  if (result.kind === "mcq") return prefix + (result.topic || lecture.subject || "MCQ");
  const parts = [lecture.subject, lecture.branch].filter(Boolean);
  return prefix + (parts.length ? parts.join(" · ") : lecture.title || "");
}

function buildPanel() {
  const input = document.getElementById("header-search-input");
  const panel = document.getElementById("search-results");
  if (!input || !panel) return null;
  if (panel.dataset.ready) return { input, panel };
  panel.dataset.ready = "1";
  panel.hidden = true;
  return { input, panel };
}

function closeSearch() {
  const panel = document.getElementById("search-results");
  const input = document.getElementById("header-search-input");
  if (panel) {
    panel.hidden = true;
    panel.replaceChildren();
  }
  if (input) input.setAttribute("aria-expanded", "false");
  SEARCH.active = -1;
}

function renderSearch() {
  const panel = document.getElementById("search-results");
  if (!panel) return;
  panel.replaceChildren();
  panel.hidden = false;

  if (!SEARCH.results.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = SEARCH.scope === "semester"
      ? `Nothing in ${searchSemester()} for "${SEARCH.query}".`
      : `Nothing in any semester for "${SEARCH.query}".`;
    panel.append(empty);
    if (SEARCH.scope === "semester") {
      const all = document.createElement("button");
      all.type = "button";
      all.className = "search-scope";
      all.textContent = "Search all 10 semesters";
      all.addEventListener("click", () => {
        SEARCH.scope = "all";
        void runSearch(SEARCH.query);
      });
      panel.append(all);
    }
    panel.hidden = false;
    document.getElementById("header-search-input")?.setAttribute("aria-expanded", "true");
    return;
  }

  const list = document.createElement("ul");
  list.className = "search-list";
  SEARCH.results.forEach((result, index) => {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.className = "search-result";
    link.href = resultLink(result);
    if (index === SEARCH.active) link.classList.add("is-active");

    const top = document.createElement("span");
    top.className = "search-result-top";
    const kind = document.createElement("span");
    kind.className = "search-kind";
    kind.textContent = resultLabel(result);
    const where = document.createElement("span");
    where.className = "search-where";
    where.textContent = resultWhere(result);
    top.append(kind, where);

    const title = document.createElement("span");
    title.className = "search-title";
    title.textContent = result.kind === "mcq" ? result.lecture?.title ?? "MCQ" : result.lecture.title;
    if (result.kind === "mcq" && !result.lecture) title.textContent = result.topic || "MCQ";

    const passage = document.createElement("span");
    passage.className = "search-passage";
    if (result.text) {
      passage.append(...snippetNodes(result.text, searchWords(SEARCH.query)));
    } else {
      passage.textContent = "Open to read the passage.";
    }

    link.append(top, title, passage);
    item.append(link);
    list.append(item);
  });
  panel.append(list);

  if (SEARCH.scope === "semester") {
    const all = document.createElement("button");
    all.type = "button";
    all.className = "search-scope";
    all.textContent = "Search all 10 semesters";
    all.addEventListener("click", () => {
      SEARCH.scope = "all";
      void runSearch(SEARCH.query);
    });
    panel.append(all);
  }
  document.getElementById("header-search-input")?.setAttribute("aria-expanded", "true");
}

function applyPassages(results) {
  // Fetch the lectures that scored highest, in parallel, and pull one passage
  // out of each. A lecture that fails to load keeps its title and no passage.
  const seen = new Set();
  const targets = [];
  for (const result of results) {
    if (result.kind !== "passage" || seen.has(result.lecture.id)) continue;
    if (result.lecture.blocks > 1500) continue; // a whole book is too big to fetch for a snippet
    seen.add(result.lecture.id);
    targets.push(result);
    if (targets.length === 5) break;
  }
  return Promise.all(targets.map(async (result) => {
    try {
      const blocks = await lectureBlocks(result.semester, result.lecture.id);
      const best = bestBlock(blocks, searchWords(SEARCH.query));
      if (best) {
        result.index = best.index;
        result.block = best.block;
        result.text = repairText(best.text, result.lecture);
      }
    } catch {
      // Leave the result without a passage; the link still opens the lecture.
    }
  }));
}

async function runSearch(query) {
  const panel = document.getElementById("search-results");
  const words = searchWords(query);
  SEARCH.query = query;
  if (!panel || !words.length) {
    closeSearch();
    return;
  }
  const run = ++SEARCH.run;
  panel.hidden = false;
  panel.replaceChildren(Object.assign(document.createElement("p"), { className: "search-empty", textContent: "Searching…" }));
  document.getElementById("header-search-input")?.setAttribute("aria-expanded", "true");

  const semesters = SEARCH.scope === "all" ? searchSemesters() : [searchSemester()];
  const indexes = [];
  for (const semester of semesters) {
    try {
      indexes.push(await loadSearchIndex(semester));
    } catch {
      // A semester without an index is simply not searched.
    }
  }
  if (run !== SEARCH.run) return;

  const lectures = indexes.flatMap((index) => rankLectures(index, query, 8)).sort((a, b) => b.score - a.score);
  const mcqs = indexes.flatMap((index) => rankMcqs(index, query, 4)).sort((a, b) => b.score - a.score);
  const results = [...lectures.slice(0, 8), ...mcqs.slice(0, 2)].sort((a, b) => b.score - a.score);
  SEARCH.results = results;
  SEARCH.active = -1;
  renderSearch();
  if (run !== SEARCH.run) return;
  await applyPassages(results);
  if (run !== SEARCH.run) return;
  // Every result has to land on a passage: a lecture whose text could not be
  // read is dropped rather than opening at the top of the page.
  SEARCH.results = results.filter((result) => result.kind === "mcq" || result.block);
  renderSearch();
}

function openActiveResult() {
  const link = document.querySelector(".search-result.is-active") ?? document.querySelector(".search-result");
  if (link) location.href = link.href;
}

function moveActive(step) {
  const links = [...document.querySelectorAll(".search-result")];
  if (!links.length) return;
  SEARCH.active = (SEARCH.active + step + links.length) % links.length;
  links.forEach((link, index) => link.classList.toggle("is-active", index === SEARCH.active));
  links[SEARCH.active].scrollIntoView({ block: "nearest" });
}

function initializeSearch() {
  const parts = buildPanel();
  if (!parts) return;
  const { input, panel } = parts;
  let timer = 0;

  input.addEventListener("focus", () => {
    // Warm the index on focus, not on page load: the library page stays as
    // fast as it was for anyone who never searches.
    void loadSearchIndex(searchSemester()).catch(() => {});
  });

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const value = input.value.trim();
    if (value.length < 2) {
      closeSearch();
      return;
    }
    timer = setTimeout(() => void runSearch(value), 180);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === "Enter") {
      if (SEARCH.results.length) {
        event.preventDefault();
        openActiveResult();
      }
    } else if (event.key === "Escape") {
      closeSearch();
      input.blur();
    }
  });

  document.addEventListener("click", (event) => {
    if (!panel.hidden && !panel.contains(event.target) && event.target !== input) closeSearch();
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeSearch);
} else {
  initializeSearch();
}
