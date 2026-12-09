function isSessionQuestion(question) {
  return !question.showAsWritten && Array.isArray(question.options) && question.options.length > 1;
}

const UNLABELLED_COLLECTION = "NL";

function collectionName(question) {
  return question.subtopic || UNLABELLED_COLLECTION;
}

function groupCollections(questions) {
  const groups = new Map();
  for (const question of questions) {
    const name = collectionName(question);
    if (!name) continue;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(question);
  }
  return [...groups.entries()]
    .map(([name, items]) => ({ name, questions: items }))
    .sort((a, b) => b.questions.length - a.questions.length || a.name.localeCompare(b.name));
}

function createCollectionRow(collection, moduleTitle, quiz, onExit, onStart) {
  const item = document.createElement("li");
  const row = document.createElement("button");
  const name = createTextElement("span", collection.name);
  const total = collection.questions.length;
  const count = createTextElement("span", `${total} ${total === 1 ? "question" : "questions"}`);
  row.type = "button";
  row.className = "collection-row";
  name.className = "collection-name";
  count.className = "collection-count";
  row.append(name, count);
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
      if (!labelByQuestion.has(question)) labelByQuestion.set(question, `${topic.subject} · ${topic.collection.name}`);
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
  let index = 0;
  let answers = new Map();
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
    index = 0;
    answers = new Map();
    showQuestion();
  }

  function showQuestion() {
    const question = questions[index];
    const heading = openHeading("MCQ practice");
    const top = document.createElement("div");
    top.className = "quiz-top";
    const title = createTextElement("span", options.topicOf ? `${moduleTitle} · ${options.topicOf(question)}` : moduleTitle);
    top.append(title, button("End session", showSummary));
    const status = createTextElement("p", `Question ${index + 1} of ${questions.length} · ${answers.size} answered`);
    const progress = document.createElement("progress");
    progress.max = questions.length;
    progress.value = answers.size;
    progress.setAttribute("aria-label", "Questions answered");
    const controls = document.createElement("div");
    controls.className = "quiz-controls";
    const previous = button("Previous", () => { index--; showQuestion(); });
    previous.disabled = index === 0;
    const next = button(index === questions.length - 1 ? "See results" : "Next question", () => {
      if (index === questions.length - 1) showSummary();
      else { index++; showQuestion(); }
    }, "primary-button");
    const skip = button("Skip question", () => next.click());
    skip.hidden = answers.has(question);
    next.hidden = !answers.has(question);
    controls.append(previous, skip, next);
    const card = renderQuestion(question, index, {
      answer: answers.get(question),
      onAnswer(value) {
        answers.set(question, value);
        progress.value = answers.size;
        status.textContent = `Question ${index + 1} of ${questions.length} · ${answers.size} answered`;
        next.hidden = false;
        skip.hidden = true;
        card.querySelector(".mcq-feedback").tabIndex = -1;
        card.querySelector(".mcq-feedback").focus();
      }
    });
    quiz.append(top, status, progress, card, controls);
    heading.focus();
  }

  showQuestion();
}
