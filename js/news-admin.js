// The add, edit and delete controls on the News page.
//
// Nothing here runs for a visitor who is not on the admin list: they get the
// page the site already ships, with no extra markup. And nothing here is a
// security boundary either. The page can only hide buttons; the rules in
// supabase/news-admin.sql decide who may write, and they check the account's
// email in the database, not in the browser.

let adminWired = false;
let adminStatus = null;
let topicForm = null;
let itemForm = null;

function adminEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function adminButton(label, className, onClick) {
  const button = adminEl("button", className, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

function adminField(labelText, control) {
  const label = adminEl("label", "admin-field");
  label.append(adminEl("span", "admin-field-label", labelText), control);
  return label;
}

function adminInput(name, type = "text", placeholder = "") {
  const input = document.createElement("input");
  input.name = name;
  input.type = type;
  input.placeholder = placeholder;
  input.autocomplete = "off";
  return input;
}

function say(text, isError = false) {
  if (!adminStatus) return;
  adminStatus.textContent = text;
  adminStatus.classList.toggle("is-error", isError);
  adminStatus.hidden = !text;
}

// A form's own status line: "Saving...", then the reason it failed.
function formSay(form, text, isError = false) {
  const line = form.querySelector(".admin-form-status");
  if (!line) return;
  line.textContent = text;
  line.classList.toggle("is-error", isError);
}

function topicSubjects() {
  return window.rxNews?.subjects?.() ?? [];
}

function fillSubjectSelect(select, selectedId) {
  select.textContent = "";
  const subjects = topicSubjects();
  if (subjects.length === 0) {
    const option = new Option("No subjects loaded", "");
    select.append(option);
    return;
  }
  for (const subject of subjects) {
    const option = new Option(subject.title, subject.id);
    select.append(option);
  }
  select.value = selectedId && subjects.some((s) => s.id === selectedId)
    ? selectedId
    : subjects[0].id;
}

function nextPosition(list) {
  return list.reduce((max, entry) => Math.max(max, Number(entry.position) || 0), -1) + 1;
}

function newId(semester, prefix) {
  const stamp = Date.now().toString(36);
  const salt = Math.random().toString(36).slice(2, 6);
  return `${semester}-${prefix}-${stamp}${salt}`;
}

// ---- The topic form -------------------------------------------------------

function buildTopicForm() {
  const form = adminEl("form", "admin-form");
  form.id = "admin-topic-form";
  const id = adminInput("id", "hidden");
  const title = adminInput("title", "text", "Thyroid, part 1");
  title.required = true;
  const kind = document.createElement("select");
  kind.name = "kind";
  kind.append(new Option("Lecture", "lecture"), new Option("Clinical", "clinical"));
  const subject = document.createElement("select");
  subject.name = "subjectId";
  const lectureId = adminInput("lectureId", "text", "402-med402-2-012");
  const note = adminInput("note", "text", "Surgery · lecture 1 · lecture slides");
  const sheetLabel = adminInput("sheetLabel", "text", "Lecture");
  const sheetUrl = adminInput("sheetUrl", "url", "https://drive.google.com/...");
  const audioUrl = adminInput("audioUrl", "url", "https://drive.google.com/...");
  const telegramUrl = adminInput("telegramUrl", "url", "https://t.me/...");
  const heading = adminEl("h3", "admin-form-title", "New topic");
  const status = adminEl("p", "admin-form-status");
  status.setAttribute("role", "status");
  const save = adminEl("button", "primary-button", "Save topic");
  save.type = "submit";
  const cancel = adminButton("Cancel", "admin-button", () => closeTopicForm());

  form.append(
    id,
    heading,
    adminField("Title", title),
    adminField("Kind", kind),
    adminField("Subject", subject),
    adminField("Lecture id (the completion tick)", lectureId),
    adminField("Note", note),
    adminField("Sheet label", sheetLabel),
    adminField("Sheet URL", sheetUrl),
    adminField("Audio URL", audioUrl),
    adminField("Telegram URL", telegramUrl),
    adminEl("div", "admin-form-actions"),
    status
  );
  form.querySelector(".admin-form-actions").append(save, cancel);
  form.hidden = true;
  form.addEventListener("submit", submitTopicForm);
  return form;
}

function openTopicForm(topic) {
  if (!topicForm) return;
  topicForm.reset();
  topicForm.elements.id.value = topic?.id ?? "";
  topicForm.elements.title.value = topic?.title ?? "";
  topicForm.elements.kind.value = topic?.kind === "clinical" ? "clinical" : "lecture";
  fillSubjectSelect(topicForm.elements.subjectId, topic?.subjectId);
  topicForm.elements.lectureId.value = topic?.lectureId === topic?.id ? "" : topic?.lectureId ?? "";
  topicForm.elements.note.value = topic?.note ?? "";
  topicForm.elements.sheetLabel.value = topic?.sheetLabel ?? "";
  topicForm.elements.sheetUrl.value = topic?.sheetUrl ?? "";
  topicForm.elements.audioUrl.value = topic?.audioUrl ?? "";
  topicForm.elements.telegramUrl.value = topic?.telegramUrl ?? "";
  topicForm.dataset.position = String(topic?.position ?? "");
  topicForm.querySelector(".admin-form-title").textContent = topic ? "Edit topic" : "New topic";
  formSay(topicForm, "");
  topicForm.hidden = false;
  say("");
  topicForm.elements.title.focus();
  topicForm.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function closeTopicForm() {
  if (!topicForm) return;
  topicForm.hidden = true;
  formSay(topicForm, "");
}

async function submitTopicForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const title = form.elements.title.value.trim();
  if (!title) {
    formSay(form, "A topic needs a title.", true);
    return;
  }
  const semester = window.rxNews?.semester?.() ?? "";
  if (!topicSubjects().some(subject => subject.id === form.elements.subjectId.value)) {
    formSay(form, "Select a subject or General.", true);
    return;
  }
  const lecture = form.elements.lectureId.value.trim();
  if (lecture && !window.rxNews.hasLecture(lecture)) {
    formSay(form, "Choose a lecture ID from this semester or leave it blank.", true);
    return;
  }
  const existingId = form.elements.id.value;
  const position = form.dataset.position === "" || form.dataset.position === undefined
    ? nextPosition(window.rxNews?.topics?.() ?? [])
    : Number(form.dataset.position);

  const topic = {
    id: existingId || newId(semester, "admin"),
    kind: form.elements.kind.value,
    subjectId: form.elements.subjectId.value,
    lectureId: form.elements.lectureId.value.trim(),
    title,
    note: form.elements.note.value.trim(),
    sheetLabel: form.elements.sheetLabel.value.trim(),
    sheetUrl: form.elements.sheetUrl.value.trim(),
    audioUrl: form.elements.audioUrl.value.trim(),
    telegramUrl: form.elements.telegramUrl.value.trim(),
    position
  };

  const save = form.querySelector("button[type=submit]");
  save.disabled = true;
  formSay(form, "Saving...");
  try {
    await window.rxNews?.ensureStored?.();
    await saveNewsTopic(topic, semester);
    closeTopicForm();
    say("Topic saved.");
    await window.rxNews?.reload?.();
  } catch (error) {
    formSay(form, error.message, true);
  } finally {
    save.disabled = false;
  }
}

async function deleteTopic(topic) {
  if (!confirm(`Delete "${topic.title}" from the covered topics?`)) return;
  try {
    await window.rxNews.ensureStored();
    await hideNewsTopic(topic.id);
    say("Topic deleted.");
    await window.rxNews?.reload?.();
  } catch (error) {
    say(error.message, true);
  }
}

function topicControls(topic) {
  const row = adminEl("div", "admin-controls");
  row.append(
    adminButton("Edit", "admin-button", () => openTopicForm(topic)),
    adminButton("Delete", "admin-button admin-button-danger", () => deleteTopic(topic))
  );
  return row;
}

// ---- The subject news form ------------------------------------------------

function buildItemForm() {
  const form = adminEl("form", "admin-form");
  form.id = "admin-news-form";
  const id = adminInput("id", "hidden");
  const title = adminInput("title", "text", "Department books are on the Drive");
  title.required = true;
  const body = document.createElement("textarea");
  body.name = "body";
  body.rows = 3;
  body.placeholder = "One or two lines under the title.";
  const linkLabel = adminInput("linkLabel", "text", "Open the Drive");
  const linkUrl = adminInput("linkUrl", "url", "https://drive.google.com/...");
  const heading = adminEl("h3", "admin-form-title", "New news entry");
  const status = adminEl("p", "admin-form-status");
  status.setAttribute("role", "status");
  const save = adminEl("button", "primary-button", "Save news");
  save.type = "submit";
  const cancel = adminButton("Cancel", "admin-button", () => closeItemForm());

  form.append(
    id,
    heading,
    adminField("Title", title),
    adminField("Body", body),
    adminField("Link label", linkLabel),
    adminField("Link URL", linkUrl),
    adminEl("div", "admin-form-actions"),
    status
  );
  form.querySelector(".admin-form-actions").append(save, cancel);
  form.hidden = true;
  form.addEventListener("submit", submitItemForm);
  return form;
}

function openItemForm(entry) {
  if (!itemForm) return;
  const details = document.getElementById("news-details");
  if (details) details.open = true;
  itemForm.reset();
  itemForm.elements.id.value = entry?.id ?? "";
  itemForm.elements.title.value = entry?.title ?? "";
  itemForm.elements.body.value = entry?.body ?? "";
  itemForm.elements.linkLabel.value = entry?.linkLabel ?? "";
  itemForm.elements.linkUrl.value = entry?.linkUrl ?? "";
  itemForm.dataset.position = String(entry?.position ?? "");
  itemForm.querySelector(".admin-form-title").textContent = entry ? "Edit news entry" : "New news entry";
  formSay(itemForm, "");
  itemForm.hidden = false;
  say("");
  itemForm.elements.title.focus();
  itemForm.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function closeItemForm() {
  if (!itemForm) return;
  itemForm.hidden = true;
  formSay(itemForm, "");
}

async function submitItemForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const title = form.elements.title.value.trim();
  if (!title) {
    formSay(form, "A news entry needs a title.", true);
    return;
  }
  const semester = window.rxNews?.semester?.() ?? "";
  const existingId = form.elements.id.value;
  const position = form.dataset.position === "" || form.dataset.position === undefined
    ? nextPosition(window.rxNews?.items?.() ?? [])
    : Number(form.dataset.position);

  const entry = {
    id: existingId || newId(semester, "news"),
    title,
    body: form.elements.body.value.trim(),
    linkLabel: form.elements.linkLabel.value.trim(),
    linkUrl: form.elements.linkUrl.value.trim(),
    position
  };

  const save = form.querySelector("button[type=submit]");
  save.disabled = true;
  formSay(form, "Saving...");
  try {
    await window.rxNews?.ensureStored?.();
    await saveNewsItem(entry, semester);
    closeItemForm();
    say("News saved.");
    await window.rxNews?.reload?.();
  } catch (error) {
    formSay(form, error.message, true);
  } finally {
    save.disabled = false;
  }
}

async function deleteItem(entry) {
  if (!confirm(`Delete "${entry.title}" from the news list?`)) return;
  try {
    await window.rxNews.ensureStored();
    await hideNewsItem(entry.id);
    say("News deleted.");
    await window.rxNews?.reload?.();
  } catch (error) {
    say(error.message, true);
  }
}

function itemControls(entry) {
  const row = adminEl("div", "admin-controls");
  row.append(
    adminButton("Edit", "admin-button", () => openItemForm(entry)),
    adminButton("Delete", "admin-button admin-button-danger", () => deleteItem(entry))
  );
  return row;
}

// ---- The owner's admin list ----------------------------------------------

async function refreshAdmins(panel) {
  const list = panel.querySelector(".admin-list");
  const status = panel.querySelector(".admin-form-status");
  try {
    const admins = await listSiteAdmins();
    list.textContent = "";
    for (const row of admins) {
      const item = adminEl("li", "admin-row");
      item.append(adminEl("span", "admin-email", row.email));
      if (row.email === rxAccountEmail()) {
        item.append(adminEl("span", "admin-owner-tag", "Owner"));
      } else {
        item.append(
          adminButton("Remove", "admin-button admin-button-danger", async () => {
            if (!confirm(`Remove ${row.email} from the admins?`)) return;
            try {
              await removeSiteAdmin(row.email);
              await refreshAdmins(panel);
              say("Admin removed.");
            } catch (error) {
              say(error.message, true);
            }
          })
        );
      }
      list.append(item);
    }
    const count = panel.querySelector(".news-count");
    if (count) count.textContent = `${admins.length}`;
    if (status) status.textContent = "";
  } catch (error) {
    if (status) {
      status.textContent = error.message;
      status.classList.add("is-error");
    }
  }
}

function buildAdminsPanel() {
  const main = document.getElementById("main");
  if (!main) return;

  const panel = adminEl("section", "rx-panel news-panel admin-panel");
  panel.setAttribute("aria-labelledby", "admins-heading");
  const details = adminEl("details", "news-details");
  const summary = adminEl("summary", "news-summary");
  const heading = adminEl("h2", "", "Admins");
  heading.id = "admins-heading";
  const count = adminEl("span", "news-count");
  summary.append(heading, count);

  const hint = adminEl("p", "admin-hint", "Only these Google accounts can add, edit or delete news. The owner is always an admin and cannot be removed.");
  const list = adminEl("ul", "admin-list");

  const form = adminEl("form", "admin-add-form");
  const email = adminInput("email", "email", "name@gmail.com");
  email.required = true;
  email.setAttribute("aria-label", "New admin email");
  const add = adminEl("button", "primary-button", "Add admin");
  add.type = "submit";
  const status = adminEl("p", "admin-form-status");
  status.setAttribute("role", "status");
  form.append(email, add, status);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    add.disabled = true;
    status.textContent = "Saving...";
    status.classList.remove("is-error");
    try {
      const clean = await addSiteAdmin(email.value);
      email.value = "";
      await refreshAdmins(panel);
      say(`${clean} can now add and edit news.`);
    } catch (error) {
      status.textContent = error.message;
      status.classList.add("is-error");
    } finally {
      add.disabled = false;
    }
  });

  details.append(summary, hint, list, form);
  panel.append(details);
  main.append(panel);
  details.open = false;
  void refreshAdmins(panel);
}

// ---- Wiring ---------------------------------------------------------------

async function init() {
  if (adminWired) return;
  adminWired = true;

  const main = document.getElementById("main");
  if (main) {
    adminStatus = adminEl("p", "admin-status");
    adminStatus.id = "admin-status";
    adminStatus.setAttribute("role", "status");
    adminStatus.hidden = true;
    const toolbar = main.querySelector(".news-toolbar");
    if (toolbar) toolbar.after(adminStatus);
    else main.prepend(adminStatus);
  }

  const topicsHeading = document.getElementById("topics-heading");
  const topicsPanel = topicsHeading?.closest(".news-panel");
  if (topicsPanel) {
    topicForm = buildTopicForm();
    const addTopic = adminButton("Add topic", "admin-button", () => openTopicForm(null));
    addTopic.id = "admin-add-topic";
    topicsPanel.querySelector(".panel-heading")?.append(addTopic);
    document.getElementById("topics-list")?.before(topicForm);
  }

  const itemsList = document.getElementById("items-list");
  if (itemsList) {
    itemForm = buildItemForm();
    const addItem = adminButton("Add news", "admin-button", () => openItemForm(null));
    addItem.id = "admin-add-news";
    addItem.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    document.querySelector(".news-summary")?.append(addItem);
    itemsList.before(itemForm);
  }

  if (await rxOwnerReady) buildAdminsPanel();
}

window.rxNewsAdmin = {
  init,
  topicControls,
  itemControls
};
