const examBack = document.getElementById("exam-back");
const examViewSwitch = document.getElementById("exam-view-switch");
const examModule = document.getElementById("exam-module");
const examControls = document.getElementById("exam-controls");
const examButtons = [...examControls.querySelectorAll("[data-exam]")];
const highPriority = document.getElementById("exam-high-priority");
const examPriorityControl = document.getElementById("exam-priority-control");
const topicButton = examButtons.find(button => button.dataset.exam === "topics");
const examStatus = document.getElementById("exam-status");
const examTopics = document.getElementById("exam-topics");
const examTopicBack = document.getElementById("exam-topic-back");
const examTopicTitle = document.getElementById("exam-topic-title");
const examQuestions = document.getElementById("exam-questions");

function createTopicSection(topic, questions, startIndex = 0, renderItem = renderQuestion, emptyMessage) {
  const section = document.createElement("section");
  section.append(createTextElement("h3", topic));
  if (questions.length === 0 && emptyMessage) {
    section.append(createTextElement("p", emptyMessage));
  }
  for (const [index, question] of questions.entries()) {
    section.append(renderItem(question, startIndex + index));
  }
  return section;
}

function createTopicPanel(topic, questionCount, onClick) {
  return createOptionButton(topic, `${questionCount} ${questionCount === 1 ? "question" : "questions"}`, onClick);
}

function displayTopicPanels(groups, collections = []) {
  const topicPanels = [];
  let goBack;

  function showPanels(panels, title, onBack, focus) {
    examQuestions.replaceChildren();
    examTopicTitle.textContent = title;
    examTopicTitle.hidden = !title;
    examTopics.replaceChildren(...panels);
    examTopics.hidden = false;
    examTopicBack.textContent = "← Back to topics";
    examTopicBack.hidden = !onBack;
    goBack = onBack;
    focus?.focus();
  }

  function showTopics(focus) {
    showPanels(topicPanels, "", null, focus);
  }

  function createQuestionPanel(title, heading, questions, backLabel, returnToPanels, renderItem, emptyMessage) {
    let section;
    return createTopicPanel(title, questions.length, panel => {
      section ??= createTopicSection(heading, questions, 0, renderItem, emptyMessage);
      const sectionTitle = section.firstElementChild;
      sectionTitle.tabIndex = -1;
      examQuestions.replaceChildren(section);
      examTopicTitle.hidden = true;
      examTopics.hidden = true;
      examTopicBack.textContent = backLabel;
      examTopicBack.hidden = false;
      goBack = () => returnToPanels(panel);
      sectionTitle.focus();
    });
  }

  function createCollectionPanel(collection, returnToPanels, backLabel) {
    const { title, questions, written, emptyMessage, examBadge } = collection;
    const renderItem = written ? renderWrittenQuestion : renderQuestion;
    return createQuestionPanel(title, title, questions, backLabel, returnToPanels,
      examBadge === undefined ? renderItem : (question, index) => renderItem({ ...question, examBadge }, index),
      emptyMessage);
  }

  function addSubtopicPanel(title, count, createPanels) {
    const topicPanel = createTopicPanel(title, count, () => showSubtopics(examTopicTitle));
    const panels = createPanels(showSubtopics);

    function showSubtopics(focus) {
      showPanels(panels, title, () => showTopics(topicPanel), focus);
    }

    topicPanels.push(topicPanel);
  }

  for (const collection of collections) {
    const { title, questions, subpanels } = collection;
    if (!subpanels) {
      topicPanels.push(createCollectionPanel(collection, showTopics, "← Back to topics"));
      continue;
    }

    addSubtopicPanel(title, questions.length, back =>
      subpanels.map(panel => createCollectionPanel(panel, back, "← Back to subtopics"))
    );
  }

  for (const [topic, questions] of groups) {
    const writtenQuestions = questions.filter(question => question.showAsWritten);
    const mcqs = questions.filter(question => question.showInExamPractice || question.examStages?.length);
    const hasMcqSubtopics = mcqs.some(question => question.subtopic);
    if (writtenQuestions.length === 0 && !hasMcqSubtopics) {
      topicPanels.push(createQuestionPanel(topic, topic, mcqs, "← Back to topics", showTopics));
      continue;
    }

    const subtopics = new Map();
    for (const question of mcqs) {
      const subtopic = hasMcqSubtopics ? question.subtopic ?? "Other questions" : "MCQs";
      if (!subtopics.has(subtopic)) subtopics.set(subtopic, []);
      subtopics.get(subtopic).push(question);
    }

    const sortedSubtopics = [...subtopics].sort(([, first], [, second]) =>
      (first[0].subtopicOrder ?? Number.MAX_SAFE_INTEGER) - (second[0].subtopicOrder ?? Number.MAX_SAFE_INTEGER)
    );
    addSubtopicPanel(topic, questions.length, back => {
      const panels = sortedSubtopics.map(([subtopic, items]) =>
        createQuestionPanel(subtopic, `${topic} / ${subtopic}`, items, "← Back to subtopics", back)
      );
      if (writtenQuestions.length > 0) {
        panels.push(createQuestionPanel(
          "Written", `${topic} / Written`, writtenQuestions, "← Back to subtopics", back, renderWrittenQuestion
        ));
      }
      return panels;
    });
  }

  examTopicBack.onclick = () => goBack?.();
  showTopics();
}

async function loadSeparateExamQuestions(file) {
  if (!file) return [];
  await loadScript(file);
  if (!Array.isArray(window.separateExamQuestions)) {
    throw new Error("Invalid separate exam bank.");
  }
  return window.separateExamQuestions;
}

async function openExamPractice() {
  const params = new URLSearchParams(location.search);
  const semester = params.get("semester");
  const moduleId = params.get("module");
  if (isSupportedSemester(semester)) {
    examBack.href = `library.html?${new URLSearchParams({ semester })}`;
  }
  if (!isSupportedSemester(semester) || !moduleId) {
    examStatus.textContent = "Choose a module in the Library to open Exam Practice.";
    return;
  }

  const { lectures } = await loadCatalog(semester);
  const module = lectures.find(lecture => lecture.module?.id === moduleId)?.module;
  if (!module) {
    examStatus.textContent = "This module could not be found in the selected semester.";
    return;
  }

  examBack.href = `library.html?${new URLSearchParams({ semester, module: moduleId })}`;
  examViewSwitch.hidden = false;
  renderModuleViewSwitch(examViewSwitch, { semester, moduleId, active: "exam-practice" });
  examModule.textContent = module.title;
  examModule.hidden = false;
  const bank = await loadPracticeQuestions(semester);
  const panelConfig = window.practiceExamPanels?.[moduleId];
  const separateQuestions = await loadSeparateExamQuestions(panelConfig?.separateQuestionFile);
  const questionsById = new Map([...bank, ...separateQuestions]
    .filter(question => question.moduleId === moduleId)
    .map(question => [question.id, question]));
  const target = params.get("mcq");
  if (target) {
    const question = questionsById.get(target);
    examStatus.textContent = question ? "" : "This question is no longer available.";
    if (question) {
      const render = question.showAsWritten || !question.options?.length ? renderWrittenQuestion : renderQuestion;
      examQuestions.replaceChildren(render(question, 0));
    }
    return;
  }
  const moduleQuestions = bank.filter(question => question.moduleId === moduleId);
  const hasTopicPractice = moduleQuestions.some(question => question.showInExamPractice || question.showAsWritten);
  const hasExamStages = moduleQuestions.some(question => question.examStages?.length);
  const showTopicsDirectly = !panelConfig?.stages && hasTopicPractice && !hasExamStages;
  let selectedExam = examButtons[0];

  function displayQuestions() {
    const showTopics = showTopicsDirectly || selectedExam === topicButton;
    examPriorityControl.hidden = showTopics;
    examTopics.hidden = true;
    examTopicBack.hidden = true;
    examTopicTitle.hidden = true;
    const configuredPanels = showTopics ? panelConfig?.topics : panelConfig?.stages?.[selectedExam.dataset.exam];
    const filterByPriority = !showTopics && highPriority.checked;

    function resolvePanel(panel) {
      return {
        ...panel,
        questions: panel.questionIds
          .map(id => questionsById.get(id))
          .filter(question => question && (!filterByPriority ||
            (panel.examBadge !== null && question.priority === "high")))
      };
    }

    function hasQuestions(panel) {
      return panel.questions.length || (!filterByPriority && panel.emptyMessage);
    }

    const panels = (configuredPanels ?? []).map(panel => {
      if (!panel.subpanels) return resolvePanel(panel);
      const subpanels = panel.subpanels.map(resolvePanel).filter(hasQuestions);
      const questions = [...new Set(subpanels.flatMap(subpanel => subpanel.questions))];
      return { ...panel, questions, subpanels };
    }).filter(hasQuestions);

    if (configuredPanels && !showTopics) {
      if (panels.length) {
        examStatus.textContent = "";
        displayTopicPanels(new Map(), panels);
      } else {
        examQuestions.replaceChildren();
        examStatus.textContent = "No matching questions for this exam.";
      }
      return;
    }

    const groups = new Map();
    const configuredTopicIds = new Set(panels.flatMap(panel => panel.questions.map(question => question.id)));
    for (const question of moduleQuestions) {
      if (showTopics) {
        if (configuredTopicIds.has(question.id)) continue;
        if (!question.showInExamPractice && !question.showAsWritten && !question.examStages?.length) continue;
      } else {
        if (!question.examStages?.includes(selectedExam.dataset.exam)) continue;
        if (highPriority.checked && question.priority !== "high") continue;
      }
      const topic = question.topic;
      if (!groups.has(topic)) groups.set(topic, []);
      groups.get(topic).push(question);
    }

    examQuestions.replaceChildren();
    if (groups.size === 0 && panels.length === 0) {
      const priority = filterByPriority ? "high-priority " : "";
      examStatus.textContent = showTopics ? "No questions for this module yet." :
        `No ${priority}${selectedExam.textContent.toLowerCase()} questions for this module yet.`;
      return;
    }

    examStatus.textContent = "";
    if (showTopics) {
      displayTopicPanels(groups, panels);
      return;
    }

    let index = 0;
    for (const [topic, questions] of groups) {
      examQuestions.append(createTopicSection(topic, questions, index));
      index += questions.length;
    }
  }

  if (showTopicsDirectly) {
    displayQuestions();
    return;
  }

  topicButton.hidden = !(panelConfig?.topics || hasTopicPractice);
  for (const button of examButtons) {
    button.addEventListener("click", () => {
      if (selectedExam === button) return;
      selectedExam.classList.remove("active");
      selectedExam.setAttribute("aria-pressed", "false");
      selectedExam = button;
      selectedExam.classList.add("active");
      selectedExam.setAttribute("aria-pressed", "true");
      displayQuestions();
    });
  }
  highPriority.addEventListener("change", displayQuestions);
  examControls.hidden = false;
  displayQuestions();
}

whenSignedIn(openExamPractice).catch(() => {
  examStatus.textContent = "Exam Practice could not be loaded.";
});
