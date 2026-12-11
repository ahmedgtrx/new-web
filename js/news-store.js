// The account copy of the News page content: the topics the university has
// covered and the subject news list, so an admin's add, edit or delete reaches
// every visitor instead of only the browser it was made in.
//
// supabase/news-admin.sql creates the three tables and the rules. The rules are
// the real lock: the page can only hide buttons, the database decides who may
// write. Reading the content needs no special account, exactly like the static
// file it replaces.
//
// Until that SQL is run every call here fails quietly and the page keeps
// showing content/<semester>/news.js, so the site behaves as it did before.

const RX_OWNER_EMAIL = "01030469634ee@gmail.com";

async function rxWaitForSession() {
  if (typeof rxAuthReady !== "undefined") {
    try { await rxAuthReady; } catch { /* the page guard already redirected */ }
  }
  return typeof rxSession !== "undefined" && rxSession ? rxSession : null;
}

async function rxAccountEmail() {
  const session = await rxWaitForSession();
  return String(session?.user?.email ?? "").trim().toLowerCase();
}

// The one question the page asks before it shows any admin control. The owner
// is an admin without being on the list, which is decided in the database.
async function rxIsSiteAdmin() {
  const session = await rxWaitForSession();
  if (!session) return false;
  try {
    const { data, error } = await supabaseClient.rpc("is_site_admin");
    if (error) {
      console.warn("No admin check on this project yet:", error.message);
      return false;
    }
    return data === true;
  } catch (error) {
    console.warn("No admin check on this project yet:", error.message);
    return false;
  }
}

function topicFromRow(row) {
  return {
    id: row.id,
    kind: row.kind === "clinical" ? "clinical" : "lecture",
    subjectId: row.subject_id ?? "",
    lectureId: row.lecture_id ?? "",
    title: row.title ?? "",
    note: row.note ?? "",
    sheetUrl: row.sheet_url ?? "",
    sheetLabel: row.sheet_label ?? "",
    audioUrl: row.audio_url ?? "",
    telegramUrl: row.telegram_url ?? "",
    position: row.position ?? 0
  };
}

function topicToRow(topic, semester, email) {
  return {
    id: topic.id,
    semester,
    kind: topic.kind === "clinical" ? "clinical" : "lecture",
    subject_id: topic.subjectId || null,
    // The completion tick is keyed on the lecture id, so a topic always carries
    // one: its own id when the admin leaves the field empty.
    lecture_id: topic.lectureId || topic.id || null,
    title: String(topic.title ?? "").trim(),
    note: topic.note || null,
    sheet_url: topic.sheetUrl || null,
    sheet_label: topic.sheetLabel || null,
    audio_url: topic.audioUrl || null,
    telegram_url: topic.telegramUrl || null,
    position: Number.isFinite(topic.position) ? topic.position : 0,
    hidden: false,
    updated_at: new Date().toISOString(),
    updated_by: email || null
  };
}

function newsItemFromRow(row) {
  return {
    id: row.id,
    title: row.title ?? "",
    body: row.body ?? "",
    linkUrl: row.link_url ?? "",
    linkLabel: row.link_label ?? "",
    position: row.position ?? 0
  };
}

function newsItemToRow(item, semester, email) {
  return {
    id: item.id,
    semester,
    title: String(item.title ?? "").trim(),
    body: item.body || null,
    link_url: item.linkUrl || null,
    link_label: item.linkLabel || null,
    position: Number.isFinite(item.position) ? item.position : 0,
    hidden: false,
    updated_at: new Date().toISOString(),
    updated_by: email || null
  };
}

// The stored content for one semester, or null when there is no store yet.
// rowCount counts hidden rows too, so "the admin deleted everything" is not
// mistaken for "the tables have never been filled".
async function loadNewsFromStore(semester) {
  if (!(await rxWaitForSession())) return null;

  const [topics, items] = await Promise.all([
    supabaseClient
      .from("news_topics")
      .select("*")
      .eq("semester", semester)
      .order("position", { ascending: true }),
    supabaseClient
      .from("news_items")
      .select("*")
      .eq("semester", semester)
      .order("position", { ascending: true })
  ]);

  const failure = topics.error ?? items.error;
  if (failure) {
    console.warn("News content stays on the static file:", failure.message);
    return null;
  }

  const topicRows = topics.data ?? [];
  const itemRows = items.data ?? [];
  return {
    rowCount: topicRows.length + itemRows.length,
    topics: topicRows.filter((row) => !row.hidden).map(topicFromRow),
    items: itemRows.filter((row) => !row.hidden).map(newsItemFromRow)
  };
}

// The one-time copy of what the static file holds. Ignoring duplicates keeps a
// second load, or a second admin loading at the same moment, from writing over
// an edit that already landed.
async function seedNewsStore(data, semester) {
  const email = await rxAccountEmail();
  const topicRows = (data.topics ?? []).map((topic, index) =>
    topicToRow({ ...topic, position: index }, semester, email)
  );
  const itemRows = (data.items ?? []).map((item, index) =>
    newsItemToRow({ ...item, position: index }, semester, email)
  );

  if (topicRows.length > 0) {
    const { error } = await supabaseClient
      .from("news_topics")
      .upsert(topicRows, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  if (itemRows.length > 0) {
    const { error } = await supabaseClient
      .from("news_items")
      .upsert(itemRows, { onConflict: "id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
}

async function saveNewsTopic(topic, semester) {
  const email = await rxAccountEmail();
  const { error } = await supabaseClient
    .from("news_topics")
    .upsert(topicToRow(topic, semester, email), { onConflict: "id" });
  if (error) throw new Error(`The topic was not saved: ${error.message}`);
}

// A delete is a flag, not a lost row: the entry disappears from the page and
// can be put back from the table if it was a mistake.
async function hideNewsTopic(id) {
  const { error } = await supabaseClient
    .from("news_topics")
    .update({ hidden: true, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`The topic was not deleted: ${error.message}`);
}

async function saveNewsItem(item, semester) {
  const email = await rxAccountEmail();
  const { error } = await supabaseClient
    .from("news_items")
    .upsert(newsItemToRow(item, semester, email), { onConflict: "id" });
  if (error) throw new Error(`The news entry was not saved: ${error.message}`);
}

async function hideNewsItem(id) {
  const { error } = await supabaseClient
    .from("news_items")
    .update({ hidden: true, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`The news entry was not deleted: ${error.message}`);
}

async function listSiteAdmins() {
  const { data, error } = await supabaseClient
    .from("site_admins")
    .select("email, created_at")
    .order("email", { ascending: true });
  if (error) throw new Error(`The admin list could not be read: ${error.message}`);
  return data ?? [];
}

async function addSiteAdmin(email) {
  const clean = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new Error("That is not an email address.");
  }
  const { error } = await supabaseClient
    .from("site_admins")
    .insert({ email: clean, added_by: await rxAccountEmail() });
  if (error) {
    if (error.code === "23505") throw new Error("That email is already an admin.");
    throw new Error(`That email was not added: ${error.message}`);
  }
  return clean;
}

async function removeSiteAdmin(email) {
  const clean = String(email ?? "").trim().toLowerCase();
  if (clean === RX_OWNER_EMAIL) throw new Error("The owner cannot be removed.");
  const { error } = await supabaseClient
    .from("site_admins")
    .delete()
    .eq("email", clean);
  if (error) throw new Error(`That email was not removed: ${error.message}`);
}
