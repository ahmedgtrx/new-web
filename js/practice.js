function createTextElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function createQuestionBadge(question) {
  const importance = question.importance ?? 0;
  const { examBadge } = question;
  if (!examBadge && !question.pastExam && importance === 0) return null;

  const text = examBadge?.text ?? (question.pastExam ? "past exam👑" : `imp${"⭐".repeat(importance)}`);
  const badge = createTextElement("span", text);
  badge.className = "mcq-badge";
  badge.setAttribute("role", "img");
  badge.setAttribute("aria-label", examBadge?.label ?? (question.pastExam ? "Past exam" : `Importance ${importance} out of 3`));
  return badge;
}

let lecturePanel = null;
let lecturePanelFrame = null;
let lecturePanelCitation = null;
let lecturePanelOpenedFromHistory = false;

function closeLecturePanel() {
  if (lecturePanel?.open) lecturePanel.close();
}

function createLecturePanel() {
  const panel = document.createElement("dialog");
  const close = createTextElement("button", "X");
  const frame = document.createElement("iframe");
  panel.id = "lecture-panel";
  panel.className = "lecture-panel";
  close.type = "button";
  close.className = "lecture-panel-close";
  close.setAttribute("aria-label", "Close lecture");
  frame.title = "Lecture";
  panel.append(close, frame);

  // X button and Escape both just close the dialog; the "close" event below tidies up.
  close.addEventListener("click", closeLecturePanel);
  panel.addEventListener("close", () => {
    frame.contentWindow.location.replace("about:blank");
    document.body.style.overflow = "";
    // Remove the history entry we added on open, so Back does not land on a dead step.
    if (lecturePanelOpenedFromHistory) {
      lecturePanelOpenedFromHistory = false;
      history.back();
    }
  });
  // Escape pressed while the lecture inside the frame has focus: the frame sends us a message.
  // The frame is identified by its window, not by origin: on file:// every origin is "null",
  // so an origin check either passes for anything or fails for the real frame.
  window.addEventListener("message", event => {
    if (event.source !== frame.contentWindow) return;
    if (event.data?.lecturePanel === "close") close.click();
  });
  document.body.append(panel);
  lecturePanel = panel;
  lecturePanelFrame = frame;
}

function openLecturePanel(citation, { fromHistory = false } = {}) {
  if (!lecturePanel) createLecturePanel();
  lecturePanelCitation = citation;
  // A name the screen reader can announce when the dialog opens.
  lecturePanel.setAttribute("aria-label", `Lecture passage from ${citation.lectureTitle}`);
  // replace() loads the page without adding a browser-history step, so Back stays simple.
  lecturePanelFrame.contentWindow.location.replace(`lecture.html?id=${encodeURIComponent(citation.lectureId)}&block=${citation.blockIndex}&embed=1`);
  document.body.style.overflow = "hidden";
  if (!lecturePanel.open) lecturePanel.showModal();
  if (fromHistory) {
    lecturePanelOpenedFromHistory = true;
    return;
  }
  if (!lecturePanelOpenedFromHistory) {
    // Keep the passage itself in the entry: memory alone loses it on reload.
    history.pushState({
      lecturePanel: true,
      citation: {
        lectureId: citation.lectureId,
        blockIndex: citation.blockIndex,
        lectureTitle: citation.lectureTitle
      }
    }, "");
    lecturePanelOpenedFromHistory = true;
  }
}

function restoreLecturePanel(state) {
  if (state?.lecturePanel) {
    const citation = state.citation ?? lecturePanelCitation;
    if (citation) openLecturePanel(citation, { fromHistory: true });
    return;
  }
  lecturePanelOpenedFromHistory = false;
  closeLecturePanel();
}

window.addEventListener("popstate", event => restoreLecturePanel(event.state));
restoreLecturePanel(history.state);

function createCitations(question) {
  if (!Array.isArray(question.citations) || question.citations.length === 0) return null;
  const box = document.createElement("div");
  box.className = "mcq-citations";
  box.hidden = true;
  for (const citation of question.citations) {
    const item = document.createElement("blockquote");
    item.className = "mcq-citation";
    const label = createTextElement("strong", "Related passage from the lecture");
    label.className = "mcq-citation-label";
    const open = createTextElement("button", `Open in lecture: ${citation.lectureTitle}`);
    open.type = "button";
    open.className = "mcq-citation-open";
    open.addEventListener("click", () => openLecturePanel(citation));
    item.append(label, createTextElement("p", citation.excerpt), open);
    box.append(item);
  }
  return box;
}

// One card per question. The prompt used to be a <legend>, which the browser lays
// out in the fieldset's border area: the card's own background started below it,
// so the first line of the question sat on the page background, looked detached
// from the options, and could be clipped by the sticky bar above it. A section
// with its own heading keeps the stem, the options and the feedback inside one
// card, and the radio group keeps its name through aria-labelledby.
let renderedQuestionCount = 0;

// A search result can point at one question (?mcq=<key>). The bank carries no
// ids of its own, so the key is a hash of the question text, computed the same
// way by scripts/build-search-index.mjs. Hashing the text rather than counting
// position means a result still finds its question after the bank is reordered
// or a question is inserted above it.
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

function renderQuestion(question, index, session) {
  const card = document.createElement("section");
  const prompt = createTextElement("h3", `${index + 1}. ${question.question}`);
  const feedback = document.createElement("p");
  const citations = createCitations(question);
  const options = [];
  card.className = "mcq-question";
  // So a search result can land on this exact question.
  card.dataset.questionId = questionKey(question);
  prompt.className = "mcq-prompt";
  renderedQuestionCount += 1;
  prompt.id = `mcq-prompt-${renderedQuestionCount}`;
  card.setAttribute("role", "group");
  card.setAttribute("aria-labelledby", prompt.id);
  feedback.className = "mcq-feedback";
  feedback.setAttribute("role", "status");
  card.append(prompt);
  const badge = createQuestionBadge(question);
  if (badge) card.append(badge);

  function revealAnswer(value) {
    const correctOption = (question.options ?? []).find(option => option.id === question.correctOptionId);
    if (!question.correctOptionId) {
      feedback.textContent = question.explanation;
    } else if (value === undefined) {
      // Submitted paper, question left blank: say what the answer was instead
      // of calling a question he never answered incorrect.
      feedback.textContent = `Not answered. The answer is ${correctOption?.text ?? "the marked option"}. ${question.explanation ?? ""}`;
    } else {
      const result = value === question.correctOptionId ? "Correct." : "Incorrect.";
      feedback.textContent = `${result} ${question.explanation ?? ""}`;
    }
    if (citations) citations.hidden = false;
    if (!session) return;
    for (const input of options) {
      input.disabled = true;
      input.checked = input.value === value;
      input.parentElement.classList.toggle("answer-correct", input.value === question.correctOptionId);
      input.parentElement.classList.toggle("answer-incorrect",
        Boolean(question.correctOptionId) && input.checked && input.value !== question.correctOptionId);
    }
    if (check) check.hidden = true;
  }

  let check;
  for (const option of question.options) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `question-${index}`;
    input.value = option.id;
    input.addEventListener("change", () => {
      // A paper records the choice and says nothing: the whole set is revealed
      // together when it is submitted.
      if (session?.paper) {
        session.onAnswer(input.value);
        return;
      }
      if (session && !session.instant && !session.paper) {
        check.disabled = false;
        return;
      }
      revealAnswer(input.value);
      if (session) session.onAnswer(input.value);
    });
    label.append(input, createTextElement("span", option.text));
    options.push(input);
    card.append(label);
  }

  if (session && !session.instant && !session.paper) {
    check = createTextElement("button", "Check answer");
    check.className = "primary-button";
    check.type = "button";
    check.disabled = true;
    check.addEventListener("click", () => {
      const selected = options.find(input => input.checked);
      if (!selected) return;
      revealAnswer(selected.value);
      session.onAnswer(selected.value);
    });
    card.append(check);
  }
  card.append(feedback);
  if (citations) card.append(citations);
  if (session && session.answer !== undefined && !session.paper) revealAnswer(session.answer);
  // Paper mode keeps its answer quiet until the paper is submitted, so the card
  // offers the reveal for the caller to run at that moment.
  card.reveal = value => revealAnswer(value);
  return card;
}

function renderWrittenQuestion(question, index) {
  const card = document.createElement("article");
  card.className = "mcq-question written-question";
  const prompt = createTextElement("p", `${index + 1}. ${question.question}`);
  prompt.className = "written-prompt";
  card.append(prompt);
  if (question.examBadge) card.append(createQuestionBadge(question));

  const reveal = document.createElement("details");
  const summary = createTextElement("summary", "Show answer");
  const savedOption = question.options.find(option => option.id === question.correctOptionId);
  const answer = question.writtenAnswer ?? savedOption?.text ?? "Answer unavailable.";
  reveal.append(summary, createTextElement("p", answer));
  reveal.addEventListener("toggle", () => {
    summary.textContent = reveal.open ? "Hide answer" : "Show answer";
  });
  card.append(reveal);
  return card;
}

// The source files sometimes carry the marked option twice: "ESV", "ESV." and
// "ESV" again in one question, or the same sentence with and without its full
// stop. Two options that read the same cannot both be answers, so a student who
// picked the copy that is not the key was told they were wrong for choosing the
// right thing. One copy is kept, and it is the copy the key points at.
function optionKey(text) {
  return String(text ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,;:]+$/, "");
}

function withUniqueOptions(question) {
  if (!Array.isArray(question?.options) || question.options.length < 2) return question;
  const kept = [];
  const byKey = new Map();
  for (const option of question.options) {
    const key = optionKey(option?.text);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, option);
      kept.push(option);
      continue;
    }
    // The twin the key points at is the one worth keeping.
    if (option.id === question.correctOptionId && existing.id !== question.correctOptionId) {
      kept[kept.indexOf(existing)] = option;
      byKey.set(key, option);
    }
  }
  return kept.length === question.options.length ? question : { ...question, options: kept };
}

function withUniqueOptionLists(questions) {
  return questions.map(withUniqueOptions);
}

async function loadPracticeQuestions(semester) {
  await loadScript(`content/${semester}/mcqs.js`);
  if (Array.isArray(window.practiceQuestions)) return withUniqueOptionLists(window.practiceQuestions);

  const legacyBank = window.lectureMcqs;
  if (!legacyBank || typeof legacyBank !== "object" || Array.isArray(legacyBank)) {
    throw new Error("Invalid MCQ bank.");
  }
  return withUniqueOptionLists(Object.entries(legacyBank).flatMap(([lectureId, questions]) =>
    questions.map(question => ({ ...question, lectureIds: [lectureId] }))
  ));
}
