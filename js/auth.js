// Who is signed in on this page, and what their profile says.
// Loaded after js/supabase-client.js, before the page's own script.

const SEMESTER_CACHE_KEY = "rxflow-semester";
const PUBLIC_PAGES = ["index.html", "auth-callback.html", "onboarding.html"];

let rxSession = null;   // the Supabase session, or null
let rxProfile = null;   // { id, semester, full_name, avatar_url, migrated_at }, or null

// One promise every page can wait on: "the session check has finished".
const rxAuthReady = start();

async function start() {
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) console.warn("Could not read the session:", error.message);
  rxSession = data?.session ?? null;
  if (rxSession) {
    rxProfile = await loadProfile(rxSession.user.id);
    if (rxProfile?.semester) saveSemesterCache(rxProfile.semester);
    await hydrateProgressCache();
  }
  guardPage();
}

// The door policy: every page except the landing, the callback and onboarding
// needs a session.
function guardPage() {
  const page = location.pathname.split("/").pop() || "index.html";
  if (PUBLIC_PAGES.includes(page)) return;
  if (!rxSession) location.replace("index.html");
}

async function loadProfile(userId) {
  const { data, error } = await supabaseClient
    .from("profiles")
    .select("id, semester, full_name, avatar_url, migrated_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.warn("Could not read the profile:", error.message);
    return null;
  }
  return data ?? (await createProfileFromGoogle());
}

// Safety net for the database trigger: if the row is missing, build it from
// the Google data that came back with the session.
async function createProfileFromGoogle() {
  const user = rxSession.user;
  const row = {
    id: user.id,
    full_name: user.user_metadata?.full_name ?? user.user_metadata?.name ?? "",
    avatar_url: user.user_metadata?.avatar_url ?? user.user_metadata?.picture ?? "",
  };
  const { data, error } = await supabaseClient.from("profiles").upsert(row).select().maybeSingle();
  if (error) {
    console.warn("Could not create the profile:", error.message);
    return null;
  }
  return data;
}

function saveSemesterCache(value) {
  try { localStorage.setItem(SEMESTER_CACHE_KEY, value); } catch { /* private mode */ }
}

async function signInWithGoogle() {
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("auth-callback.html", location.href).href },
  });
  if (error) alert("Google sign-in could not start: " + error.message);
}

async function signOutNow() {
  await supabaseClient.auth.signOut();
  rxSession = null;
  rxProfile = null;
  location.replace("index.html");
}

async function setSemester(value) {
  saveSemesterCache(value);
  if (!rxSession) return false;
  // The column is locked in the database (supabase/owner-only-semester.sql):
  // this function is the only way to write it.
  const { error } = await supabaseClient.rpc("set_my_semester", { p_semester: value });
  if (error) {
    console.warn("Could not save the semester:", error.message);
    return false;
  }
  rxProfile = { ...rxProfile, semester: value };
  return true;
}

// The progress pages read their ticks from localStorage so they can draw
// immediately. The account is the real store: this copies its rows into those
// keys on every load, so a tick made on the phone shows up here.
async function hydrateProgressCache() {
  if (!rxSession) return;
  const userId = rxSession.user.id;

  const { data: lectures, error: lectureError } = await supabaseClient
    .from("lecture_progress")
    .select("lecture_id")
    .eq("user_id", userId);
  if (lectureError) {
    console.warn("Could not read lecture progress:", lectureError.message);
  } else {
    try {
      localStorage.setItem("rxflow-lectures", JSON.stringify((lectures ?? []).map((row) => row.lecture_id)));
    } catch { /* private mode */ }
  }

  const { data: assignments, error: assignmentError } = await supabaseClient
    .from("assignment_progress")
    .select("assignment_id, semester")
    .eq("user_id", userId);
  if (assignmentError) {
    console.warn("Could not read assignment progress:", assignmentError.message);
    return;
  }
  const bySemester = new Map();
  for (const row of assignments ?? []) {
    if (!bySemester.has(row.semester)) bySemester.set(row.semester, []);
    bySemester.get(row.semester).push(row.assignment_id);
  }
  for (const [semester, ids] of bySemester) {
    try { localStorage.setItem(`completed-assignments-${semester}`, JSON.stringify(ids)); } catch { /* private mode */ }
  }
}

// One-time copy of what was saved in this browser into the account.
async function mergeLocalProgress() {
  if (!rxSession || rxProfile?.migrated_at) return;
  const userId = rxSession.user.id;

  let lectureIds = [];
  try { lectureIds = JSON.parse(localStorage.getItem("rxflow-lectures")) ?? []; } catch { lectureIds = []; }
  if (lectureIds.length > 0) {
    const rows = lectureIds.map((id) => ({
      user_id: userId,
      lecture_id: id,
      semester: String(id).split("-")[0],
    }));
    const { error } = await supabaseClient
      .from("lecture_progress")
      .upsert(rows, { onConflict: "user_id,lecture_id", ignoreDuplicates: true });
    if (error) console.warn("Lecture progress was not copied:", error.message);
  }

  const keys = [];
  try { for (let i = 0; i < localStorage.length; i += 1) keys.push(localStorage.key(i)); } catch { /* ignore */ }
  for (const key of keys) {
    if (!key?.startsWith("completed-assignments-")) continue;
    const semester = key.slice("completed-assignments-".length);
    let ids = [];
    try { ids = JSON.parse(localStorage.getItem(key)) ?? []; } catch { ids = []; }
    if (ids.length === 0) continue;
    const rows = ids.map((id) => ({ user_id: userId, assignment_id: id, semester }));
    const { error } = await supabaseClient
      .from("assignment_progress")
      .upsert(rows, { onConflict: "user_id,assignment_id", ignoreDuplicates: true });
    if (error) console.warn("Assignment progress was not copied:", error.message);
  }

  const { error } = await supabaseClient
    .from("profiles")
    .update({ migrated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) console.warn("Could not mark the copy as done:", error.message);
}

// Where the callback page sends him once the session exists.
function routeAfterSignIn() {
  const status = document.getElementById("callback-status");
  if (!rxSession) {
    if (status) status.textContent = "Sign-in did not complete. Go back and try again.";
    return;
  }
  mergeLocalProgress().then(() => {
    if (rxProfile?.semester) location.replace(`home.html?semester=${rxProfile.semester}`);
    else location.replace("onboarding.html");
  });
}
