function isSessionQuestion(question) {
  return !question.showAsWritten && Array.isArray(question.options) && question.options.length > 1;
}

const FEED_CHUNK = 20;

function answersKey(key) {
  return accountKey(getSelectedSemester() + ":answers:" + key);
}

function readSavedAnswers(storeKey) {
  if (!storeKey) return {};
  try {
    const raw = localStorage.getItem(answersKey(storeKey)) ??
      localStorage.getItem(accountKey("rxflow-mcq-answers:" + storeKey)) ??
      localStorage.getItem("rxflow-mcq-answers:" + storeKey);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSavedAnswers(storeKey, saved) {
  if (!storeKey) return;
  try {
    localStorage.setItem(answersKey(storeKey), JSON.stringify(saved));
  } catch {
    // Storage full or blocked: the session still works, it just is not kept.
  }
}

function uniqueQuestions(questions) {
  return [...new Map(questions.map(q => [questionKey(q), q])).values()];
}

// Only used to read a previously claimed local answer from legacy 402 banks.
function oldPromptKey(question) {
  return question.question.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 140);
}

function snapshotAnswers(answers) {
  const saved = {};
  for (const [question, optionId] of answers) {
    const option = (question.options ?? []).find(entry => entry.id === optionId);
    if (!option) continue;
    // The text is stored with the id: a duplicate option may be dropped later,
    // and the answer still has to point at the copy that stayed.
    saved[questionKey(question)] = { id: option.id, text: option.text };
  }
  return saved;
}

function restoreAnswers(questions, storeKey) {
  const saved = readSavedAnswers(storeKey);
  const answers = new Map();
  for (const question of questions) {
    const entry = saved[questionKey(question)] ?? saved[oldPromptKey(question)];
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
function mixedStoreKey(moduleTitle, questions, key = questionKey) {
  const seed = questions.map(key).sort().join("|");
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
  const total = uniqueQuestions(topics.flatMap(topic => topic.collection.questions)).length;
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
    const pickedQuestions = selectedQuestions();
    const questions = shuffleQuestions(uniqueQuestions(pickedQuestions));
    const storeKey = mixedStoreKey(moduleTitle, questions);
    const oldKey = mixedStoreKey(moduleTitle, pickedQuestions, q =>
      getSelectedSemester() === "402" ? oldPromptKey(q) : questionKey(q));
    if (oldKey !== storeKey) {
      try {
        const imported = localStorage.getItem(accountKey("rxflow-mcq-answers:" + oldKey)) ??
          localStorage.getItem("rxflow-mcq-answers:" + storeKey);
        if (imported && !localStorage.getItem(answersKey(storeKey))) {
          localStorage.setItem(answersKey(storeKey), imported);
        }
      } catch { /* Local storage is optional. */ }
    }
    onStart();
    openModuleQuiz(quiz, `${moduleTitle} · Mixed practice (${picked.length} ${picked.length === 1 ? "topic" : "topics"})`, questions, onExit, {
      topicOf: question => labelByQuestion.get(question) ?? question.subtopic ?? "NL",
      storeKey
    });
  });

  row.content.append(form);
  return row.details;
}

function displayPracticeList(panel, groups, moduleTitle, quiz, { makeDisclosure, onExit, onStart }) {
  panel.replaceChildren();
  const subjects = groups.filter(group => group.collections.length);
  if (!subjects.length) {
    panel.textContent = "No MCQs have been posted for this module.";
    return;
  }
  panel.append(createMixedPractice(subjects, moduleTitle, quiz, onExit, onStart, makeDisclosure));
  subjects.forEach((group, position) => {
    const row = makeDisclosure(group.title, `${group.questions.length}`, `mcqs-${group.moduleId}`);
    const list = document.createElement("ul");
    list.className = "outline-lectures collection-list";
    row.details.open = position === 0;
    for (const collection of group.collections) {
      list.append(createCollectionRow(collection, moduleTitle, quiz, onExit, onStart));
    }
    row.content.append(list);
    panel.append(row.details);
  });
}

function openModuleQuiz(quiz, moduleTitle, selection, onExit, options = {}) {
  let questions = selection;
  const storeKey = options.storeKey ?? "";
  let retrying = false;
  // Coming back to a set picks up where it was left: the answers saved against
  // this row are put back before the first question renders.
  let answers = restoreAnswers(questions, storeKey);
  let feedObserver = null;
  quiz.hidden = false;

  function remember() {
    if (!retrying) writeSavedAnswers(storeKey, snapshotAnswers(answers));
  }

  function button(label, action, className = "segment-button") {
    const control = createTextElement("button", label);
    control.type = "button";
    control.className = className;
    control.addEventListener("click", action);
    return control;
  }

  const back = button("← Back to module", () => {
    feedObserver?.disconnect();
    quiz.hidden = true;
    quiz.replaceChildren();
    onExit();
  });

  function openHeading(title) {
    const heading = createTextElement("h1", title);
    heading.tabIndex = -1;
    quiz.replaceChildren(back, heading);
    return heading;
  }

  function isCorrect(question) {
    return Boolean(question.correctOptionId) && question.correctOptionId === answers.get(question);
  }

  function showSummary() {
    if (feedObserver) {
      feedObserver.disconnect();
      feedObserver = null;
    }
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
    const retry = questions.filter(question => question.correctOptionId && answers.has(question) && !isCorrect(question));
    if (retry.length) card.append(button("Retry missed questions", () => restart(retry, true), "primary-button"));
    card.append(button("Practice again", () => restart(selection)));
    quiz.append(card);
    heading.focus();
  }

  function restart(nextQuestions, isRetry = false) {
    questions = nextQuestions;
    answers = new Map();
    // Retries are a separate drill. Only an explicit full restart resets the saved set.
    retrying = isRetry;
    if (!retrying) writeSavedAnswers(storeKey, {});
    showFeed();
  }

  function showFeed() {
    if (feedObserver) {
      feedObserver.disconnect();
      feedObserver = null;
    }

    const heading = openHeading("MCQ practice");
    const top = document.createElement("div");
    top.className = "quiz-top";
    top.append(createTextElement("span", moduleTitle), button("See results", showSummary));

    const bar = document.createElement("div");
    bar.className = "mcq-feed-bar";
    const count = createTextElement("span", `${answers.size} of ${questions.length} answered`);
    count.className = "mcq-feed-count";
    const progress = document.createElement("progress");
    progress.max = questions.length;
    progress.value = Math.min(answers.size, questions.length);
    progress.setAttribute("aria-label", "Questions answered");
    bar.append(count, progress);

    const feed = document.createElement("div");
    feed.className = "mcq-feed";
    const sentinel = document.createElement("div");
    sentinel.className = "mcq-feed-sentinel";
    sentinel.setAttribute("aria-hidden", "true");

    let rendered = 0;

    function createFeedCard(question, index) {
      const card = renderQuestion(question, index, {
        instant: true,
        answer: answers.get(question),
        onAnswer(value) {
          answers.set(question, value);
          progress.value = answers.size;
          count.textContent = `${answers.size} of ${questions.length} answered`;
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

      return card;
    }

    function renderChunk() {
      const chunk = questions.slice(rendered, rendered + FEED_CHUNK);
      for (const question of chunk) {
        feed.append(createFeedCard(question, rendered));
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

    quiz.append(top, bar, feed, sentinel);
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

  showFeed();
}
