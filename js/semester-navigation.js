const websiteSemesters = [
  "101", "102", "201", "202", "301",
  "302", "401", "402", "501", "502"
];

const defaultSemester = "402";

function isSupportedSemester(semester) {
  return websiteSemesters.includes(semester);
}

function getSelectedSemester() {
  const params = new URLSearchParams(location.search);
  const lectureId = params.get("id") ?? params.get("from");
  const requestedSemester = params.get("semester") ?? lectureId?.split("-")[0];
  if (isSupportedSemester(requestedSemester)) return requestedSemester;

  const accountSemester = rxProfile?.semester;
  if (isSupportedSemester(accountSemester)) return accountSemester;
  return defaultSemester;
}

function populateSemesterSelect(select, semester) {
  select.replaceChildren(...websiteSemesters.map(value => new Option(value, value)));
  select.value = semester;
}

function setNavigationSemester(semester) {
  document.documentElement.dataset.semester = semester;
  const select = document.getElementById("header-semester");
  if (select) select.value = semester;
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
  },
  "profile.html": {
    label: "Profile",
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>'
  }
};

const themeIcons = {
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M19.6 15A8.5 8.5 0 0 1 9 4.4 8.5 8.5 0 1 0 19.6 15Z"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>'
};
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
    link.append(document.createTextNode(view.label));
    container.append(link);
  }
}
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

// Render once as the main element opens. Only static, trusted markup belongs here.
function renderShell(page) {
  document.getElementById("main").insertAdjacentHTML("beforebegin", `<a class="skip-link" href="#main">Skip to content</a>
    <header class="app-header">
      <div class="header-inner">
        <a class="app-brand" href="index.html" aria-label="RxFlow landing page">
          <span aria-hidden="true">Rx</span> RxFlow
        </a>
        <div class="header-actions">
          <div class="header-search" role="search">
            <label class="sr-only" for="header-search-input">Search lectures, topics and MCQs</label>
            <span id="search-status" class="sr-only" role="status"></span>
            <input disabled id="header-search-input" type="search" name="q" autocomplete="off" spellcheck="false"
                   placeholder="Search lectures, topics, MCQs" aria-controls="search-results" aria-expanded="false">
            <div id="search-results" class="search-results" role="region" aria-label="Search results" hidden></div>
          </div>
          <div class="header-semester">
            <label for="header-semester">Semester</label>
            <select id="header-semester" class="semester-select" aria-label="Semester"></select>
          </div>
          <button type="button" id="night-toggle" class="night-toggle" aria-pressed="false" aria-label="Switch to night mode">${themeIcons.moon}</button>
        </div>
      </div>
    </header>`);
  const nav = document.createElement("nav");
  nav.className = "page-navigation";
  nav.setAttribute("aria-label", "Main navigation");
  for (const [href, icon] of Object.entries(navigationIcons)) {
    const link = document.createElement("a");
    link.className = "navigation-link";
    link.href = href;
    link.setAttribute("aria-label", icon.label);
    link.innerHTML = icon.svg;
    if (href === page + ".html") {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
    nav.append(link);
  }
  document.getElementById("main").prepend(nav);
  if (new URLSearchParams(location.search).has("embed")) document.body.classList.add("embedded");
  const toggle = document.getElementById("night-toggle");
  toggle.addEventListener("click", () => setNightMode(toggle.getAttribute("aria-pressed") !== "true"));
  let night = false;
  try { night = localStorage.getItem("rxflow-night-mode") === "true"; } catch {}
  setNightMode(night);
}

function initializeNavigation() {
  const select = document.getElementById("header-semester");
  if (!select) return;
  populateSemesterSelect(select, getSelectedSemester());
  setNavigationSemester(getSelectedSemester());
  const night = document.getElementById("profile-night");
  if (night) night.checked = document.documentElement.dataset.theme === "night";
  const avatar = rxProfile.avatar_url;
  if (avatar) {
    const photo = new Image();
    photo.className = "nav-avatar";
    photo.alt = "";
    photo.referrerPolicy = "no-referrer";
    photo.onload = () => {
      if (rxProfile?.avatar_url === avatar) {
        document.querySelector('.page-navigation a[href^="profile.html"]').replaceChildren(photo);
      }
    };
    photo.src = avatar;
  }
  rxOwnerReady.then(owner => {
    if (owner) document.documentElement.dataset.semesterOwner = "";
  });
  select.addEventListener("change", async () => {
    select.disabled = true;
    if (await setSemester(select.value)) {
      const page = document.body.classList.contains("profile-app") ? "profile" : "library";
      location.assign(page + ".html?semester=" + select.value);
    } else {
      select.value = document.documentElement.dataset.semester;
      select.disabled = false;
      alert("Your semester could not be saved. Please try again.");
    }
  });
}

if (document.currentScript?.dataset.page) renderShell(document.currentScript.dataset.page);
