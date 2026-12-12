const newsHeading = document.getElementById("news-heading");
const newsStatus = document.getElementById("news-status");
const topicsList = document.getElementById("topics-list");
const topicFilter = document.getElementById("topic-filter");
const topicsCount = document.getElementById("topics-count");
const itemsList = document.getElementById("items-list");
const itemsCount = document.getElementById("items-count");
const KIND_LABELS = { lecture: "lectures", clinical: "clinical topics" };

let newsSemester = "";
let newsTopics = [];
let newsSubjects = [];
let newsKind = null;
let newsItemIds = [];
let newsProgress;
let lectureProgress;
let lectureIds;
let newsData;
let newsStatic;
let newsIsAdmin = false;
let needsImport = false;

function updateNewsCount() {
  if (newsItemIds.length === 0) {
    itemsCount.textContent = "";
    itemsCount.classList.remove("is-complete");
    return;
  }
  const done = newsItemIds.filter((id) => newsProgress.ids.has(id)).length;
  const complete = done === newsItemIds.length;
  itemsCount.textContent = complete ? "Complete" : `${done}/${newsItemIds.length}`;
  itemsCount.classList.toggle("is-complete", complete);
}

function externalLink(url, label, className) {
  const link = document.createElement("a");
  link.className = className;
  try {
    const target = new URL(url);
    if (target.protocol !== "https:") return document.createTextNode(label);
    link.href = target.href;
  } catch { return document.createTextNode(label); }
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = label;
  return link;
}

function createTopicItem(topic) {
  const item = document.createElement("li");
  const label = document.createElement("label");
  const title = document.createElement("span");
  const note = document.createElement("p");
  const links = document.createElement("div");

  item.className = "topic-item";
  label.className = "news-entry-head";
  title.className = "topic-title";
  title.textContent = topic.title;
  const linked = lectureIds.has(topic.lectureId);
  const id = linked ? topic.lectureId : "topic:" + topic.id;
  label.append(createLectureCompletion(id, topic.title, linked ? lectureProgress : newsProgress), title);
  note.className = "topic-note";
  note.textContent = topic.note ?? "";
  links.className = "topic-links";

  const sheetLabel = topic.sheetLabel || "Lecture";
  if (topic.sheetUrl) links.append(externalLink(topic.sheetUrl, sheetLabel, "topic-link"));
  if (topic.audioUrl) links.append(externalLink(topic.audioUrl, "Audio", "topic-link"));
  if (topic.telegramUrl) links.append(externalLink(topic.telegramUrl, "Telegram", "topic-link"));

  item.append(label, note, links);
  if (newsIsAdmin && window.rxNewsAdmin) item.append(window.rxNewsAdmin.topicControls(topic));
  return item;
}

function createNewsItem(entry) {
  const item = document.createElement("li");
  const label = document.createElement("label");
  const checkbox = document.createElement("input");
  const title = document.createElement("span");

  item.className = "news-entry";
  label.className = "news-entry-head";
  checkbox.type = "checkbox";
  checkbox.checked = newsProgress.ids.has(entry.id);
  checkbox.dataset.newsId = entry.id;
  title.className = "news-entry-title";
  title.textContent = entry.title;
  label.append(checkbox, title);
  item.append(label);

  if (entry.body) {
    const body = document.createElement("p");
    body.className = "news-entry-body";
    body.textContent = entry.body;
    item.append(body);
  }
  if (entry.linkUrl) {
    item.append(externalLink(entry.linkUrl, entry.linkLabel ?? "Open", "news-entry-link"));
  }

  checkbox.addEventListener("change", () => {
    newsProgress.set(entry.id, checkbox.checked);
  });

  if (newsIsAdmin && window.rxNewsAdmin) item.append(window.rxNewsAdmin.itemControls(entry));
  return item;
}

// Every subject that still has a topic under the current filter, in the order
// the library lists its subjects. A subject left with nothing drops out whole.
function visibleGroups() {
  const shown = newsKind
    ? newsTopics.filter((topic) => topic.kind === newsKind)
    : newsTopics;

  const order = newsSubjects.map((subject) => subject.id);
  for (const topic of shown) {
    if (!order.includes(topic.subjectId)) order.push(topic.subjectId);
  }

  return order
    .map((id) => ({
      title: newsSubjects.find((subject) => subject.id === id)?.title ?? "General",
      topics: shown.filter((topic) => topic.subjectId === id)
    }))
    .filter((group) => group.topics.length > 0);
}

function renderTopics() {
  const groups = visibleGroups();
  topicsList.textContent = "";

  if (groups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    empty.textContent = newsKind
      ? `No ${KIND_LABELS[newsKind] ?? "topics"} yet.`
      : `No topics for Semester ${newsSemester} yet.`;
    topicsList.append(empty);
    topicsCount.textContent = "";
    return;
  }

  let shown = 0;
  for (const group of groups) {
    const section = document.createElement("section");
    const heading = document.createElement("h3");
    const list = document.createElement("ul");

    section.className = "topic-group";
    heading.className = "topic-group-title";
    heading.textContent = group.title;
    list.className = "topic-group-list";
    for (const topic of group.topics) list.append(createTopicItem(topic));
    shown += group.topics.length;

    section.append(heading, list);
    topicsList.append(section);
  }
  topicsCount.textContent = `${shown} topic${shown === 1 ? "" : "s"}`;
}

function updateFilterCounts() {
  const counts = { lecture: 0, clinical: 0 };
  for (const topic of newsTopics) {
    if (topic.kind === "lecture" || topic.kind === "clinical") counts[topic.kind] += 1;
  }
  for (const counter of topicFilter.querySelectorAll("[data-count]")) {
    counter.textContent = counts[counter.dataset.count] ?? 0;
  }
}

// Two buttons, neither pressed by default: the list then shows every subject.
// Pressing the pressed button again goes back to that default.
function setKind(kind) {
  newsKind = newsKind === kind ? null : kind;
  for (const button of topicFilter.querySelectorAll("[data-kind]")) {
    const active = button.dataset.kind === newsKind;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  }
  renderTopics();
}

function displayNews(data) {
  newsData = data;
  newsTopics = data.topics ?? [];
  newsSubjects = data.subjects ?? [];
  newsItemIds = (data.items ?? []).map((entry) => entry.id);

  updateFilterCounts();
  renderTopics();

  itemsList.textContent = "";
  if ((data.items ?? []).length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-message";
    empty.textContent = `No news for Semester ${data.semester} yet.`;
    itemsList.append(empty);
  } else {
    for (const entry of data.items) itemsList.append(createNewsItem(entry));
  }
  updateNewsCount();
}


function refreshNewsChecks() {
  for (const checkbox of itemsList.querySelectorAll("input[data-news-id]")) {
    checkbox.checked = newsProgress.ids.has(checkbox.dataset.newsId);
  }
  for (const checkbox of topicsList.querySelectorAll("input[data-lecture-id]")) {
    const id = checkbox.dataset.lectureId;
    checkbox.checked = (id.startsWith("topic:") ? newsProgress : lectureProgress).ids.has(id);
  }
  updateNewsCount();
}

async function ensureStored() {
  if (!needsImport) return;
  await seedNewsStore(newsStatic, newsSemester);
  needsImport = false;
}

async function openNews() {
  newsStatus.textContent = "Loading news…";
  try {
    const stored = await loadNewsFromStore(newsSemester);
    const populated = stored && (stored.topics.length || stored.items.length);
    const useStatic = !stored || (!stored.imported && !populated);
    needsImport = Boolean(stored && !stored.imported && !(stored.legacy && populated));
    const source = useStatic ? newsStatic : stored;
    displayNews({ ...source, semester: newsSemester, subjects: newsSubjects });
    newsStatus.textContent = useStatic ? "Showing the original semester bulletin." : "";
    if (newsIsAdmin && stored) {
      await window.rxNewsAdmin.init();
      if (needsImport && (newsStatic.items.length || newsStatic.topics.length)) {
        const importButton = adminButton("Import missing bulletin entries", "admin-button", async () => {
          importButton.disabled = true;
          try {
            await ensureStored();
            await openNews();
          } catch (error) {
            importButton.disabled = false;
            say(error.message, true);
          }
        });
        newsStatus.append(" ", importButton);
      }
    }
  } catch (error) {
    newsStatus.textContent = "Could not refresh news. ";
    newsStatus.append(adminButton("Retry", "admin-button", openNews));
  }
}

topicFilter.addEventListener("click", (event) => {
  const button = event.target.closest("[data-kind]");
  if (button) setKind(button.dataset.kind);
});

window.rxNews = {
  reload: openNews,
  ensureStored,
  semester: () => newsSemester,
  subjects: () => newsSubjects,
  hasLecture: id => lectureIds.has(id),
  topics: () => newsTopics,
  items: () => newsData?.items ?? []
};

whenSignedIn(async () => {
  newsSemester = getSelectedSemester();
  newsHeading.textContent = "Semester " + newsSemester + " News";
  const [catalog, bulletin, admin] = await Promise.all([
    loadCatalog(newsSemester),
    loadSemesterData(newsSemester, "news", "newsDataBySemester", "News"),
    rxIsSiteAdmin()
  ]);
  newsIsAdmin = admin;
  newsStatic = bulletin;
  lectureIds = new Set(catalog.lectures.map(lecture => lecture.id));
  const subjects = new Map((catalog.subjects ?? []).map(subject => [subject.id, subject]));
  for (const lecture of catalog.lectures) {
    if (!subjects.has(lecture.subjectId)) subjects.set(lecture.subjectId, {
      id: lecture.subjectId, title: lecture.subjectTitle
    });
  }
  newsSubjects = [...subjects.values(), { id: "general", title: "General" }];
  newsProgress = progressStore("news", newsSemester);
  lectureProgress = progressStore("lecture", newsSemester);
  for (const store of [newsProgress, lectureProgress]) store.subscribe(refreshNewsChecks);
  await Promise.all([openNews(), newsProgress.refresh(), lectureProgress.refresh()]);
}).catch(() => showRetry("Could not load semester news."));
