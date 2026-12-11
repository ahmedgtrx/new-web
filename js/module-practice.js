function isSessionQuestion(question) {
  return !question.showAsWritten && Array.isArray(question.options) && question.options.length > 1;
}

const FEED_CHUNK = 20;

// One row per set, named "Subject · Topic" from the source names in the bank.
function groupCollections(questions, subjectTitle, moduleTitle) {
  const groups = new Map();
  for (const question of questions) {
    const set = describeQuestionSet(question, subjectTitle);
    if (!groups.has(set.key)) {
      groups.set(set.key, {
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
    openModuleQuiz(quiz, `${moduleTitle} · ${collection.name}`, collection.questions, onExit);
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
      topicOf: question => labelByQuestion.get(question) ?? question.subtopic ?? "NL"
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
  let answers = new Map();
  let feedObserver = null;
  quiz.hidden = false;

  function button(label, action, className = "segment-button") {
    const control = createTextElement("button", label);
    control.type = "button";
    control.className = className;
    control.addEventListener("click", action);
    return control;
  }

  const back = button("← Back to module", () => {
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
    const skipped = questions.length - answers.size;
    const unscored = answers.size - correct - incorrect;
    const card = document.createElement("section");
    card.className = "rx-panel quiz-summary";
    const scoredTotal = questions.filter(question => question.correctOptionId).length;
    const percent = scoredTotal ? Math.round(correct / scoredTotal * 100) : null;
    if (percent !== null) {
      const score = createTextElement("strong", `${percent}%`);
      score.className = "quiz-score-ring";
      score.style.setProperty("--score", `${percent}%`);
      card.append(score);
    }
    card.append(createTextElement("p", moduleTitle));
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
    const count = createTextElement("span", `0 of ${questions.length} answered`);
    count.className = "mcq-feed-count";
    const progress = document.createElement("progress");
    progress.max = questions.length;
    progress.value = 0;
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
        }
      });

      if (options.topicOf) {
        const topic = createTextElement("p", options.topicOf(question));
        topic.className = "mcq-feed-topic";
        const legend = card.querySelector("legend");
        if (legend) legend.after(topic);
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
