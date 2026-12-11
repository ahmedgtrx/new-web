// The News page: the topics covered so far, then the subject news a student
// ticks off. Both lists come from content/<semester>/news.js.
//
// A tick is kept in this browser first, so it shows up in the same frame as the
// click. When the account store exists (supabase/news-progress.sql), the same
// tick is saved there too and a tick made on another device shows up here.

const newsSemesterSelect = document.getElementById("news-semester");
const newsHeading = document.getElementById("news-heading");
const newsStatus = document.getElementById("news-status");
const topicsList = document.getElementById("topics-list");
const itemsList = document.getElementById("items-list");
const topicsCount = document.getElementById("topics-count");
const itemsCount = document.getElementById("items-count");
const newsDetails = document.getElementById("news-details");

const NEWS_TICK_PREFIX = "completed-news-";

let newsRequest = 0;
let newsSemester = "";
let newsItemIds = [];
let tickedNewsIds = new Set();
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
  const title = document.createElement("h3");
  const note = document.createElement("p");
  const links = document.createElement("div");

  item.className = "topic-item";
  title.className = "topic-title";
  title.textContent = topic.title;
  note.className = "topic-note";
  note.textContent = topic.note ?? "";
  links.className = "topic-links";

  if (topic.sheetUrl) links.append(externalLink(topic.sheetUrl, "Lecture", "topic-link"));
  if (topic.audioUrl) links.append(externalLink(topic.audioUrl, "Audio", "topic-link"));
  if (topic.telegramUrl) links.append(externalLink(topic.telegramUrl, "Telegram", "topic-link"));

  item.append(title, note, links);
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

  return item;
}

function displayNews(data) {
  const topics = data.topics ?? [];
  const items = data.items ?? [];

  topicsList.textContent = "";
  topicsCount.textContent = topics.length === 0 ? "" : `${topics.length} topics`;
  if (topics.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-message";
    empty.textContent = `No topics for Semester ${data.semester} yet.`;
    topicsList.append(empty);
  } else {
    for (const topic of topics) topicsList.append(createTopicItem(topic));
  }

  itemsList.textContent = "";
  newsItemIds = items.map((entry) => entry.id);
  if (items.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-message";
    empty.textContent = `No news for Semester ${data.semester} yet.`;
    itemsList.append(empty);
  } else {
    for (const entry of items) itemsList.append(createNewsItem(entry));
  }
  updateNewsCount();
}

async function openNews(semester) {
  const request = ++newsRequest;
  newsStatus.textContent = `Loading Semester ${semester} news…`;

  try {
    const data = await loadNewsData(semester);
    if (request !== newsRequest) {
      return;
    }

    newsSemester = semester;
    newsSemesterSelect.value = semester;
    newsHeading.textContent = `Semester ${semester} News`;
    history.replaceState(null, "", `?semester=${semester}`);
    setNavigationSemester(semester);

    tickedNewsIds = readCachedNewsTicks(semester);
    displayNews(data);

    const accountTicks = await readAccountNewsTicks(semester);
    if (request !== newsRequest) return;
    if (accountTicks) {
      for (const id of accountTicks) tickedNewsIds.add(id);
      cacheNewsTicks(semester, tickedNewsIds);
      displayNews(data);
    }
    newsStatus.textContent = "";
  } catch (error) {
    if (request === newsRequest) {
      newsStatus.textContent = error.message;
      topicsList.textContent = "";
      itemsList.textContent = "";
      itemsCount.textContent = "";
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

if (newsDetails) {
  // The count has to be readable before the list is opened, so the summary
  // carries it and the list starts closed.
  newsDetails.open = false;
}

openNews(initialNewsSemester);
