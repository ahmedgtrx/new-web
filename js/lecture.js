if (new URLSearchParams(location.search).has("embed")) {
  document.body.classList.add("embedded");
  document.addEventListener("keydown", event => {
    // "*" because a file:// page has the origin "null", which is not a valid target origin.
    // The parent checks that the message comes from this frame's window.
    if (event.key === "Escape") window.parent.postMessage({ lecturePanel: "close" }, "*");
  });
}

const lectureTitle = document.getElementById("lecture-title");
const lectureStatus = document.getElementById("lecture-status");
const lectureContent = document.getElementById("lecture-content");
const lectureBack = document.getElementById("lecture-back");

function setupLectureViews(semester, lectureId) {
  const viewSwitch = document.getElementById("lecture-switch");
  const readingButton = document.getElementById("reading-button");
  const mcqButton = document.getElementById("mcq-button");
  const readingPanel = document.getElementById("reading-panel");
  const mcqPanel = document.getElementById("mcq-panel");

  let questionsRequested = false;

  async function displayQuestions() {
    questionsRequested = true;
    const status = createTextElement("p", "Loading MCQs…");
    status.setAttribute("role", "status");
    mcqPanel.append(status);

    try {
      const bank = await loadPracticeQuestions(semester);
      const questions = bank.filter(question => question.lectureIds.includes(lectureId));
      if (questions.length === 0) {
        status.textContent = "No MCQs for this lecture yet.";
        return;
      }
      const items = questions.map((question, index) => renderQuestion(question, index));
      mcqPanel.replaceChildren(...items);
    } catch {
      questionsRequested = false;
      status.textContent = "MCQs could not be loaded.";
    }
  }

  function showView(showMcqs) {
    const mcqsAreVisible = !mcqPanel.hidden;
    if (showMcqs === mcqsAreVisible) return;

    const wasPinned = viewSwitch.getBoundingClientRect().top <= 0;
    readingPanel.hidden = showMcqs;
    mcqPanel.hidden = !showMcqs;
    readingButton.classList.toggle("active", !showMcqs);
    mcqButton.classList.toggle("active", showMcqs);
    readingButton.setAttribute("aria-pressed", String(!showMcqs));
    mcqButton.setAttribute("aria-pressed", String(showMcqs));

    if (wasPinned) lectureTitle.scrollIntoView({ block: "start" });
  }

  readingButton.addEventListener("click", () => showView(false));
  mcqButton.addEventListener("click", () => {
    showView(true);
    if (!questionsRequested) displayQuestions();
  });
  viewSwitch.hidden = false;
}

// Extracted text sometimes carries symbol-font character codes. A source PDF or
// PowerPoint drew its bullets with a symbol font, so a bullet arrives as a
// private-use character (U+F0B7 and friends) and prints as an empty box; a few
// of those codes stand for a letter or a sign inside a word instead.
const SYMBOL_SIGNS = {
  "\uF0B0": "°",
  "\uF0B1": "±",
  "\uF0B3": "≥",
  "\uF0A3": "≤",
  "\uF0B4": "×",
  "\uF0B5": "∝",
  "\uF0B6": "∂",
  "\uF0B8": "÷",
  "\uF0B9": "≠",
  "\uF0BB": "≈",
  "\uF0D7": "·",
  "\uF0AC": "←",
  "\uF0AD": "↑",
  "\uF0AE": "→",
  "\uF0AF": "↓",
  "\uF0C5": "⊕",
  "\uF0C7": "∩",
  "\uF0C8": "∪",
  "\uF0CE": "∈",
  "\uF0D6": "√",
  "\uF0DE": "⇒",
};

// Only used where the character sits inside a word ("TNF\uF061 blockers"): a
// symbol code in that position is a Greek letter, never a bullet.
const SYMBOL_LETTERS = {
  "\uF061": "α",
  "\uF062": "β",
  "\uF063": "χ",
  "\uF064": "δ",
  "\uF065": "ε",
  "\uF066": "φ",
  "\uF067": "γ",
  "\uF06A": "ϕ",
  "\uF06B": "κ",
  "\uF06D": "μ",
  "\uF072": "ρ",
  "\uF073": "σ",
  "\uF074": "τ",
  "\uF077": "ω",
  "\uF078": "ξ",
  "\uF079": "ψ",
  "\uF07A": "ζ",
};

const SYMBOL_GLYPH = /[\uF000-\uF0FF]/;
const WORD_CHARACTER = /[0-9A-Za-z\u0370-\u03FF]/;

// A bullet that arrives as a symbol code becomes a real bullet; a code that
// stands for a sign or a letter becomes that character. Anything else is left
// alone rather than guessed at: a wrong Greek letter is worse than a box.
function cleanExtractedText(value, isListItem = false) {
  const text = String(value ?? "");
  if (!SYMBOL_GLYPH.test(text)) return text;

  let cleaned = "";
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const code = character.charCodeAt(0);
    if (code < 0xf000 || code > 0xf0ff) {
      cleaned += character;
      continue;
    }
    const previous = text[index - 1] ?? " ";
    const next = text[index + 1] ?? " ";
    const insideWord = WORD_CHARACTER.test(previous) || WORD_CHARACTER.test(next);
    if (SYMBOL_SIGNS[character]) {
      cleaned += SYMBOL_SIGNS[character];
    } else if (insideWord) {
      cleaned += SYMBOL_LETTERS[character] ?? character;
    } else if (!cleaned.endsWith("• ")) {
      cleaned += "• ";
    }
  }
  const trimmed = cleaned.replace(/[ \t]{2,}/g, " ");
  return isListItem ? trimmed.replace(/^\s*•\s*/, "") : trimmed;
}

// Every string the reader draws goes through the glyph repair above.
function lectureText(tag, value) {
  return createTextElement(tag, cleanExtractedText(value, tag === "li"));
}

// Extraction provenance: the page and slide references, the placeholders for
// slides whose text never came through, and the extractor's notes about itself.
// None of it is medicine, so none of it belongs in the reading. A future
// extraction can emit a block of type "source" and be handled without matching
// any wording; the rules below cover the lectures already stored, which arrived
// in seven different vocabularies from seven generations of the pipeline.
//
// Returns null for ordinary content, "" for a line that is provenance only, or
// the replacement text when a marker is attached to a real title.
function textWithoutSourceMarker(value) {
  let match = value.match(/^Slide\s*\d+\s*[·]\s*Original PowerPoint\s*$/i);
  if (match) return "";
  match = value.match(/^Slide\s*\d+\s*[—–-]\s*(?:Visual-only slide.*|text unavailable|No extractable slide text.*)$/i);
  if (match) return "";
  match = value.match(/^Slide\s*\d+\s*[—–-]\s*(.+)$/);
  if (match) return match[1].trim();
  match = value.match(/^Slide\s*\d+\s*$/i);
  if (match) return "";
  match = value.match(/^Slide\/page\s*\d+\s*:?\s*(.*)$/i);
  if (match) return match[1].trim();
  match = value.match(/^Original PDF\s*·\s*page\s*\d+\s*(.*)$/i);
  if (match) return match[1].trim();
  match = value.match(/^Open original source\s*[—–-]\s*(?:page|slide)\s*\d+\s*$/i);
  if (match) return "";
  match = value.match(/^Page\s*\d+\s*[—–-]\s*\(printed book page\s*\d+\)\s*[—–-]\s*(.+)$/i);
  if (match) return match[1].trim();
  match = value.match(/^Page\s*\d+\s*[—–-]\s*(.+)$/i);
  if (match) return /^(?:Page\s*\d+|text unavailable|Page\s*\d+\s*[—–-]\s*Page\s*\d+)$/i.test(match[1].trim()) ? "" : match[1].trim();
  match = value.match(/^Page\s*\d+\s*$/i);
  if (match) return "";
  if (/^Contains\s+\d+\s+visual element/i.test(value)) return "";
  if (/^Contains .*image content/i.test(value)) return "";
  if (/^Pages used\s*:/i.test(value)) return "";
  if (/^No extractable slide text/i.test(value)) return "";
  if (/^Diagram\/photo\/table information/i.test(value)) return "";
  if (/^[\u25B3\u25B2\u26A0]?\s*Visual content:\s*This page/i.test(value)) return "";
  if (/^Source (?:class|ID|caution|folder)\s*:/i.test(value)) return "";
  if (/^Slide branding fragment\s*:/i.test(value)) return "";
  if (/^Slides with speaker notes extracted\s*:/i.test(value)) return "";
  return null;
}

// What one block contributes to the reading: text to put in the source note,
// text to print in its place, or nothing at all.
function resolveSourceBlock(block) {
  if (block.type === "source") {
    const text = block.text ?? (block.items ?? []).join("\n");
    return text ? { note: text } : { drop: true };
  }
  if (block.type === "details") {
    return block.text ? { note: block.text } : { drop: true };
  }
  if (block.type !== "paragraph" && block.type !== "heading" && block.type !== "citation") return null;
  const value = cleanExtractedText(block.text ?? "").trim();
  if (!value) return null;
  const replaced = textWithoutSourceMarker(value);
  if (replaced === null) {
    // A citation block is a page or slide reference by type, whatever it says.
    return block.type === "citation" ? { note: value } : null;
  }
  if (replaced === "") return { note: value };
  return replaced === value ? null : { text: replaced };
}

function renderTable(block) {
  const wrapper = document.createElement("div");
  const table = document.createElement("table");
  const header = table.createTHead().insertRow();
  const body = table.createTBody();

  wrapper.className = "lecture-table";
  for (const column of block.columns) {
    const cell = lectureText("th", column);
    cell.scope = "col";
    header.append(cell);
  }
  for (const values of block.rows) {
    const row = body.insertRow();
    for (const value of values) {
      row.insertCell().textContent = cleanExtractedText(value);
    }
  }
  wrapper.append(table);
  return wrapper;
}

function renderBlock(block) {
  switch (block.type) {
    case "heading": {
      const level = Math.min(6, Math.max(2, block.level || 2));
      return lectureText(`h${level}`, block.text);
    }
    case "paragraph":
      return lectureText("p", block.text);
    case "citation": {
      const citation = lectureText("p", block.text);
      citation.className = "lecture-citation";
      return citation;
    }
    case "list": {
      const list = document.createElement(block.ordered ? "ol" : "ul");
      if (block.layout === "columns") list.className = "lecture-list-columns";
      for (const [index, text] of block.items.entries()) {
        const item = lectureText("li", text);
        const nested = block.nested?.[index];
        if (nested?.length) {
          const sublist = document.createElement("ul");
          for (const subText of nested) sublist.append(lectureText("li", subText));
          item.append(sublist);
        }
        const number = block.itemNumbers?.[index];
        if (block.ordered && Number.isInteger(number)) {
          item.value = number;
        }
        list.append(item);
      }
      return list;
    }
    case "table":
      return renderTable(block);
    case "callout": {
      const box = document.createElement("aside");
      box.className = `lecture-callout lecture-callout-${block.variant || "key"}`;
      if (block.title) box.append(lectureText("h2", block.title));
      if (block.text) box.append(lectureText("p", block.text));
      if (block.items) {
        const list = document.createElement("ul");
        for (const text of block.items) list.append(lectureText("li", text));
        box.append(list);
      }
      return box;
    }
    // The old per-lecture extraction dump. It is no longer printed where it sat
    // in the reading; showLecture moves it into the source note at the end.
    case "details":
      return null;
    // Provenance an extraction wants to keep but never show as body text:
    // warnings, page and slide references, notes about the source. Anything a
    // future extraction marks this way lands in the source note.
    case "source":
      return null;
    case "figure": {
      const figure = document.createElement("figure");
      const image = document.createElement("img");
      image.src = block.assetPath;
      image.alt = block.alt ?? block.caption ?? "";
      image.loading = "lazy";
      image.width = block.width;
      image.height = block.height;
      if (block.detailAssetPath) {
        const link = document.createElement("a");
        link.href = block.detailAssetPath;
        link.target = "_blank";
        link.rel = "noopener";
        link.append(image);
        figure.append(link);
      } else {
        figure.append(image);
      }
      if (block.caption) figure.append(lectureText("figcaption", block.caption));
      if (block.credit) {
        const credit = document.createElement("small");
        credit.className = "lecture-credit";
        credit.append("Image: ");
        if (block.creditUrl) {
          const link = document.createElement("a");
          link.href = block.creditUrl;
          link.target = "_blank";
          link.rel = "noopener";
          link.textContent = block.credit;
          credit.append(link);
        } else {
          credit.append(block.credit);
        }
        figure.append(credit);
      }
      return figure;
    }
  }
}

// Everything an extraction records about itself: its warnings, the raw text of
// older lectures, and anything a future extraction marks as source material.
// It sits at the end of the lecture, collapsed, so the reading starts with the
// medicine. A lecture with no readable body opens it, because then it is the
// only thing that explains what happened to the source.
function createSourceNote(warnings, sourceTexts) {
  const note = document.createElement("details");
  note.className = "lecture-source-note";
  const lineCount = sourceTexts.reduce((count, text) => count + text.split("\n").filter(Boolean).length, 0);
  const total = lineCount + warnings.length;
  note.append(createTextElement("summary", total ? `Source note (${total})` : "Source note"));
  for (const warning of warnings) {
    const paragraph = createTextElement("p", warning);
    paragraph.className = "lecture-source-warning";
    note.append(paragraph);
  }
  for (const text of sourceTexts) {
    const paragraph = createTextElement("p", text);
    paragraph.className = "lecture-source-text";
    note.append(paragraph);
  }
  return note;
}

// Search results arrive as ?block=N&q=word+word. The block is highlighted by
// the code below; these helpers mark the words inside it, so the reader sees
// the sentence, not just a box.
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function markWords(root, query) {
  if (!query.length) return;
  const pattern = new RegExp("(" + query.map(escapeRegExp).join("|") + ")", "gi");
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parts = node.nodeValue.split(pattern);
    if (parts.length === 1) continue;
    const fragment = document.createDocumentFragment();
    parts.forEach((part, index) => {
      if (!part) return;
      if (index % 2) {
        const mark = document.createElement("mark");
        mark.textContent = part;
        fragment.append(mark);
      } else {
        fragment.append(document.createTextNode(part));
      }
    });
    node.replaceWith(fragment);
  }
}

// An MCQ result opens the question itself: switch to the question view and
// scroll to the question the index matched.
async function revealQuestion(questionId) {
  const button = document.getElementById("mcq-button");
  if (!button || !questionId) return;
  button.click();
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const target = document.querySelector(`[data-question-id="${questionId}"]`);
    if (target) {
      target.classList.add("lecture-block-highlight");
      target.scrollIntoView({ block: "center" });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
}

async function showLecture(lecture, semester) {
  lectureTitle.textContent = lecture.title;
  document.title = `${lecture.title} | RxFlow`;
  lectureBack.href = `library.html?from=${encodeURIComponent(lecture.id)}`;

  try {
    await loadScript(`content/${semester}/lectures/${encodeURIComponent(lecture.id)}.js`);
    const data = window.lectureData;
    if (data?.id !== lecture.id) throw new Error("Invalid lecture content.");

    const content = document.createDocumentFragment();
    const warnings = data.contentWarnings ?? [];
    const sourceTexts = [];
    const sourceBlockIndexes = [];
    const renderedBlocks = [];
    let bodyBlocks = 0;
    for (const [index, block] of data.blocks.entries()) {
      const resolved = resolveSourceBlock(block);
      if (resolved?.note) {
        sourceTexts.push(resolved.note);
        sourceBlockIndexes.push(index);
        renderedBlocks.push(null);
        continue;
      }
      if (resolved?.drop) {
        renderedBlocks.push(null);
        continue;
      }
      const effective = resolved?.text === undefined ? block : { ...block, text: resolved.text };
      const element = renderBlock(effective);
      renderedBlocks.push(element ?? null);
      if (element) {
        bodyBlocks += 1;
        content.append(element);
      }
    }

    let sourceNote = null;
    if (warnings.length || sourceTexts.length) {
      sourceNote = createSourceNote(warnings, sourceTexts);
      // A lecture that is almost all provenance opens the note: on those pages
      // the slide record is the only thing that explains what is missing.
      if (bodyBlocks < 3) sourceNote.open = true;
      content.append(sourceNote);
      for (const index of sourceBlockIndexes) renderedBlocks[index] = sourceNote;
    }

    lectureContent.append(content);
    const params = new URLSearchParams(location.search);
    const targetBlock = Number(params.get("block"));
    const target = renderedBlocks[targetBlock];
    if (target && params.has("block")) {
      if (target === sourceNote) target.open = true;
      target.classList.add("lecture-block-highlight");
      target.scrollIntoView({ block: "center" });
      // The words from the search that led here.
      markWords(target, (params.get("q") || "").split(/\s+/).filter(Boolean));
    }
    lectureStatus.textContent = lecture.reviewStatus === "needs-review" ? "Content needs review." : "";
    lectureStatus.hidden = !lectureStatus.textContent;
  } catch {
    lectureStatus.textContent = "Lecture content could not be loaded.";
  }
}

function findLecture(catalog, lectureId) {
  const canonicalId = catalog.aliases?.[lectureId];
  const lecture = catalog.lectures.find(entry => entry.id === (canonicalId ?? lectureId));
  return lecture ? { lecture, canonicalId } : null;
}

// A link can carry an id whose prefix disagrees with the catalog that holds it,
// or an id from a semester the page is not pointed at. Every catalog is small,
// so look in the others before calling the link dead.
async function findLectureElsewhere(lectureId, tried = []) {
  for (const semester of websiteSemesters) {
    if (tried.includes(semester)) continue;
    try {
      const found = findLecture(await loadCatalog(semester), lectureId);
      if (found) return { ...found, semester };
    } catch {
      // That semester has no catalog to read.
    }
  }
  return null;
}

function showMissingLecture(lectureId) {
  lectureStatus.textContent = "This lecture link is out of date.";
  const link = createTextElement("a", "Open the library");
  link.href = "library.html";
  lectureStatus.append(" ", link, " and pick the lecture again.");
  if (lectureId) {
    // Shown, not just logged: a dead link is rare now, and the id in it is what
    // says which link was wrong.
    const reference = createTextElement("small", lectureId);
    reference.className = "lecture-missing-id";
    lectureStatus.append(" ", reference);
    console.warn(`Lecture ${lectureId} is not in any semester catalog.`);
  }
}

async function openLecture() {
  const params = new URLSearchParams(location.search);
  const lectureId = params.get("id");
  const prefix = lectureId?.split("-")[0];
  if (!lectureId) {
    // A link with no id at all cannot be resolved. Send the reader back to the
    // library instead of calling a lecture out of date.
    location.replace(`library.html?semester=${encodeURIComponent(getSelectedSemester())}`);
    return;
  }

  // The catalog that drew the link comes first, then the id's own prefix, then
  // every other catalog: a lecture opens wherever it actually lives.
  const linkSemester = params.get("semester");
  const candidates = [linkSemester, prefix]
    .filter((value, index, all) => isSupportedSemester(value) && all.indexOf(value) === index);

  let semester = null;
  let found = null;
  for (const candidate of candidates) {
    found = findLecture(await loadCatalog(candidate), lectureId);
    if (!found) {
      // A cached catalog can hand out an id this page cannot see; one read that
      // skips the cache settles whether the link is really dead.
      found = findLecture(await loadCatalog(candidate, { fresh: true }), lectureId);
    }
    if (found) {
      semester = candidate;
      break;
    }
  }
  if (!found) {
    const elsewhere = await findLectureElsewhere(lectureId, candidates);
    if (!elsewhere) {
      showMissingLecture(lectureId);
      return;
    }
    semester = elsewhere.semester;
    found = elsewhere;
  }
  setNavigationSemester(semester);
  const semesterPicker = document.querySelector(".header-semester select");
  if (semesterPicker) semesterPicker.value = semester;

  const { lecture, canonicalId } = found;
  if (canonicalId && canonicalId !== lectureId) {
    // Merged duplicate: the old ID keeps working and opens the kept lecture.
    const params = new URLSearchParams(location.search);
    params.set("id", canonicalId);
    location.replace(`lecture.html?${params.toString()}`);
    return;
  }
  const completion = document.getElementById("lecture-completion");
  if (!document.body.classList.contains("embedded")) {
    const completed = readLectureCompletion();
    const text = createTextElement("span", completed.has(lecture.id) ? "Completed" : "Mark as complete");
    const checkbox = createLectureCompletion(lecture.id, lecture.title, completed, checked => {
      text.textContent = checked ? "Completed" : "Mark as complete";
    });
    completion.append(checkbox, text);
    syncLectureCompletionFromAccount().then((fresh) => {
      if (!fresh) return;
      const done = fresh.has(lecture.id);
      checkbox.checked = done;
      text.textContent = done ? "Completed" : "Mark as complete";
    });
    completion.hidden = false;
  }
  showLecture(lecture, semester);
  setupLectureViews(semester, lecture.id);
  const mcqTarget = params.get("mcq");
  if (mcqTarget) void revealQuestion(mcqTarget);
}

openLecture().catch(() => {
  lectureStatus.textContent = "Lecture catalog could not be loaded.";
});
