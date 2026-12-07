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

function renderQuestion(question, index, session) {
  const fieldset = document.createElement("fieldset");
  const legend = createTextElement("legend", `${index + 1}. ${question.question}`);
  const feedback = document.createElement("p");
  const citations = createCitations(question);
  const options = [];
  fieldset.className = "mcq-question";
  feedback.className = "mcq-feedback";
  feedback.setAttribute("role", "status");
  fieldset.append(legend);
  const badge = createQuestionBadge(question);
  if (badge) fieldset.append(badge);

  function revealAnswer(value) {
    if (!question.correctOptionId) {
      feedback.textContent = question.explanation;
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
      if (session) check.disabled = false;
      else revealAnswer(input.value);
    });
    label.append(input, createTextElement("span", option.text));
    options.push(input);
    fieldset.append(label);
  }

  if (session) {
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
    fieldset.append(check);
  }
  fieldset.append(feedback);
  if (citations) fieldset.append(citations);
  if (session) {
    const sources = createQuestionSources(question.sources);
    if (sources) fieldset.append(sources);
    if (session.answer !== undefined) revealAnswer(session.answer);
  }
  return fieldset;
}

function createQuestionSources(sources) {
  if (!sources?.length) return null;
  const details = document.createElement("details");
  details.className = "question-sources";
  details.append(createTextElement("summary", "Question sources"));
  for (const source of sources) {
    const line = createTextElement("p", [
      source.file ?? source.label ?? "Source",
      source.page && `page ${source.page}`,
      source.question && `question ${source.question}`
    ].filter(Boolean).join(" · "));
    if (/^[\w-]+$/.test(source.driveId ?? "")) {
      const link = createTextElement("a", "Open source");
      link.href = `https://drive.google.com/open?id=${source.driveId}`;
      link.target = "_blank";
      link.rel = "noopener";
      line.append(" · ", link);
    }
    details.append(line);
  }
  return details;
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

async function loadPracticeQuestions(semester) {
  await loadScript(`content/${semester}/mcqs.js`);
  if (Array.isArray(window.practiceQuestions)) return window.practiceQuestions;

  const legacyBank = window.lectureMcqs;
  if (!legacyBank || typeof legacyBank !== "object" || Array.isArray(legacyBank)) {
    throw new Error("Invalid MCQ bank.");
  }
  return Object.entries(legacyBank).flatMap(([lectureId, questions]) =>
    questions.map(question => ({ ...question, lectureIds: [lectureId] }))
  );
}
