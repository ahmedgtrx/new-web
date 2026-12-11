function isSessionQuestion(question) {
  return !question.showAsWritten && Array.isArray(question.options) && question.options.length > 1;
}

const FEED_CHUNK = 20;

// Answers belong to a set, not to a page load. The set list already gives every
// row a stable key (subject, kind, year, topic), so the same row opens the same
// answers, and a reload, a locked phone or coming back tomorrow keeps them.
const MCQ_ANSWERS_PREFIX = "rxflow-mcq-answers:";

function readSavedAnswers(storeKey) {
  if (!storeKey) return {};
  try {
    const raw = localStorage.getItem(MCQ_ANSWERS_PREFIX + storeKey);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSavedAnswers(storeKey, saved) {
  if (!storeKey) return;
  try {
    localStorage.setItem(MCQ_ANSWERS_PREFIX + storeKey, JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the session still works, it just is not kept.
  }
}

// A question is identified by its own id when the bank has one, and by its text
// when it does not, so an answer survives a reload either way.
function questionKey(question) {
  if (question?.id) return String(question.id);
  return String(question?.question ?? "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 140);
}

// One answer per question, written back under the set it belongs to. A session
// can span several sets (the wrong-answer queue does), so the key is asked for
// per question, and a stored set is merged rather than replaced.
function persistAnswers(answers, storeKeyOf) {
  const byKey = new Map();
  for (const [question, optionId] of answers) {
    const option = (question.options ?? []).find(entry => entry.id === optionId);
    if (!option) continue;
    const key = storeKeyOf(question);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, {});
    // The text is stored with the id: a duplicate option may be dropped later,
    // and the answer still has to point at the copy that stayed.
    byKey.get(key)[questionKey(question)] = { id: option.id, text: option.text };
  }
  for (const [key, saved] of byKey) {
    writeSavedAnswers(key, { ...readSavedAnswers(key), ...saved });
  }
}

function restoreAnswers(questions, storeKeyOf) {
  const cache = new Map();
  const answers = new Map();
  for (const question of questions) {
    const key = storeKeyOf(question);
    if (!key) continue;
    if (!cache.has(key)) cache.set(key, readSavedAnswers(key));
    const entry = cache.get(key)[questionKey(question)];
    if (!entry) continue;
    const options = question.options ?? [];
    const match = options.find(option => optionKey(option.text) === optionKey(entry.text)) ??
      options.find(option => option.id === entry.id);
    if (match) answers.set(question, match.id);
  }
  return answers;
}

// Mixed practice builds a new list every time, so its key comes from the
// questions themselves rather than from a row in the list.
function mixedStoreKey(moduleTitle, questions) {
  const seed = questions.map(questionKey).sort().join("|");
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 2147483647;
  }
  return `mixed|${moduleTitle}|${questions.length}|${hash}`;
}

// One row per set, named "Subject · Topic" from the source names in the bank.
function groupCollections(questions, subjectTitle, moduleTitle) {
  const groups = new Map();
  for (const question of questions) {
    const set = describeQuestionSet(question, subjectTitle);
    if (!groups.has(set.key)) {
      groups.set(set.key, {
        // The key is what the answers are saved under, so the row keeps it.
        key: set.key,
        kind: set.kind,
        topic: set.topic,
        year: set.year,
        subject: set.subject || moduleTitle || "",
        questions: [],
      });
    }
    groups.get(set.key).questions.push(question);
  }
  return [...groups.values()]
    .map(collection => ({ ...collection, name: setLabel(collection.subject, collection.topic) }))
    .sort(compareSets);
}

function createCollectionChip(collection) {
  const label = setChipLabel(collection.kind, collection.year);
  if (!label) return null;
  const chip = createTextElement("span", label);
  chip.className = "set-chip";
  chip.dataset.kind = collection.kind;
  return chip;
}

function createCollectionRow(collection, moduleTitle, quiz, onExit, onStart) {
  const item = document.createElement("li");
  const row = document.createElement("button");
  const main = document.createElement("span");
  const name = createTextElement("span", collection.name);
  const total = collection.questions.length;
  const count = createTextElement("span", `${total} ${total === 1 ? "question" : "questions"}`);
  row.type = "button";
  row.className = "collection-row";
  main.className = "collection-main";
  name.className = "collection-name";
  count.className = "collection-count";
  main.append(name);
  const chip = createCollectionChip(collection);
  if (chip) main.append(" ", chip);
  row.append(main, count);
  row.addEventListener("click", () => {
    onStart();
    openModuleQuiz(quiz, `${moduleTitle} · ${collection.name}`, collection.questions, onExit, {
      storeKey: `${moduleTitle}|${collection.key}`,
    });
  });
  item.append(row);
  return item;
}

function shuffleQuestions(questions) {
  const shuffled = [...questions];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const random = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[random]] = [shuffled[random], shuffled[index]];
  }
  return shuffled;
}

function createMixedPractice(subjects, moduleTitle, quiz, onExit, onStart, makeDisclosure) {
  const topics = [];
  for (const subject of subjects) {
    for (const collection of subject.collections) {
      topics.push({ subject: subject.title, collection });
    }
  }
  const total = topics.reduce((sum, topic) => sum + topic.collection.questions.length, 0);
  const row = makeDisclosure("Mixed practice", `${total}`, "", "Pick the topics you want mixed into one session");
  const form = document.createElement("form");
  const message = createTextElement("p", "");
  const start = createTextElement("button", "Start practice");
  const boxes = [];
  form.className = "mixed-form";
  message.className = "study-hint";
  start.type = "submit";
  start.className = "primary-button";

  let currentSubject = "";
  for (const topic of topics) {
    if (topic.subject !== currentSubject) {
      currentSubject = topic.subject;
      const heading = createTextElement("p", topic.subject);
      heading.className = "mixed-subject";
      form.append(heading);
    }
    const label = document.createElement("label");
    const box = document.createElement("input");
    const name = createTextElement("span", topic.collection.name);
    const count = createTextElement("span", `${topic.collection.questions.length}`);
    label.className = "mixed-topic";
    name.className = "mixed-name";
    count.className = "mixed-count";
    box.type = "checkbox";
    box.value = String(boxes.length);
    boxes.push({ box, questions: topic.collection.questions });
    label.append(box, name, count);
    form.append(label);
  }
  form.append(start, message);

  const labelByQuestion = new Map();
  for (const topic of topics) {
    for (const question of topic.collection.questions) {
      if (!labelByQuestion.has(question)) labelByQuestion.set(question, topic.collection.name);
    }
  }

  function selectedQuestions() {
    return boxes.filter(entry => entry.box.checked).flatMap(entry => entry.questions);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();
    const picked = boxes.filter(entry => entry.box.checked);
    if (!picked.length) {
      message.textContent = "Tick at least one topic first.";
      return;
    }
    message.textContent = "";
    const questions = shuffleQuestions(selectedQuestions());
    onStart();
    openModuleQuiz(quiz, `${moduleTitle} · Mixed practice (${picked.length} ${picked.length === 1 ? "topic" : "topics"})`, questions, onExit, {
      topicOf: question => labelByQuestion.get(question) ?? question.subtopic ?? "NL",
      storeKey: mixedStoreKey(moduleTitle, questions)
    });
  });

  row.content.append(form);
  return row.details;
}

// Questions this module has an answer for, and the answer is wrong. Read back
// from the saved answers, so the queue shrinks as he gets them right.
function collectWrongAnswers(subjects, moduleTitle) {
  const wrong = [];
  for (const subject of subjects) {
    for (const collection of subject.collections) {
      const key = `${moduleTitle}|${collection.key}`;
      const saved = readSavedAnswers(key);
      for (const question of collection.questions) {
        const entry = saved[questionKey(question)];
        if (!entry || !question.correctOptionId) continue;
        const options = question.options ?? [];
        const chosen = options.find(option => optionKey(option.text) === optionKey(entry.text)) ??
          options.find(option => option.id === entry.id);
        if (chosen && chosen.id !== question.correctOptionId) wrong.push({ question, key });
      }
    }
  }
  return wrong;
}

function createWrongAnswersRow(subjects, moduleTitle, quiz, onExit, onStart, makeDisclosure) {
  const row = makeDisclosure("Wrong answers", "", "", "The questions you got wrong, ready to run again");
  const counts = row.counter;
  const run = () => {
    row.content.replaceChildren();
    const wrong = collectWrongAnswers(subjects, moduleTitle);
    counts.textContent = String(wrong.length);
    if (!wrong.length) {
      row.content.append(createTextElement("p", "Nothing wrong saved for this module yet."));
      return;
    }
    const keyOf = new Map(wrong.map(entry => [entry.question, entry.key]));
    const start = createTextElement("button", `Run ${wrong.length} ${wrong.length === 1 ? "question" : "questions"}`);
    start.type = "button";
    start.className = "primary-button";
    start.addEventListener("click", () => {
      onStart();
      openModuleQuiz(quiz, `${moduleTitle} · Wrong answers`, wrong.map(entry => entry.question), onExit, {
        mode: "step",
        storeKeyOf: question => keyOf.get(question) ?? ""
      });
    });
    row.content.append(start);
  };
  run();
  // The list re-reads the queue whenever a session ends, so the count follows
  // what he just answered.
  row.details.refreshWrong = run;
  return row.details;
}

function displayPracticeList(panel, groups, moduleTitle, quiz, { makeDisclosure, onExit, onStart }) {
  panel.replaceChildren();
  const subjects = groups.filter(group => group.collections.length);
  if (!subjects.length) {
    panel.textContent = "No MCQs have been posted for this module.";
    return;
  }
  // Leaving any session re-reads the wrong-answer queue, so its count is what
  // the answers say now rather than what they said when the module opened.
  const queueRow = createWrongAnswersRow(subjects, moduleTitle, quiz, onExit, onStart, makeDisclosure);
  const leave = () => {
    onExit();
    queueRow.refreshWrong?.();
  };
  panel.append(createMixedPractice(subjects, moduleTitle, quiz, leave, onStart, makeDisclosure));
  panel.append(queueRow);
  subjects.forEach((group, position) => {
    const row = makeDisclosure(group.title, `${group.questions.length}`, `mcqs-${group.moduleId}`);
    const list = document.createElement("ul");
    list.className = "outline-lectures collection-list";
    row.details.open = position === 0;
    for (const collection of group.collections) {
      list.append(createCollectionRow(collection, moduleTitle, quiz, leave, onStart));
    }
    row.content.append(list);
    panel.append(row.details);
  });
}

// Which practice mode the student last chose. Step is one question at a time
// with the answer revealed on tap; paper is the whole set scrolling with nothing
// revealed until it is submitted.
const PRACTICE_MODE_KEY = "rxflow-practice-mode";

function readPracticeMode() {
  try {
    return localStorage.getItem(PRACTICE_MODE_KEY) === "paper" ? "paper" : "step";
  } catch {
    return "step";
  }
}

function savePracticeMode(mode) {
  try {
    localStorage.setItem(PRACTICE_MODE_KEY, mode);
  } catch {
    // Storage blocked: the choice lasts for this session.
  }
}

function openModuleQuiz(quiz, moduleTitle, selection, onExit, options = {}) {
  let questions = selection;
  const storeKeyOf = options.storeKeyOf ?? (() => options.storeKey ?? "");
  // Coming back to a set picks up where it was left: the answers saved against
  // this row are put back before the first question renders.
  let answers = restoreAnswers(questions, storeKeyOf);
  let mode = options.mode ?? readPracticeMode();
  let stepIndex = 0;
  let paperSubmitted = false;
  let feedObserver = null;
  let keyHandler = null;
  let renderedCards = new Map();
  quiz.hidden = false;

  function remember() {
    persistAnswers(answers, storeKeyOf);
  }

  function button(label, action, className = "segment-button") {
    const control = createTextElement("button", label);
    control.type = "button";
    control.className = className;
    control.addEventListener("click", action);
    return control;
  }

  const back = button("← Back to module", () => {
    stopWatching();
    quiz.hidden = true;
    quiz.replaceChildren();
    onExit();
  });

  // Every view that leaves the questions behind lets go of the scroll watcher
  // and the arrow keys, or they keep working on a screen that is gone.
  function stopWatching() {
    if (feedObserver) {
      feedObserver.disconnect();
      feedObserver = null;
    }
    if (keyHandler) {
      document.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
    renderedCards = new Map();
  }

  function openHeading(title) {
    const heading = createTextElement("h1", title);
    // Focus moves here on every re-render so a screen reader starts at the top
    // of the panel again. The heading is not interactive, so it carries no
    // visible focus ring: a box around a title reads as a broken control.
    heading.className = "quiz-heading";
    heading.tabIndex = -1;
    quiz.replaceChildren(back, heading);
    return heading;
  }

  function isCorrect(question) {
    return Boolean(question.correctOptionId) && question.correctOptionId === answers.get(question);
  }

  function modeSwitch() {
    const group = document.createElement("div");
    group.className = "segmented-control practice-mode";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", "Practice mode");
    for (const [value, label] of [["step", "Step"], ["paper", "Paper"]]) {
      const control = createTextElement("button", label);
      control.type = "button";
      control.className = `segment-button${mode === value ? " active" : ""}`;
      control.setAttribute("aria-pressed", String(mode === value));
      control.addEventListener("click", () => {
        if (mode === value) return;
        mode = value;
        savePracticeMode(value);
        render();
      });
      group.append(control);
    }
    return group;
  }

  function header() {
    const top = document.createElement("div");
    top.className = "quiz-top";
    top.append(createTextElement("span", moduleTitle), modeSwitch(), button("See results", showSummary));
    return top;
  }

  function progressBar() {
    const bar = document.createElement("div");
    bar.className = "mcq-feed-bar";
    const count = createTextElement("span", `${answers.size} of ${questions.length} answered`);
    count.className = "mcq-feed-count";
    const progress = document.createElement("progress");
    progress.max = questions.length;
    progress.value = Math.min(answers.size, questions.length);
    progress.setAttribute("aria-label", "Questions answered");
    bar.append(count, progress);
    const bump = () => {
      progress.value = answers.size;
      count.textContent = `${answers.size} of ${questions.length} answered`;
    };
    return { bar, bump };
  }

  function showSummary() {
    stopWatching();
    const heading = openHeading("Practice complete");
    const correct = questions.filter(isCorrect).length;
    const incorrect = questions.filter(question => question.correctOptionId && answers.has(question) && !isCorrect(question)).length;
    const answered = questions.filter(question => answers.has(question)).length;
    const skipped = questions.length - answered;
    const unscored = answered - correct - incorrect;
    const card = document.createElement("section");
    card.className = "rx-panel quiz-summary";
    // The score is over what was answered, not over the whole set. Tapping "See
    // results" after one question used to read 0%, which looks like a failed
    // attempt instead of an unfinished one.
    const scoredAnswered = questions.filter(question => question.correctOptionId && answers.has(question)).length;
    const percent = scoredAnswered ? Math.round(correct / scoredAnswered * 100) : null;
    const score = createTextElement("strong", percent === null ? "—" : `${percent}%`);
    score.className = "quiz-score-ring";
    score.style.setProperty("--score", `${percent ?? 0}%`);
    card.append(score);
    card.append(createTextElement("p", moduleTitle));
    const answeredLine = createTextElement("p", `${answered} of ${questions.length} answered`);
    answeredLine.className = "quiz-answered";
    card.append(answeredLine);
    const results = document.createElement("dl");
    results.className = "quiz-results";
    for (const [label, value] of [["Correct", correct], ["Incorrect", incorrect], ["Skipped", skipped], ["Unscored", unscored]]) {
      if (label === "Unscored" && !value) continue;
      const result = document.createElement("div");
      result.append(createTextElement("dt", label), createTextElement("dd", value));
      results.append(result);
    }
    card.append(results);
    const retry = questions.filter(question => question.correctOptionId && !isCorrect(question));
    if (retry.length) card.append(button("Retry missed questions", () => restart(retry), "primary-button"));
    card.append(button("Practice again", () => restart(selection)));
    quiz.append(card);
    heading.focus();
  }

  function restart(nextQuestions) {
    questions = nextQuestions;
    answers = new Map();
    stepIndex = 0;
    paperSubmitted = false;
    // Starting over clears the saved answers for a single set, or a reload would
    // bring the old ones back and contradict what the student just chose.
    if (options.storeKey) writeSavedAnswers(options.storeKey, {});
    render();
  }

  // --- step mode: one question per screen -----------------------------------

  function go(index, focusTarget = "") {
    stepIndex = Math.max(0, Math.min(questions.length - 1, index));
    showStep(focusTarget);
  }

  function attachKeys() {
    if (keyHandler) document.removeEventListener("keydown", keyHandler);
    keyHandler = event => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      // Left and right move between questions here, so the radio group keeps
      // only its up and down keys.
      event.preventDefault();
      const forward = event.key === "ArrowRight";
      go(stepIndex + (forward ? 1 : -1), forward ? "next" : "prev");
    };
    document.addEventListener("keydown", keyHandler);
  }

  function showStep(focusTarget = "") {
    stopWatching();
    const heading = openHeading("MCQ practice");
    const { bar, bump } = progressBar();
    const question = questions[stepIndex];
    const card = renderQuestion(question, stepIndex, {
      instant: true,
      answer: answers.get(question),
      onAnswer(value) {
        answers.set(question, value);
        bump();
        remember();
      }
    });
    card.classList.add("step-card");

    const nav = document.createElement("div");
    nav.className = "step-nav";
    const prev = button("← Previous", () => go(stepIndex - 1, "prev"));
    const next = button("Next →", () => go(stepIndex + 1, "next"), "primary-button");
    prev.disabled = stepIndex === 0;
    next.disabled = stepIndex >= questions.length - 1;
    const position = createTextElement("span", `${stepIndex + 1} of ${questions.length}`);
    position.className = "step-count";
    nav.append(prev, position, next);

    quiz.append(header(), bar, card, nav);
    attachKeys();

    if (focusTarget === "next" && !next.disabled) next.focus();
    else if (focusTarget === "prev" && !prev.disabled) prev.focus();
    else if (focusTarget !== "silent") heading.focus();
  }

  // --- paper mode: the whole set, nothing revealed until it is submitted -----

  function paperResult() {
    const correct = questions.filter(isCorrect).length;
    const answered = questions.filter(question => answers.has(question)).length;
    const percent = answered ? Math.round((correct / answered) * 100) : null;
    const box = document.createElement("section");
    box.className = "rx-panel paper-result";
    const line = createTextElement("p", `${correct} of ${answered} correct${percent === null ? "" : ` · ${percent}%`}`);
    box.append(line, button("See full results", showSummary, "primary-button"));
    return box;
  }

  function showPaper() {
    stopWatching();
    const heading = openHeading("MCQ practice");
    const { bar, bump } = progressBar();
    const feed = document.createElement("div");
    feed.className = "mcq-feed";
    const sentinel = document.createElement("div");
    sentinel.className = "mcq-feed-sentinel";
    sentinel.setAttribute("aria-hidden", "true");

    let rendered = 0;

    function createCard(question, index) {
      const card = renderQuestion(question, index, {
        paper: true,
        answer: answers.get(question),
        onAnswer(value) {
          answers.set(question, value);
          bump();
          remember();
        }
      });
      if (options.topicOf) {
        const topic = createTextElement("p", options.topicOf(question));
        topic.className = "mcq-feed-topic";
        const prompt = card.querySelector(".mcq-prompt");
        if (prompt) prompt.after(topic);
        else card.prepend(topic);
      }
      renderedCards.set(question, card);
      if (paperSubmitted) card.reveal?.(answers.get(question));
      return card;
    }

    function renderChunk() {
      const chunk = questions.slice(rendered, rendered + FEED_CHUNK);
      for (const question of chunk) {
        feed.append(createCard(question, rendered));
        rendered += 1;
      }
      if (rendered >= questions.length) {
        if (feedObserver) {
          feedObserver.disconnect();
          feedObserver = null;
        }
        sentinel.remove();
      }
    }

    let footer;
    if (paperSubmitted) {
      footer = paperResult();
    } else {
      footer = createTextElement("button", "Submit paper");
      footer.type = "button";
      footer.className = "primary-button paper-submit";
      footer.addEventListener("click", () => {
        paperSubmitted = true;
        // Everything is revealed at once, and only now.
        for (const [question, card] of renderedCards) card.reveal?.(answers.get(question));
        footer.replaceWith(paperResult());
      });
    }

    quiz.append(header(), bar, feed, sentinel, footer);
    renderChunk();

    if (typeof IntersectionObserver === "function") {
      feedObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) renderChunk();
      }, { rootMargin: "800px 0px" });
      feedObserver.observe(sentinel);
    } else {
      while (rendered < questions.length) renderChunk();
    }

    heading.focus();
  }

  function render() {
    if (mode === "step") showStep();
    else showPaper();
  }

  render();
}
