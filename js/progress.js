// One live set per account, semester and resource. Keep pending changes separate
// from the server snapshot so a slow refresh cannot undo an edit.
const progressStores = new Map();

function accountKey(name) {
  return `rxflow:${rxSession.user.id}:${name}`;
}

function progressStore(kind, semester) {
  const userId = rxSession.user.id;
  const key = accountKey(`${semester}:${kind}`);
  if (progressStores.has(key)) return progressStores.get(key);
  const table = kind + "_progress";
  const column = kind + "_id";
  const ids = new Set();
  const pending = new Map();
  const writing = new Set();
  const listeners = new Set();
  let reading;
  let version = 0;
  let readError = false;
  const prefix = key + ":pending:";
  try {
    for (const id of JSON.parse(localStorage.getItem(key) || "[]")) ids.add(id);
    for (const name of Object.keys(localStorage)) {
      if (name.startsWith(prefix)) pending.set(name.slice(prefix.length), localStorage.getItem(name) === "1");
    }
  } catch { /* Storage may be disabled. */ }

  function update(renderChanges = true) {
    for (const [id, checked] of pending) {
      if (checked) ids.add(id);
      else ids.delete(id);
    }
    try { localStorage.setItem(key, JSON.stringify([...ids])); } catch {}
    if (renderChanges) for (const render of listeners) render();
    const notice = document.getElementById("progress-" + kind);
    const failed = readError || pending.size > writing.size;
    if (!notice && !failed) return;
    const message = notice ?? document.createElement("p");
    message.id = "progress-" + kind;
    message.setAttribute("role", "status");
    message.hidden = !failed;
    if (!notice) {
      const retry = document.createElement("button");
      retry.textContent = "Retry";
      retry.onclick = refresh;
      message.append("Could not sync " + kind + " progress. ", retry);
      document.getElementById("main").prepend(message);
    }
  }

  async function flush(id) {
    if (writing.has(id) || rxSession?.user.id !== userId) return;
    writing.add(id);
    try {
      while (pending.has(id) && rxSession?.user.id === userId) {
        const checked = pending.get(id);
        const query = supabaseClient.from(table);
        const { error } = checked
          ? await query.upsert({ user_id: userId, [column]: id, semester },
              { onConflict: "user_id," + column, ignoreDuplicates: true })
          : await query.delete().eq("user_id", userId).eq(column, id);
        if (error) throw error;
        version++;
        if (pending.get(id) === checked) {
          pending.delete(id);
          try { localStorage.removeItem(prefix + id); } catch {}
        }
      }
    } catch (error) {
      console.warn("Pending progress change", error.message);
    } finally {
      writing.delete(id);
      update(false);
    }
  }

  function set(id, checked) {
    if (rxSession?.user.id !== userId) return;
    pending.set(id, checked);
    try { localStorage.setItem(prefix + id, checked ? "1" : "0"); } catch {}
    void flush(id);
    update();
  }

  async function load() {
    const before = version;
    try {
      const snapshot = new Set();
      const size = 200;
      for (let offset = 0; ; offset += size) {
        const { data, error } = await supabaseClient.from(table).select(column)
          .eq("user_id", userId).eq("semester", semester)
          .order(column).range(offset, offset + size - 1);
        if (error) throw error;
        for (const row of data) snapshot.add(row[column]);
        if (data.length < size) break;
      }
      if (before !== version) return load();
      ids.clear();
      for (const id of snapshot) ids.add(id);
      readError = false;
    } catch (error) {
      readError = true;
      console.warn("Progress unavailable", error.message);
    }
    for (const id of pending.keys()) void flush(id);
    update();
  }

  function refresh() {
    if (!reading) reading = load().finally(() => { reading = null; });
    return reading;
  }

  const store = { ids, set, refresh, subscribe: render => listeners.add(render) };
  progressStores.set(key, store);
  return store;
}

function refreshProgress() {
  for (const store of progressStores.values()) void store.refresh();
}
window.addEventListener("online", refreshProgress);
window.addEventListener("pageshow", event => { if (event.persisted) refreshProgress(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshProgress();
});

function createLectureCompletion(id, title, store) {
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.dataset.lectureId = id;
  checkbox.checked = store.ids.has(id);
  checkbox.setAttribute("aria-label", "Mark " + title + " complete");
  checkbox.onchange = () => store.set(id, checkbox.checked);
  return checkbox;
}
