const websiteSemesters = [
  "101", "102", "201", "202", "301",
  "302", "401", "402", "501", "502"
];

const defaultSemester = "402";

// The only account that gets the fast semester switcher in the header.
// Everyone else changes semester from the profile page.
const ownerEmail = "01030469634ee@gmail.com";

function isOwnerAccount() {
  const email = typeof rxSession !== "undefined" ? rxSession?.user?.email : null;
  return String(email ?? "").trim().toLowerCase() === ownerEmail;
}

function isSupportedSemester(semester) {
  return websiteSemesters.includes(semester);
}

function getSelectedSemester() {
  const params = new URLSearchParams(location.search);
  const lectureId = params.get("id") ?? params.get("from");
  const requestedSemester = params.get("semester") ?? lectureId?.split("-")[0];
  if (isSupportedSemester(requestedSemester)) return requestedSemester;

  const accountSemester = typeof rxProfile !== "undefined" ? rxProfile?.semester : null;
  if (isSupportedSemester(accountSemester)) return accountSemester;

  try {
    const preferred = localStorage.getItem("rxflow-semester");
    if (isSupportedSemester(preferred)) return preferred;
  } catch {
    // Use the default semester.
  }
  return defaultSemester;
}

function populateSemesterSelect(select, semester) {
  for (const value of websiteSemesters) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.append(option);
  }
  select.value = semester;
}

function setNavigationSemester(semester) {
  for (const link of document.querySelectorAll(".page-navigation a")) {
    const page = link.getAttribute("href").split("?")[0];
    link.href = `${page}?semester=${semester}`;
  }
  const brand = document.querySelector(".app-brand");
  if (brand) brand.href = `index.html?semester=${semester}#landing`;
}


const navigationIcons = {
  "home.html": {
    label: "Home",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9v11h13V9"/><path d="M9.5 20v-5.5h5V20"/></svg>'
  },
  "library.html": {
    label: "Library",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="M15.4 5.2 19 4.1l2.6 15.7-3.6 1.1z"/></svg>'
  },
  "news.html": {
    label: "News",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h12v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V5z"/><path d="M16 8h3a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2"/><path d="M7 9h6M7 13h6M7 17h4"/></svg>'
  }
};

navigationIcons["profile.html"] = {
  label: "Profile",
  svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>'
};

const themeIcons = {
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19.6 15A8.5 8.5 0 0 1 9 4.4 8.5 8.5 0 1 0 19.6 15Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
};

const NAV_AVATAR_KEY = "rxflow-avatar";

function readCachedAvatar() {
  try { return localStorage.getItem(NAV_AVATAR_KEY) || null; } catch { return null; }
}

function cacheAvatar(url) {
  try {
    if (url) localStorage.setItem(NAV_AVATAR_KEY, url);
    else localStorage.removeItem(NAV_AVATAR_KEY);
  } catch {
    // The photo still shows on this page.
  }
}

// Swap the photo in only once it has decoded, and never rebuild an image that is
// already showing the same photo: a new <img> paints blank for a frame, which is
// the flash. Until the photo is ready the link keeps whatever it is showing.
function showAvatar(link, photo) {
  const current = link.querySelector("img.nav-avatar");
  if (current && current.getAttribute("src") === photo) return;
  const paint = () => {
    const shown = link.querySelector("img.nav-avatar");
    if (shown && shown.getAttribute("src") === photo) return;
    const img = document.createElement("img");
    img.className = "nav-avatar";
    img.alt = "";
    // Google's photo host answers 403/429 to a request that carries a referrer.
    img.referrerPolicy = "no-referrer";
    img.src = photo;
    link.replaceChildren(img);
  };
  const probe = new Image();
  probe.referrerPolicy = "no-referrer";
  probe.onload = paint;
  probe.onerror = () => {
    // Keep the placeholder rather than showing a broken image.
  };
  probe.src = photo;
}

function applyNavigationIcons() {
  const accountPhoto = typeof rxProfile !== "undefined" ? rxProfile?.avatar_url : null;
  if (accountPhoto) cacheAvatar(accountPhoto);
  const photo = accountPhoto || readCachedAvatar();
  for (const link of document.querySelectorAll(".page-navigation a")) {
    const page = link.getAttribute("href").split("?")[0];
    const icon = navigationIcons[page];
    if (!icon) continue;
    if (link.querySelector("img.nav-avatar")) continue;
    // Draw the icon first so a dock item is never a word: the photo replaces it
    // once it decodes, and a photo that never arrives leaves the icon in place.
    if (!link.querySelector("svg")) {
      link.setAttribute("aria-label", icon.label);
      link.innerHTML = icon.svg;
    }
    if (page === "profile.html" && photo) showAvatar(link, photo);
  }
}


const moduleViewIcons = {
  lectures: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 5.5C5 4 8.5 4 12 6c3.5-2 7-2 10-.5v13C19 17 15.5 17 12 19c-3.5-2-7-2-10-.5v-13z"/><path d="M12 6v13"/></svg>',
  examPractice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5L8 21H3v-5L14.5 4.5z"/><path d="M12.5 6.5l5 5"/></svg>'
};

function renderModuleViewSwitch(container, { semester, moduleId, active }) {
  const query = new URLSearchParams({ semester, module: moduleId });
  const views = [
    { key: "lectures", label: "Lectures", href: `library.html?${query}`, svg: moduleViewIcons.lectures },
    { key: "exam-practice", label: "Exam practice", href: `exam-practice.html?${query}`, svg: moduleViewIcons.examPractice }
  ];
  container.replaceChildren();
  for (const view of views) {
    const link = document.createElement("a");
    link.className = "segment-button" + (view.key === active ? " active" : "");
    link.href = view.href;
    link.setAttribute("aria-label", view.label);
    link.title = view.label;
    if (view.key === active) link.setAttribute("aria-current", "page");
    link.innerHTML = view.svg;
    link.append(document.createTextNode(view.label === "Exam practice" ? "MCQs" : view.label));
    container.append(link);
  }
}

initializeAppShell();
setNavigationSemester(getSelectedSemester());
applyNavigationIcons();

// The Google photo arrives after the first paint, so redraw the bar once it is known.
if (typeof rxAuthReady !== "undefined") rxAuthReady.then(applyNavigationIcons);

// Any semester control on the site writes the account, so a change made on one
// device reaches the others. The page's own handler still does the navigation.
document.addEventListener("change", (event) => {
  const select = event.target;
  if (!select?.matches?.("select.semester-select")) return;
  // The header switcher writes and navigates itself, so the change is not lost
  // to the reload.
  if (select.id === "header-semester") return;
  if (typeof setSemester !== "function") return;
  void setSemester(select.value);
});


function setNightMode(enabled) {
  document.documentElement.dataset.theme = enabled ? "night" : "paper";
  const button = document.getElementById("night-toggle");
  if (button) {
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? "Switch to day mode" : "Switch to night mode");
    button.innerHTML = enabled ? themeIcons.sun : themeIcons.moon;
  }
  const preference = document.getElementById("profile-night");
  if (preference) preference.checked = enabled;
  try {
    localStorage.setItem("rxflow-night-mode", JSON.stringify(enabled));
  } catch {
    // Theme still applies when storage is unavailable.
  }
}

function initializeAppShell() {
  let night = false;
  try {
    night = localStorage.getItem("rxflow-night-mode") === "true";
  } catch {
    // Use the default theme.
  }

  if (new URLSearchParams(location.search).has("embed")) {
    document.body.classList.add("embedded");
    setNightMode(night);
    return;
  }

  const nav = document.querySelector(".page-navigation");
  if (!nav) return;

  // The dock's profile item is in the markup on every page; only build it if a
  // page is missing it, so the first paint is never short an item.
  let profile = nav.querySelector('a[href^="profile.html"]');
  if (!profile) {
    profile = document.createElement("a");
    profile.className = "navigation-link";
    profile.href = "profile.html";
    profile.setAttribute("aria-label", "Profile");
    profile.innerHTML = navigationIcons["profile.html"].svg;
    nav.append(profile);
  }
  if (document.body.classList.contains("profile-app")) profile.setAttribute("aria-current", "page");

  // The header is in the markup on every page so it paints with the document
  // and its height is decided before any script runs. Only build the pieces a
  // page is missing, so nothing here can change the header's height.
  let header = document.querySelector("header.app-header");
  if (!header) {
    header = document.createElement("header");
    header.className = "app-header";
    header.innerHTML = `
      <div class="header-inner">
        <a class="app-brand" href="index.html" aria-label="RxFlow landing page">
          <span aria-hidden="true">Rx</span> RxFlow
        </a>
        <div class="header-actions">
          <div class="header-semester"></div>
          <button type="button" id="night-toggle" class="night-toggle" aria-pressed="false" aria-label="Switch to night mode">${themeIcons.moon}</button>
        </div>
      </div>`;
  }
  let skip = document.querySelector("a.skip-link");
  if (!skip) {
    skip = document.createElement("a");
    skip.href = "#main";
    skip.className = "skip-link";
    skip.textContent = "Skip to content";
  }
  if (!skip.isConnected || !header.isConnected || skip.nextElementSibling !== header) {
    document.body.prepend(skip, header);
  }
  if (!header.querySelector("#night-toggle")) {
    const actions = header.querySelector(".header-actions") ?? header.appendChild(document.createElement("div"));
    actions.insertAdjacentHTML("beforeend", `<button type="button" id="night-toggle" class="night-toggle" aria-pressed="false" aria-label="Switch to night mode">${themeIcons.moon}</button>`);
  }

  const semesterControls = header.querySelector(".header-semester");
  // The switcher is in the page markup with its value already set, and the
  // markup also decides whether this account sees it. Nothing here builds,
  // moves or un-hides it on the way to the first frame.
  let semesterSelect = semesterControls?.querySelector("select.semester-select") ?? null;
  if (semesterControls && !semesterSelect) {
    semesterSelect = document.createElement("select");
    semesterSelect.id = "header-semester";
    semesterSelect.className = "semester-select";
    semesterSelect.setAttribute("aria-label", "Semester");
    semesterControls.append(semesterSelect);
  }
  if (semesterSelect) {
    if (!semesterSelect.options.length) populateSemesterSelect(semesterSelect, getSelectedSemester());
    semesterSelect.value = getSelectedSemester();
    semesterSelect.addEventListener("change", async () => {
      const value = semesterSelect.value;
      const page = document.body.classList.contains("profile-app") ? "profile.html" : "library.html";
      // Write first: a reload that outran the write would lose the change.
      if (typeof setSemester === "function") {
        try { await setSemester(value); } catch { /* the page still switches */ }
      }
      location.href = `${page}?semester=${value}`;
    });
  }

  // The stored session marked this account before paint. If the live session
  // disagrees, take the switcher away once and leave it gone.
  const settleSemesterSwitcher = () => {
    if (isOwnerAccount()) return;
    // Only a stale stored session can put the switcher on screen; the markup
    // keeps it hidden for every other account, so there is nothing to undo.
    delete document.documentElement.dataset.semesterOwner;
  };
  if (typeof rxAuthReady !== "undefined") rxAuthReady.then(settleSemesterSwitcher);
  else settleSemesterSwitcher();

  const themeButton = header.querySelector("#night-toggle");
  themeButton.addEventListener("click", () => setNightMode(themeButton.getAttribute("aria-pressed") !== "true"));
  setNightMode(night);
}
