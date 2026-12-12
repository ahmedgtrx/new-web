function rxAccountEmail() {
  return String(rxSession?.user.email ?? "").trim().toLowerCase();
}

async function rxIsSiteAdmin() {
  try {
    const { data, error } = await supabaseClient.rpc("is_site_admin");
    return !error && data === true;
  } catch { return false; }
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

function topicToRow(topic, semester) {
  return {
    id: topic.id,
    semester,
    kind: topic.kind === "clinical" ? "clinical" : "lecture",
    subject_id: topic.subjectId || null,
    lecture_id: topic.lectureId === topic.id ? null : topic.lectureId || null,
    title: String(topic.title ?? "").trim(),
    note: topic.note || null,
    sheet_url: topic.sheetUrl || null,
    sheet_label: topic.sheetLabel || null,
    audio_url: topic.audioUrl || null,
    telegram_url: topic.telegramUrl || null,
    position: Number.isFinite(topic.position) ? topic.position : 0,
    hidden: false,
    updated_at: new Date().toISOString()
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

function newsItemToRow(item, semester) {
  return {
    id: item.id,
    semester,
    title: String(item.title ?? "").trim(),
    body: item.body || null,
    link_url: item.linkUrl || null,
    link_label: item.linkLabel || null,
    position: Number.isFinite(item.position) ? item.position : 0,
    hidden: false,
    updated_at: new Date().toISOString()
  };
}

// Read only published fields. The marker distinguishes a deliberately empty
// feed from a semester whose initial import has never run.
async function loadNewsFromStore(semester) {
  const [topics, items, imports] = await Promise.all([
    supabaseClient.from("news_topics")
      .select("id, kind, subject_id, lecture_id, title, note, sheet_url, sheet_label, audio_url, telegram_url, position")
      .eq("semester", semester).eq("hidden", false).order("position").order("id"),
    supabaseClient.from("news_items")
      .select("id, title, body, link_url, link_label, position")
      .eq("semester", semester).eq("hidden", false).order("position").order("id"),
    supabaseClient.from("news_imports").select("semester").eq("semester", semester)
  ]);
  const missing = error => ["42P01", "PGRST205"].includes(error?.code);
  if (missing(topics.error) && missing(items.error)) return null;
  const error = topics.error || items.error || (!missing(imports.error) && imports.error);
  if (error) throw new Error("News could not be refreshed. Please try again.");
  return {
    imported: Boolean(imports.data?.length),
    legacy: missing(imports.error),
    topics: topics.data.map(topicFromRow),
    items: items.data.map(newsItemFromRow)
  };
}

async function seedNewsStore(data, semester) {
  const { error } = await supabaseClient.rpc("seed_news", {
    p_semester: semester,
    p_topics: data.topics.map((topic, position) => topicToRow({ ...topic, position }, semester)),
    p_items: data.items.map((item, position) => newsItemToRow({ ...item, position }, semester))
  });
  if (error) throw new Error("News import failed. Check the database setup and retry.");
}

async function saveNewsTopic(topic, semester) {
  const { error } = await supabaseClient
    .from("news_topics")
    .upsert(topicToRow(topic, semester), { onConflict: "id" });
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
  const { error } = await supabaseClient
    .from("news_items")
    .upsert(newsItemToRow(item, semester), { onConflict: "id" });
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
    .insert({ email: clean, added_by: rxAccountEmail() });
  if (error) {
    if (error.code === "23505") throw new Error("That email is already an admin.");
    throw new Error(`That email was not added: ${error.message}`);
  }
  return clean;
}

async function removeSiteAdmin(email) {
  const clean = String(email ?? "").trim().toLowerCase();
  if (clean === rxAccountEmail()) throw new Error("The owner cannot be removed.");
  const { error } = await supabaseClient
    .from("site_admins")
    .delete()
    .eq("email", clean);
  if (error) throw new Error(`That email was not removed: ${error.message}`);
}
