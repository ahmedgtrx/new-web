// The News page: the topics covered so far, grouped by subject, then the
// subject news a student ticks off.
//
// Both lists come from the account store (js/news-store.js) when it has rows,
// and from content/<semester>/news.js otherwise, which is also the fallback
// when the store is not installed at all. An admin's add, edit and delete go
// to the store, so everyone sees the change.
//
// A tick is kept in this browser first, so it shows up in the same frame as the
// click. When the account store exists (supabase/news-progress.sql), the same
// tick is saved there too and a tick made on another device shows up here.

const newsSemesterSelect = document.getElementById("news-semester");
const newsHeading = document.getElementById("news-heading");
const newsStatus = document.getElementById("news-status");
const topicsList = document.getElementById("topics-list");
const topicFilter = document.getElementById("topic-filter");
const topicsCount = document.getElementById("topics-count");
const itemsList = document.getElementById("items-list");
const itemsCount = document.getElementById("items-count");
const newsDetails = document.getElementById("news-details");

const NEWS_TICK_PREFIX = "completed-news-";
const KIND_LABELS = { lecture: "lectures", clinical: "clinical topics" };

let newsRequest = 0;
let newsSemester = "";
let newsTopics = [];
let newsSubjects = [];
let newsKind = null;
let newsItemIds = [];
let tickedNewsIds = new Set();
// The topics are the library's lectures, so their ticks live in the same store
// the lecture page writes: localStorage "rxflow-lectures", one array of ids,
// mirrored to lecture_progress for the account.
let lectureCompleted = new Set();
let newsData = null;
let newsStatic = null;
let newsIsAdmin = false;
// null: not asked yet. false: this account has no news store, keep ticks local.
let newsAccountStore = null;

function newsTickKey(semester) {
  return `${NEWS_TICK_PREFIX}${semester}`;
}

function readCachedNewsTicks(semester) {
  const ids = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(newsTickKey(semester))) ?? []) ids.add(id);
  } catch {
    // No cached copy for this semester.
  }
  return ids;
}

function cacheNewsTicks(semester, ids) {
  try {
    localStorage.setItem(newsTickKey(semester), JSON.stringify([...ids]));
  } catch {
    // The page still works when browser storage is unavailable.
  }
}

async function waitForAccount() {
  if (typeof rxAuthReady !== "undefined") {
    try { await rxAuthReady; } catch { /* the guard already redirected */ }
  }
  return typeof rxSession !== "undefined" && rxSession ? rxSession.user.id : null;
}

// The account's ticks, or null when there is no account or no store yet.
async function readAccountNewsTicks(semester) {
  const userId = await waitForAccount();
  if (!userId || newsAccountStore === false) return null;

  const { data, error } = await supabaseClient
    .from("news_progress")
    .select("news_id")
    .eq("user_id", userId)
    .eq("semester", semester);
  if (error) {
    // Until the table is created, ticks live in this browser only.
    if (newsAccountStore === null) console.warn("News ticks stay in this browser:", error.message);
    newsAccountStore = false;
    return null;
  }
  newsAccountStore = true;
  return new Set((data ?? []).map((row) => row.news_id));
}

// The lecture page's own sync, once the session is known.
async function syncLectureTicksFromAccount() {
  if (typeof syncLectureCompletionFromAccount !== "function") return null;
  await waitForAccount();
  return syncLectureCompletionFromAccount();
}

async function saveAccountNewsTick(id, ticked) {
  const userId = await waitForAccount();
  if (!userId || newsAccountStore !== true) return;

  const query = ticked
    ? supabaseClient.from("news_progress").upsert(
        { user_id: userId, news_id: id, semester: newsSemester },
        { onConflict: "user_id,news_id", ignoreDuplicates: true }
      )
    : supabaseClient.from("news_progress").delete().eq("user_id", userId).eq("news_id", id);

  const { error } = await query;
  if (error) console.warn("Could not save that tick to the account:", error.message);
}

function updateNewsCount() {
  if (newsItemIds.length === 0) {
    itemsCount.textContent = "";
    itemsCount.classList.remove("is-complete");
    return;
  }
  const done = newsItemIds.filter((id) => tickedNewsIds.has(id)).length;
  const complete = done === newsItemIds.length;
  itemsCount.textContent = complete ? "Complete" : `${done}/${newsItemIds.length}`;
  itemsCount.classList.toggle("is-complete", complete);
}

function externalLink(url, label, className) {
  const link = document.createElement("a");
  link.className = className;
  link.href = url;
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
  label.append(createLectureCompletion(topic.lectureId, topic.title, lectureCompleted), title);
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
  checkbox.checked = tickedNewsIds.has(entry.id);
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
    if (checkbox.checked) tickedNewsIds.add(entry.id);
    else tickedNewsIds.delete(entry.id);
    cacheNewsTicks(newsSemester, tickedNewsIds);
    updateNewsCount();
    void saveAccountNewsTick(entry.id, checkbox.checked);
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
      title: newsSubjects.find((subject) => subject.id === id)?.title ?? "",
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

// The account copy wins when it has anything in it. The static file is what
// the page shows until then, and stays the answer when there is no store. An
// admin's first visit copies the static file in, once.
async function resolveNewsData(semester, staticData) {
  newsStatic = staticData;
  if (typeof loadNewsFromStore !== "function") return staticData;

  let stored = await loadNewsFromStore(semester);
  if (!stored) return staticData;

  if (stored.rowCount === 0 && newsIsAdmin && window.rxNewsAdmin?.seed) {
    try {
      await window.rxNewsAdmin.seed(staticData, semester);
      stored = await loadNewsFromStore(semester);
    } catch (error) {
      console.warn("The static news was not copied to the account:", error.message);
    }
  }
  if (!stored || stored.rowCount === 0) return staticData;

  return {
    semester,
    subjects: staticData.subjects ?? [],
    topics: stored.topics,
    items: stored.items
  };
}

async function openNews(semester) {
  const request = ++newsRequest;
  newsStatus.textContent = `Loading Semester ${semester} news…`;

  try {
    const staticData = await loadNewsData(semester);
    if (request !== newsRequest) {
      return;
    }

    const data = await resolveNewsData(semester, staticData);
    if (request !== newsRequest) {
      return;
    }

    newsSemester = semester;
    newsSemesterSelect.value = semester;
    newsHeading.textContent = `Semester ${semester} News`;
    history.replaceState(null, "", `?semester=${semester}`);
    setNavigationSemester(semester);

    tickedNewsIds = readCachedNewsTicks(semester);
    lectureCompleted = readLectureCompletion();
    displayNews(data);

    const [accountTicks, lectureTicks] = await Promise.all([
      readAccountNewsTicks(semester),
      syncLectureTicksFromAccount()
    ]);
    if (request !== newsRequest) return;
    if (accountTicks) {
      for (const id of accountTicks) tickedNewsIds.add(id);
      cacheNewsTicks(semester, tickedNewsIds);
      displayNews(data);
    }
    if (lectureTicks) {
      lectureCompleted = lectureTicks;
      renderTopics();
    }
    newsStatus.textContent = "";
  } catch (error) {
    if (request === newsRequest) {
      newsStatus.textContent = error.message;
      topicsList.textContent = "";
      itemsList.textContent = "";
      itemsCount.textContent = "";
      topicsCount.textContent = "";
    }
  }
}

const initialNewsSemester = getSelectedSemester();
populateSemesterSelect(newsSemesterSelect, initialNewsSemester);
newsSemesterSelect.addEventListener("change", () => {
  openNews(newsSemesterSelect.value);
});

window.addEventListener("semesterchange", (event) => {
  openNews(event.detail.semester);
});

topicFilter.addEventListener("click", (event) => {
  const button = event.target.closest("[data-kind]");
  if (button) setKind(button.dataset.kind);
});

if (newsDetails) {
  // The count has to be readable before the list is opened, so the summary
  // carries it and the list starts closed.
  newsDetails.open = false;
}

// The page is the same page for everyone; the only difference for an admin is
// the add, edit and delete controls. Whether this account gets them is decided
// by the database (supabase/news-admin.sql), not by anything in this file.
window.rxNews = {
  reload: () => openNews(newsSemester || initialNewsSemester),
  // The store is filled before the first edit lands, so an edit can never be
  // the only row in a table that was never seeded.
  ensureStored: async () => {
    if (!newsIsAdmin || !window.rxNewsAdmin?.seed || !newsStatic) return;
    const stored = typeof loadNewsFromStore === "function" ? await loadNewsFromStore(newsSemester) : null;
    if (stored && stored.rowCount > 0) return;
    await window.rxNewsAdmin.seed(newsStatic, newsSemester);
  },
  semester: () => newsSemester || initialNewsSemester,
  subjects: () => newsSubjects,
  topics: () => newsTopics,
  items: () => newsData?.items ?? [],
  isAdmin: () => newsIsAdmin
};

function startNews() {
  const answer = window.rxNewsAdminReady ?? Promise.resolve(false);
  let drawn = false;

  const draw = (isAdmin) => {
    if (drawn) {
      // A late yes after the page already drew as a visitor: add the controls
      // and redraw, so the admin is not left without them.
      if (isAdmin === true && !newsIsAdmin) {
        newsIsAdmin = true;
        window.rxNewsAdmin?.init?.();
        openNews(newsSemester || initialNewsSemester);
      }
      return;
    }
    drawn = true;
    newsIsAdmin = isAdmin === true;
    if (newsIsAdmin) window.rxNewsAdmin?.init?.();
    openNews(initialNewsSemester);
  };

  answer.then(draw);
  // One round trip must not hold the page: draw as a visitor after three
  // seconds and upgrade if the answer lands later.
  Promise.race([
    answer,
    new Promise((resolve) => setTimeout(() => resolve(false), 3000))
  ]).then(draw);
}

startNews();
