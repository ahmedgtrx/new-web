(() => {
  const params = new URLSearchParams(location.search);
  const semester = getSelectedSemester();
  const semesterSelect = document.getElementById("library-semester");
  const status = document.getElementById("library-status");
  const moduleList = document.getElementById("library-modules");
  const semesterProgress = document.getElementById("library-progress");
  const progressText = document.getElementById("library-progress-text");
  const progressBar = document.getElementById("library-progress-bar");
  const progressPercent = document.getElementById("library-percent");
  const quiz = document.getElementById("module-quiz");
  const completed = readLectureCompletion();
  try {
    Promise.resolve(syncLectureCompletionFromAccount())
      .then((fresh) => {
        if (!fresh) return;
        for (const id of fresh) completed.add(id);
        for (const checkbox of moduleList.querySelectorAll("input[data-lecture-id]")) {
          checkbox.checked = completed.has(checkbox.dataset.lectureId);
        }
        updateProgress();
      })
      .catch(() => {});
  } catch {
    // Account sync is optional; the library still renders from local completion.
  }
  const progressUpdates = [];
  let practiceRequest;

  populateSemesterSelect(semesterSelect, semester);
  semesterSelect.addEventListener("change", async () => {
    if (typeof setSemester === "function") await setSemester(semesterSelect.value);
    location.href = `library.html?semester=${semesterSelect.value}`;
  });

  function groupLectures(lectures, getGroup) {
    const groups = new Map();
    for (const lecture of lectures) {
      const group = getGroup(lecture);
      if (!groups.has(group.id)) groups.set(group.id, { ...group, lectures: [] });
      groups.get(group.id).lectures.push(lecture);
    }
    return [...groups.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }

  function countCompleted(lectures) {
    return lectures.filter(lecture => completed.has(lecture.id)).length;
  }

  function completionPercent(count, total) {
    return total ? Math.round(count / total * 100) : 0;
  }

  function recordProgress(lectures, write) {
    progressUpdates.push(() => write(countCompleted(lectures), lectures.length));
  }

  function updateProgress() {
    for (const update of progressUpdates) update();
  }

  function createDisclosure(title, count, groupName, description, withBar) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const heading = createTextElement("span", title);
    const counter = createTextElement("span", count);
    const copy = document.createElement("span");
    const content = document.createElement("div");
    if (groupName) details.name = groupName;
    heading.className = "outline-title";
    counter.className = "outline-count";
    copy.className = "outline-copy";
    content.className = "outline-content";
    copy.append(heading);
    if (description) copy.append(createTextElement("small", description));
    let bar = null;
    if (withBar) {
      // Each module carries its own bar, so the row says how far that module is
      // without opening it or doing the arithmetic from the overall number.
      bar = document.createElement("progress");
      bar.className = "outline-bar";
      bar.max = 1;
      bar.value = 0;
      bar.setAttribute("aria-hidden", "true");
      copy.append(bar);
    }
    summary.append(copy, counter);
    details.append(summary, content);
    return { details, content, counter, bar };
  }

  function createLectureList(lectures) {
    const list = document.createElement("ul");
    list.className = "outline-lectures";
    for (const lecture of [...lectures].sort((a, b) => a.order - b.order)) {
      const item = document.createElement("li");
      const link = createTextElement("a", lecture.title);
      link.href = `lecture.html?id=${encodeURIComponent(lecture.id)}&semester=${encodeURIComponent(semester)}`;
      item.append(createLectureCompletion(lecture.id, lecture.title, completed, updateProgress), link);
      list.append(item);
    }
    return list;
  }

  function createSubjectContent(subject, returnLecture) {
    const host = document.createElement("div");
    if (subject.branches?.length) {
      for (const branch of subject.branches) {
        const lectures = subject.lectures.filter(lecture => lecture.branch === branch.id);
        const branchRow = createDisclosure(branch.title, "", `branches-${subject.id}`);
        branchRow.details.open = lectures.some(lecture => lecture.id === returnLecture?.id);
        recordProgress(lectures, (count, total) => { branchRow.counter.textContent = `${count}/${total}`; });
        branchRow.content.append(createLectureList(lectures));
        host.append(branchRow.details);
      }
      const uncategorized = subject.lectures.filter(lecture => !subject.branches.some(branch => branch.id === lecture.branch));
      if (uncategorized.length) host.append(createLectureList(uncategorized));
    } else {
      host.append(createLectureList(subject.lectures));
    }
    return host;
  }

  function createSubject(subject, moduleId, returnLecture) {
    const row = createDisclosure(subject.title, "", `subjects-${moduleId}`);
    row.details.open = subject.lectures.some(lecture => lecture.id === returnLecture?.id);
    recordProgress(subject.lectures, (count, total) => { row.counter.textContent = `${count}/${total}`; });
    row.content.append(createSubjectContent(subject, returnLecture));
    return row.details;
  }

  function loadModuleQuestions() {
    if (!practiceRequest) {
      practiceRequest = loadPracticeQuestions(semester).catch(error => {
        practiceRequest = undefined;
        throw error;
      });
    }
    return practiceRequest;
  }

  function createModule(module, returnLecture) {
    const row = createDisclosure(module.title, "", "modules", `${module.subjects.length} ${module.subjects.length === 1 ? "subject" : "subjects"} · ${module.lectures.length} lectures`, true);
    row.details.className = "module-outline";
    recordProgress(module.lectures, (count, total) => {
      row.counter.textContent = `${completionPercent(count, total)}%`;
      row.bar.max = total || 1;
      row.bar.value = count;
      row.details.dataset.completed = String(count);
      row.details.dataset.total = String(total);
    });

    const switcher = document.createElement("div");
    switcher.className = "segmented-control module-switch";
    switcher.setAttribute("role", "group");
    switcher.setAttribute("aria-label", `${module.title} content`);
    const lecturesButton = createTextElement("button", `Lectures ${module.lectures.length}`);
    const practiceButton = createTextElement("button", "MCQs");
    for (const [button, icon] of [[lecturesButton, moduleViewIcons.lectures], [practiceButton, moduleViewIcons.examPractice]]) {
      button.type = "button";
      button.className = "segment-button";
      button.insertAdjacentHTML("afterbegin", icon);
      switcher.append(button);
    }

    const lecturesPanel = document.createElement("div");
    const practicePanel = document.createElement("div");
    practicePanel.className = "practice-setup";
    for (const subject of module.subjects) {
      // A module that holds one subject would only repeat its own name: put that
      // subject's contents on the module row instead of a second toggle.
      lecturesPanel.append(module.subjects.length === 1
        ? createSubjectContent(subject, returnLecture)
        : createSubject(subject, module.id, returnLecture));
    }
    row.content.append(switcher, lecturesPanel, practicePanel);

    let setupReady = false;
    const lectureIds = new Set(module.lectures.map(lecture => lecture.id));
    async function loadPractice() {
      if (setupReady) return;
      practicePanel.textContent = "Loading practice…";
      try {
        const bank = await loadModuleQuestions();
        if (setupReady) return;
        const records = bank.filter(question => question.moduleId
          ? question.moduleId === module.id
          : question.lectureIds?.some(id => lectureIds.has(id)));
        const questions = records.filter(isSessionQuestion);
        practiceButton.lastChild.textContent = `MCQs ${questions.length}`;
        const subjectByLecture = new Map(module.lectures.map(lecture => [
          lecture.id,
          lecture.subject ?? { id: lecture.subjectId, title: lecture.subjectTitle }
        ]));
        const groups = module.subjects.map(subject => ({
          id: subject.id,
          moduleId: module.id,
          title: subject.title,
          questions: questions.filter(question => (question.lectureIds ?? [])
            .some(id => subjectByLecture.get(id)?.id === subject.id))
        }));
        const placed = new Set(groups.flatMap(group => group.questions));
        const unplaced = questions.filter(question => !placed.has(question));
        if (unplaced.length) {
          groups.push({
            id: "unplaced",
            moduleId: module.id,
            // Sets are named from their own source files, so this panel is the
            // module's own name when it holds everything, and a neutral bucket
            // when the module also has subject panels.
            title: groups.some(group => group.questions.length) ? "Other questions" : module.title,
            subjectLabel: "",
            questions: unplaced
          });
        }
        for (const group of groups) group.collections = groupCollections(group.questions, group.subjectLabel ?? group.title, module.title);
        displayPracticeList(practicePanel, groups, module.title, quiz, {
          makeDisclosure: (title, count, name, description) => createDisclosure(title, count, name, description),
          onExit: () => {
            semesterProgress.hidden = moduleList.hidden = false;
            practiceButton.focus();
            if (history.state?.moduleQuiz) history.back();
          },
          onStart: () => {
            history.pushState({ moduleQuiz: true }, "", `?${new URLSearchParams({
              semester, module: module.id, view: "mcqs"
            })}#practice`);
            semesterProgress.hidden = moduleList.hidden = true;
          }
        });
        setupReady = true;
      } catch {
        practicePanel.textContent = "Practice could not be loaded.";
        const retry = createTextElement("button", "Retry");
        retry.type = "button";
        retry.className = "segment-button";
        retry.addEventListener("click", loadPractice);
        practicePanel.append(" ", retry);
      }
    }

    function selectView(view) {
      const practice = view === "mcqs";
      lecturesPanel.hidden = practice;
      practicePanel.hidden = !practice;
      for (const [button, active] of [[lecturesButton, !practice], [practiceButton, practice]]) {
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      }
      if (practice) loadPractice();
    }

    for (const [button, view] of [[lecturesButton, "lectures"], [practiceButton, "mcqs"]]) {
      button.addEventListener("click", () => {
        selectView(view);
        history.replaceState(null, "", `?${new URLSearchParams({ semester, module: module.id, view })}`);
      });
    }
    row.details.addEventListener("toggle", () => {
      if (row.details.open) loadPractice();
    });

    const requested = params.get("module") === module.id;
    row.details.open = requested || lectureIds.has(returnLecture?.id);
    selectView(requested && params.get("view") === "mcqs" ? "mcqs" : "lectures");
    return row.details;
  }

  async function openLibrary() {
    const catalog = await loadCatalog(semester);
    const { lectures } = catalog;
    if (!lectures.length) {
      status.textContent = `No lectures for Semester ${semester} yet.`;
      return;
    }

    const subjectById = new Map((catalog.subjects ?? []).map(subject => [subject.id, subject]));
    const getSubject = lecture => subjectById.get(lecture.subjectId) ?? lecture.subject;
    const groups = groupLectures(lectures, lecture => lecture.module ?? {
      ...getSubject(lecture),
      subjectFallback: true
    });
    const returnId = params.get("from");
    const returnLecture = lectures.find(lecture => lecture.id === (catalog.aliases?.[returnId] ?? returnId));

    recordProgress(lectures, (count, total) => {
      progressText.textContent = `${count} of ${total} lectures completed`;
      progressBar.max = total;
      progressBar.value = count;
      progressPercent.textContent = `${completionPercent(count, total)}%`;
    });
    for (const group of groups) {
      const subjects = groupLectures(group.lectures, getSubject);
      moduleList.append(createModule({ ...group, subjects }, returnLecture));
    }
    updateProgress();
    status.hidden = true;
    semesterProgress.hidden = moduleList.hidden = false;
  }

  openLibrary().catch(() => { status.textContent = "Library could not be loaded."; });

  window.addEventListener("popstate", () => {
    if (!history.state?.moduleQuiz && !quiz.hidden) quiz.querySelector("button").click();
  });

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    completed.clear();
    for (const id of readLectureCompletion()) completed.add(id);
    for (const checkbox of moduleList.querySelectorAll("input[data-lecture-id]")) {
      checkbox.checked = completed.has(checkbox.dataset.lectureId);
    }
    updateProgress();
  });
})();
