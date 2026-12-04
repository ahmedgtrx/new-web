const libraryOptions = document.getElementById("library-options");
const libraryLectures = document.getElementById("library-lectures");
const libraryPath = document.getElementById("library-path");
const libraryBack = document.getElementById("library-back");
const libraryViewSwitch = document.getElementById("library-view-switch");
const semesterSelect = document.getElementById("library-semester");
const params = new URLSearchParams(location.search);
const returnId = params.get("from");
const requestedSemester = params.get("semester") ?? returnId?.split("-")[0];
const semester = isSupportedSemester(requestedSemester) ? requestedSemester : defaultSemester;
setNavigationSemester(semester);

let selectedSubject = null;
let selectedBranch = null;
let selectedModule = null;
let catalog = [];
let catalogSubjects = [];

function getGroups(lectures, field) {
  const groups = new Map();
  for (const lecture of lectures) {
    const group = lecture[field];
    groups.set(group.id, group);
  }
  return [...groups.values()].sort((first, second) => first.order - second.order);
}

function inSelectedModule(lecture) {
  return selectedModule === null || lecture.module?.id === selectedModule.id;
}

function getLectures(subjectId, branchId = null) {
  return catalog.filter(lecture => (
    inSelectedModule(lecture)
    && lecture.subjectId === subjectId
    && (branchId === null || lecture.branch === branchId)
  ));
}

function createLibraryOption(title, count, handleClick) {
  return createOptionButton(title, `${count} ${count === 1 ? "lecture" : "lectures"}`, handleClick);
}

function displayOptions(title, hasParent) {
  selectedSubject = null;
  selectedBranch = null;
  libraryPath.textContent = title;
  libraryBack.hidden = !hasParent;
  libraryOptions.hidden = false;
  libraryLectures.hidden = true;
  libraryOptions.textContent = "";
  libraryLectures.textContent = "";
}

function displayModules() {
  selectModule(null);
  displayOptions("Modules", false);

  for (const module of getGroups(catalog, "module")) {
    const count = catalog.filter(lecture => lecture.module.id === module.id).length;
    libraryOptions.append(createLibraryOption(module.title, count, () => openModule(module)));
  }
}

function selectModule(module) {
  selectedModule = module;
  libraryViewSwitch.hidden = module === null;
  // Back on the module list the switch has no module to link to, so drop the
  // old links instead of leaving the previous module's pair behind.
  if (module) {
    renderModuleViewSwitch(libraryViewSwitch, { semester, moduleId: module.id, active: "lectures" });
  } else {
    libraryViewSwitch.replaceChildren();
  }
}

function openModule(module) {
  selectModule(module);
  const subjects = getSubjects();
  if (subjects.length === 1) {
    openSubject(subjects[0]);
  } else {
    displaySubjects();
  }
}

function getSubjects() {
  if (!selectedModule && catalogSubjects.length > 0) {
    return catalogSubjects;
  }

  return getGroups(catalog.filter(inSelectedModule), "subject").map(subject =>
    catalogSubjects.find(definition => definition.id === subject.id) ?? subject
  );
}

function displaySubjects() {
  displayOptions(selectedModule?.title ?? "Subjects", selectedModule !== null);

  for (const subject of getSubjects()) {
    const count = getLectures(subject.id).length;
    const option = createLibraryOption(subject.title, count, () => openSubject(subject));

    libraryOptions.append(option);
  }
}

function openSubject(subject) {
  selectedSubject = subject;
  if (subject.branches) {
    displayBranches();
  } else {
    displayLectures();
  }
}

function displayBranches() {
  selectedBranch = null;
  libraryPath.textContent = selectedSubject.title;
  libraryBack.hidden = false;
  libraryOptions.hidden = false;
  libraryLectures.hidden = true;
  libraryOptions.textContent = "";
  libraryLectures.textContent = "";

  for (const branch of selectedSubject.branches) {
    const count = getLectures(selectedSubject.id, branch.id).length;
    const option = createLibraryOption(branch.title, count, () => {
      selectedBranch = branch;
      displayLectures();
    });

    libraryOptions.append(option);
  }
}

function displayLectures() {
  const branchTitle = selectedBranch ? ` / ${selectedBranch.title}` : "";
  const lectures = getLectures(selectedSubject.id, selectedBranch?.id ?? null)
    .sort((first, second) => first.order - second.order);

  let subjectPath = selectedSubject.title;
  if (selectedModule) {
    subjectPath = selectedModule.title;
    if (getSubjects().length > 1) {
      subjectPath += ` / ${selectedSubject.title}`;
    }
  }
  libraryPath.textContent = `${subjectPath}${branchTitle}`;
  libraryBack.hidden = false;
  libraryOptions.hidden = true;
  libraryLectures.hidden = false;
  libraryLectures.textContent = "";

  for (const lecture of lectures) {
    const lectureItem = document.createElement("li");
    const lectureLink = document.createElement("a");
    lectureItem.className = "library-lecture";
    lectureLink.href = `lecture.html?id=${encodeURIComponent(lecture.id)}`;
    lectureLink.textContent = lecture.title;
    lectureItem.append(lectureLink);
    libraryLectures.append(lectureItem);
  }
}

libraryBack.addEventListener("click", () => {
  if (selectedBranch) {
    displayBranches();
  } else if (selectedModule && (!selectedSubject || getSubjects().length === 1)) {
    displayModules();
  } else {
    displaySubjects();
  }
});

populateSemesterSelect(semesterSelect, semester);
semesterSelect.addEventListener("change", () => {
  location.href = `library.html?semester=${semesterSelect.value}`;
});

async function openLibrary() {
  libraryPath.textContent = "Loading library…";
  const data = await loadCatalog(semester);
  catalog = data.lectures;
  catalogSubjects = data.subjects ?? [];
  if (catalog.length === 0) {
    displayOptions("No lectures for this semester yet", false);
    return;
  }
  const returnLecture = catalog.find(lecture => lecture.id === returnId);
  const moduleId = params.get("module");
  const requestedModule = catalog.find(lecture => lecture.module?.id === moduleId)?.module;
  if (returnLecture) {
    selectModule(returnLecture.module ?? null);
    selectedSubject = getSubjects().find(subject => subject.id === returnLecture.subjectId);
    selectedBranch = selectedSubject.branches?.find(branch => branch.id === returnLecture.branch) ?? null;
    displayLectures();
  } else if (requestedModule) {
    openModule(requestedModule);
  } else if (catalog.some(lecture => lecture.module)) {
    displayModules();
  } else {
    displaySubjects();
  }
}

openLibrary().catch(() => {
  libraryPath.textContent = "Library could not be loaded.";
});
