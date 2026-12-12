const newsHeading = document.getElementById("news-heading");
const newsStatus = document.getElementById("news-status");
const topicsList = document.getElementById("topics-list");
const topicFilter = document.getElementById("topic-filter");
const topicSearch = document.getElementById("topic-search");
const topicsCount = document.getElementById("topics-count");
const itemsList = document.getElementById("items-list");
const itemsCount = document.getElementById("items-count");
const KIND_LABELS = { lecture: "lectures", clinical: "clinical topics" };
// Subjects the reader left open come back open after a reload, a filter change
// or the admin's own re-render, so the list reads the way they left it.
const OPEN_SUBJECTS_KEY = "rxflow-news-open:";

let newsSemester = "";
let newsTopics = [];
let newsSubjects = [];
let newsKind = null;
let newsSearch = "";
let newsItemIds = [];
let newsProgress;
let lectureProgress;
let lectureIds;
let newsData;
let newsStatic;
let newsIsAdmin = false;
let needsImport = false;
let openSubjects = new Set();
let groupViews = [];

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

// A topic is ticked through the lecture it belongs to when that lecture is in
// this semester's catalog, and through its own id when it is not.
function topicCompletion(topic) {
  const linked = lectureIds.has(topic.lectureId);
  return {
    id: linked ? topic.lectureId : "topic:" + topic.id,
    store: linked ? lectureProgress : newsProgress
  };
}

function closeTopicMenus(keep) {
  for (const menu of topicsList.querySelectorAll(".topic-admin-menu")) {
    if (menu === keep) continue;
    menu.hidden = true;
    const toggle = menu.parentElement?.querySelector(".topic-admin-toggle");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
  }
}

document.addEventListener("click", (event) => {
  if (!event.target.closest?.(".topic-admin")) closeTopicMenus();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeTopicMenus();
});

// The row stays a single line for a student: only an admin ever gets the
// button, and the controls it opens are the same ones the admin module builds.
function createTopicAdminMenu(topic) {
  const host = document.createElement("div");
  const toggle = document.createElement("button");
  const menu = document.createElement("div");

  host.className = "topic-admin";
  toggle.type = "button";
  toggle.className = "topic-admin-toggle";
  toggle.textContent = "⋯";
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Edit or delete " + topic.title);
  menu.className = "topic-admin-menu";
  menu.hidden = true;
  menu.append(window.rxNewsAdmin.topicControls(topic));

  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const opening = menu.hidden;
    closeTopicMenus(menu);
    menu.hidden = !opening;
    toggle.setAttribute("aria-expanded", String(opening));
    if (!opening) return;
    // A row near the bottom of the list opens its menu upward, so the list's
    // own scroll area never cuts the menu off.
    const scroller = topicsList.closest(".topic-groups");
    if (!scroller) return;
    host.classList.remove("menu-up");
    if (host.getBoundingClientRect().bottom + menu.offsetHeight + 12 > scroller.getBoundingClientRect().bottom) {
      host.classList.add("menu-up");
    }
  });
  menu.addEventListener("click", () => {
    if (!menu.querySelector(".admin-form")) closeTopicMenus();
  });

  host.append(toggle, menu);
  return host;
}

function createTopicItem(topic) {
  const item = document.createElement("li");
  const row = document.createElement("div");
  const text = document.createElement("div");
  const label = document.createElement("label");
  const title = document.createElement("span");
  const note = document.createElement("p");
  const links = document.createElement("div");

  item.className = "news-topic";
  row.className = "news-topic-row";
  text.className = "news-topic-text";
  label.className = "news-entry-head news-topic-head";
  title.className = "topic-title";
  title.textContent = topic.title;
  const { id, store } = topicCompletion(topic);
  label.append(createLectureCompletion(id, topic.title, store), title);
  text.append(label);
  if (topic.note) {
    note.className = "topic-note";
    note.textContent = topic.note;
    text.append(note);
  }

  links.className = "topic-links";
  const sheetLabel = topic.sheetLabel || "Lecture";
  if (topic.sheetUrl) links.append(externalLink(topic.sheetUrl, sheetLabel, "topic-link"));
  if (topic.audioUrl) links.append(externalLink(topic.audioUrl, "Audio", "topic-link"));
  if (topic.telegramUrl) links.append(externalLink(topic.telegramUrl, "Telegram", "topic-link"));

  row.append(text);
  if (links.childElementCount) row.append(links);
  if (newsIsAdmin && window.rxNewsAdmin) row.append(createTopicAdminMenu(topic));
  item.append(row);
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

function matchesSearch(topic) {
  if (!newsSearch) return true;
  return String(topic.title ?? "").toLowerCase().includes(newsSearch);
}

// Every subject that still has a topic under the current filter, in the order
// the library lists its subjects. A subject left with nothing drops out whole.
function visibleGroups() {
  const shown = newsTopics.filter((topic) => (!newsKind || topic.kind === newsKind) && matchesSearch(topic));

  const order = newsSubjects.map((subject) => subject.id);
  for (const topic of shown) {
    if (!order.includes(topic.subjectId)) order.push(topic.subjectId);
  }

  return order
    .map((id) => ({
      id,
      title: newsSubjects.find((subject) => subject.id === id)?.title ?? "General",
      topics: shown.filter((topic) => topic.subjectId === id)
    }))
    .filter((group) => group.topics.length > 0);
}

function counterText(total, done) {
  const topics = `${total} topic${total === 1 ? "" : "s"}`;
  if (!done) return topics;
  if (done === total) return `${topics} · all done`;
  return `${topics} · ${done} done`;
}

function updateGroupCounters() {
  for (const view of groupViews) {
    const done = view.topics.filter((topic) => {
      const { id, store } = topicCompletion(topic);
      return store.ids.has(id);
    }).length;
    view.counter.textContent = counterText(view.topics.length, done);
  }
}

// The same anatomy the Library page gives a module: a name, a count and a
// chevron on a row that folds its contents away.
function createSubjectGroup(group) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  const copy = document.createElement("span");
  const heading = document.createElement("span");
  const counter = document.createElement("span");
  const content = document.createElement("div");
  const list = document.createElement("ul");

  details.className = "news-subject";
  details.dataset.subject = group.id;
  copy.className = "outline-copy";
  heading.className = "outline-title";
  heading.textContent = group.title;
  counter.className = "outline-count";
  content.className = "news-subject-content";
  list.className = "news-topic-list";
  copy.append(heading);
  summary.append(copy, counter);
  for (const topic of group.topics) list.append(createTopicItem(topic));
  content.append(list);
  details.append(summary, content);

  // A search opens what it found without writing that over the reader's own
  // choice of open subjects.
  details.open = Boolean(newsSearch) || openSubjects.has(group.id);
  details.addEventListener("toggle", () => {
    if (newsSearch) return;
    if (details.open) openSubjects.add(group.id);
    else openSubjects.delete(group.id);
    saveOpenSubjects();
  });
  return { details, counter, topics: group.topics };
}

function renderTopics() {
  const groups = visibleGroups();
  topicsList.textContent = "";
  groupViews = [];

  if (groups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty-message";
    empty.textContent = newsSearch
      ? `No topics match "${topicSearch.value.trim()}".`
      : newsKind
        ? `No ${KIND_LABELS[newsKind] ?? "topics"} yet.`
        : `No topics for Semester ${newsSemester} yet.`;
    topicsList.append(empty);
    topicsCount.textContent = "";
    return;
  }

  let shown = 0;
  for (const group of groups) {
    const view = createSubjectGroup(group);
    topicsList.append(view.details);
    groupViews.push(view);
    shown += group.topics.length;
  }
  updateGroupCounters();
  topicsCount.textContent = newsSearch
    ? `${shown} of ${newsTopics.length} topics`
    : `${shown} topic${shown === 1 ? "" : "s"}`;
}

function updateFilterCounts() {
  const counts = { lecture: 0, clinical: 0 };
  for (const topic of newsTopics) {
    if (!matchesSearch(topic)) continue;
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
  updateGroupCounters();
  updateNewsCount();
}

function openSubjectsKey() {
  return OPEN_SUBJECTS_KEY + newsSemester;
}

function loadOpenSubjects() {
  try {
    const saved = JSON.parse(localStorage.getItem(openSubjectsKey()) || "[]");
    return new Set(Array.isArray(saved) ? saved : []);
  } catch { return new Set(); }
}

function saveOpenSubjects() {
  try { localStorage.setItem(openSubjectsKey(), JSON.stringify([...openSubjects])); } catch {}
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

topicSearch.addEventListener("input", () => {
  newsSearch = topicSearch.value.trim().toLowerCase();
  updateFilterCounts();
  renderTopics();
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
  openSubjects = loadOpenSubjects();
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
