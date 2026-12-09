async function loadCatalog(semester, { fresh = false } = {}) {
  const source = `content/${semester}/catalog.js`;
  await loadScript(fresh ? `${source}?v=${Date.now()}` : source);
  const catalog = window.libraryCatalog;
  if (catalog?.semester !== semester || !Array.isArray(catalog.lectures)) {
    throw new Error(`Library catalog for Semester ${semester} is invalid.`);
  }
  return catalog;
}

function readLectureCompletion() {
  try {
    return new Set(JSON.parse(localStorage.getItem("rxflow-lectures")) ?? []);
  } catch {
    return new Set();
  }
}

function saveLectureCompletion(completed) {
  try {
    localStorage.setItem("rxflow-lectures", JSON.stringify([...completed]));
  } catch {
    // Completion still updates in the current view.
  }
}

async function syncLectureCompletionFromAccount() {
  if (typeof supabaseClient === "undefined" || !supabaseClient) return null;
  if (typeof rxSession === "undefined" || !rxSession) return null;
  try {
    const { data, error } = await supabaseClient
      .from("lecture_progress")
      .select("lecture_id")
      .eq("user_id", rxSession.user.id);
    if (error || !Array.isArray(data)) return null;
    const completed = readLectureCompletion();
    for (const row of data) if (row?.lecture_id) completed.add(row.lecture_id);
    saveLectureCompletion(completed);
    return completed;
  } catch {
    return null;
  }
}

// The account is the real store. localStorage stays as the first paint and as
// the fallback when nobody is signed in, so a tick has to reach both.
async function saveLectureProgressToAccount(lectureId, isCompleted) {
  if (typeof supabaseClient === "undefined" || !supabaseClient) return;
  if (typeof rxAuthReady !== "undefined") {
    try { await rxAuthReady; } catch { /* the guard already redirected */ }
  }
  if (typeof rxSession === "undefined" || !rxSession) return;

  if (isCompleted) {
    const { error } = await supabaseClient
      .from("lecture_progress")
      .upsert(
        {
          user_id: rxSession.user.id,
          lecture_id: lectureId,
          semester: String(lectureId).split("-")[0]
        },
        { onConflict: "user_id,lecture_id", ignoreDuplicates: true }
      );
    if (error) console.warn("Could not save lecture progress:", error.message);
    return;
  }

  const { error } = await supabaseClient
    .from("lecture_progress")
    .delete()
    .eq("user_id", rxSession.user.id)
    .eq("lecture_id", lectureId);
  if (error) console.warn("Could not clear lecture progress:", error.message);
}

function createLectureCompletion(id, title, completed, onChange) {
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.dataset.lectureId = id;
  checkbox.checked = completed.has(id);
  checkbox.setAttribute("aria-label", `Mark ${title} complete`);
  checkbox.addEventListener("change", () => {
    if (checkbox.checked) completed.add(id);
    else completed.delete(id);
    saveLectureCompletion(completed);
    void saveLectureProgressToAccount(id, checkbox.checked);
    onChange?.(checkbox.checked);
  });
  return checkbox;
}
