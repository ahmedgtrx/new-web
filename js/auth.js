// Resolve the identity once per page. Progress is loaded only by views that need it.
let rxSession = null;
let rxProfile = null;
let authFailed = false;
const rxAuthReady = startSession();
const rxOwnerReady = rxAuthReady.then(async () => {
  if (authFailed || !rxSession || !document.querySelector(".page-navigation")) return false;
  try {
    const { data, error } = await supabaseClient.rpc("is_site_owner");
    return !error && data === true;
  } catch { return false; }
});

function whenSignedIn(render) {
  return rxAuthReady.then(() => {
    if (!authFailed && rxSession) return render();
  });
}

function showRetry(message) {
  const status = document.querySelector("#hero-session, #callback-status, #onboarding-status") ||
    document.body.insertBefore(document.createElement("p"), document.body.firstChild);
  status.setAttribute("role", "alert");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry";
  retry.onclick = () => location.reload();
  status.replaceChildren(message + " ", retry);
}

async function startSession() {
  try {
    if (!supabaseClient) throw new Error("The sign-in service is unavailable.");
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    rxSession = data.session;
    const page = location.pathname.split("/").pop() || "index.html";
    if (!rxSession) {
      if (!["index.html", "auth-callback.html"].includes(page)) location.replace("index.html");
      return;
    }
    const user = rxSession.user;
    supabaseClient.auth.onAuthStateChange?.((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== user.id)) {
        rxSession = rxProfile = null;
        location.replace("index.html");
      }
    });
    window.addEventListener("pageshow", async (event) => {
      if (!event.persisted) return;
      const result = await supabaseClient.auth.getSession();
      if (result.data?.session?.user.id !== user.id) location.replace("index.html");
    });
    const profile = await supabaseClient.from("profiles")
      .select("id, semester, full_name, avatar_url, migrated_at").eq("id", user.id).maybeSingle();
    if (profile.error) throw profile.error;
    rxProfile = profile.data;
    if (!rxProfile) {
      const meta = user.user_metadata ?? {};
      const created = await supabaseClient.from("profiles").upsert({
        id: user.id,
        full_name: meta.full_name ?? meta.name ?? "",
        avatar_url: meta.avatar_url ?? meta.picture ?? ""
      }).select().single();
      if (created.error) throw created.error;
      rxProfile = created.data;
    }
    if (typeof initializeNavigation === "function") initializeNavigation();
  } catch (error) {
    authFailed = true;
    console.warn("Session initialization failed", error.message);
    const note = document.getElementById("hero-session");
    if (note) note.textContent = "Could not load your account. Check your connection.";
    else showRetry("Could not load your account. Check your connection.");
  }
}

async function signInWithGoogle() {
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: new URL("auth-callback.html", location.href).href }
  });
  if (error) throw error;
}

async function signOutNow() {
  const button = document.getElementById("sign-out");
  button.disabled = true;
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    const result = await supabaseClient.auth.getSession();
    if (result.error || result.data.session) throw new Error("Session still active");
    rxSession = rxProfile = null;
    location.replace("index.html");
  } catch {
    document.getElementById("profile-status").textContent = "Sign-out failed. Please try again.";
    button.disabled = false;
  }
}

let savingSemester = false;
async function setSemester(value) {
  if (!rxSession || savingSemester || !isSupportedSemester(value)) return false;
  savingSemester = true;
  try {
    const { error, data } = await supabaseClient.rpc("set_my_semester", { p_semester: value });
    if (error || data !== value) return false;
    rxProfile.semester = value;
    return true;
  } catch { return false; }
  finally { savingSemester = false; }
}

function dashboardUrl() {
  return rxProfile?.semester ? "home.html?semester=" + rxProfile.semester : "onboarding.html";
}

function routeAfterSignIn() {
  if (authFailed) return;
  if (rxSession) location.replace(dashboardUrl());
  else document.getElementById("callback-status").textContent = "Sign-in did not complete. Go back and try again.";
}
