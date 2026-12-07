function isSessionQuestion(question) {
  return !question.showAsWritten && Array.isArray(question.options) && question.options.length > 1;
}

function displayPracticeSetup(panel, questions, moduleTitle, quiz, onExit, onStart) {
  if (!questions.length) {
    panel.textContent = "No MCQs have been posted for this module.";
    return;
  }

  const topicCounts = new Map();
  const topicOf = question => question.subtopic
    ? `${question.topic || "General"} / ${question.subtopic}`
    : question.topic || "General";
  for (const question of questions) {
    const topic = topicOf(question);
    topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }

  const form = document.createElement("form");
  const topic = document.createElement("select");
  const size = document.createElement("select");
  topic.id = `quiz-topic-${moduleTitle.replace(/\W+/g, "-").toLowerCase()}`;
  size.id = `quiz-size-${moduleTitle.replace(/\W+/g, "-").toLowerCase()}`;
  const start = createTextElement("button", "Start practice");
  const available = createTextElement("p", `${questions.length} questions from this module`);
  const heading = createTextElement("h3", "Practice MCQs");
  topic.add(new Option(`All topics (${questions.length})`, ""));
  for (const [name, count] of topicCounts) topic.add(new Option(`${name} (${count})`, name));
  for (const value of [10, 20, 30]) size.add(new Option(`${value} questions`, value));
  size.add(new Option("All questions", "all"));
  size.value = "20";
  start.type = "submit";
  start.className = "primary-button";
  const fields = document.createElement("div");
  fields.className = "quiz-fields";
  for (const [label, control] of [["Topic", topic], ["Session size", size]]) {
    const field = createTextElement("label", label);
    field.htmlFor = control.id;
    field.append(control);
    fields.append(field);
  }
  form.append(fields, start);
  panel.replaceChildren(heading, available, form);
  const hint = createTextElement("p", "Answer one question at a time and review the explanation after each answer. Short sessions are randomized.");
  hint.className = "study-hint";
  panel.append(hint);

  function updateStartLabel() {
    const count = topic.value ? topicCounts.get(topic.value) : questions.length;
    const limit = size.value === "all" ? count : Math.min(count, Number(size.value));
    start.textContent = `Start practice · ${limit} ${limit === 1 ? "question" : "questions"}`;
  }
  form.addEventListener("change", updateStartLabel);
  form.addEventListener("submit", event => {
    event.preventDefault();
    const selected = questions.filter(question => !topic.value || topicOf(question) === topic.value);
    if (size.value !== "all") {
      for (let index = selected.length - 1; index > 0; index--) {
        const random = Math.floor(Math.random() * (index + 1));
        [selected[index], selected[random]] = [selected[random], selected[index]];
      }
      selected.length = Math.min(selected.length, Number(size.value));
    }
    onStart();
    openModuleQuiz(quiz, moduleTitle, selected, onExit);
  });
  updateStartLabel();
}

function openModuleQuiz(quiz, moduleTitle, selection, onExit) {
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
    const title = createTextElement("span", moduleTitle);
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
