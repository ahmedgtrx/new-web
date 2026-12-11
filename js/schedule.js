const weekCalendar = document.getElementById("week-calendar");
const calendarDays = document.getElementById("calendar-days");
const calendarBody = document.getElementById("calendar-body");
const scheduleControls = document.getElementById("schedule-controls");
const scheduleHeading = document.getElementById("schedule-heading");
const scheduleStatus = document.getElementById("schedule-status");
const eventDetails = document.getElementById("schedule-event-details");
const eventTitle = document.getElementById("schedule-event-title");
const eventTime = document.getElementById("schedule-event-time");
const eventLocation = document.getElementById("schedule-event-location");
const semesterSelect = document.getElementById("schedule-semester");
const calendarScroll = document.querySelector(".calendar-scroll");
const examList = document.getElementById("exam-list");
const scheduleTitle = document.getElementById("weekly-schedule");
const days = [
  "Saturday",
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday"
];
const pixelsPerMinute = 0.75;
const timeColumnWidth = 64;
const minDayWidth = 128;

let currentSchedule = null;
let selectedKind = "lecture";
let selectedGroup = "";
let loadRequest = 0;
let currentCalendarStart = null;
let currentCalendarEnd = null;

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const hours24 = Math.floor(minutes / 60) % 24;
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12} ${hours24 < 12 ? "AM" : "PM"}`;
}

function formatRange(start, end) {
  return `${formatTime(start)}–${formatTime(end)}`;
}

function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function getTodayIndex() {
  return (new Date().getDay() + 1) % 7;
}

// Which semester is happening this week belongs to the account, not to the page:
// a student on 201 gets the now line on 201 and not on a semester they are only
// browsing. The profile arrives after the first paint, so this is read again
// once the session is known.
function accountSemester() {
  const profileSemester = typeof rxProfile !== "undefined" ? rxProfile?.semester : null;
  if (isSupportedSemester(profileSemester)) return profileSemester;
  try {
    const saved = localStorage.getItem("rxflow-semester");
    if (isSupportedSemester(saved)) return saved;
  } catch {
    // No stored semester: fall back to the default.
  }
  return defaultSemester;
}

function showsCurrentWeek() {
  return Boolean(currentSchedule) && currentSchedule.semester === accountSemester();
}

function getGroupsForKind(kind) {
  if (kind === "exam") return [];
  return kind === "lecture"
    ? currentSchedule.lectureGroups
    : currentSchedule.practicalGroups;
}

function createKindButton(kind, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "segment-button";
  button.textContent = label;
  button.dataset.kind = kind;
  button.setAttribute("aria-pressed", String(selectedKind === kind));
  button.classList.toggle("active", selectedKind === kind);
  button.addEventListener("click", () => {
    selectedKind = kind;
    selectedGroup = getGroupsForKind(kind)[0] ?? "";
    displayControls();
    displaySchedule();
  });
  return button;
}

function displayControls() {
  scheduleControls.textContent = "";

  const kindControl = document.createElement("div");
  kindControl.className = "segmented-control";
  kindControl.setAttribute("aria-label", "Schedule type");
  kindControl.append(
    createKindButton("lecture", "Lectures"),
    createKindButton("practical", currentSchedule.practicalLabel),
    createKindButton("exam", "Exams")
  );
  scheduleControls.append(kindControl);

  const groups = getGroupsForKind(selectedKind);
  if (groups.length === 0) {
    return;
  }

  if (!groups.includes(selectedGroup)) {
    selectedGroup = groups[0];
  }

  const groupLabel = document.createElement("label");
  const groupSelect = document.createElement("select");
  groupLabel.htmlFor = "schedule-group";
  groupLabel.textContent = selectedKind === "lecture" ? "Lecture group" : "Student group";
  groupSelect.id = "schedule-group";

  for (const group of groups) {
    const option = document.createElement("option");
    option.value = group;
    option.textContent = group;
    groupSelect.append(option);
  }

  groupSelect.value = selectedGroup;
  groupSelect.addEventListener("change", () => {
    selectedGroup = groupSelect.value;
    displaySchedule();
  });
  scheduleControls.append(groupLabel, groupSelect);
}

function getVisibleEntries() {
  const groups = getGroupsForKind(selectedKind);
  return currentSchedule.entries.filter(entry => {
    if (entry.kind !== selectedKind) {
      return false;
    }

    return groups.length === 0
      || entry.group === selectedGroup
      || entry.group === "common";
  });
}

function getCalendarRange(entries, nowMinutes) {
  let start = 9 * 60;
  let end = 18 * 60;

  if (entries.length > 0) {
    const starts = entries.map(entry => timeToMinutes(entry.start));
    const ends = entries.map(entry => timeToMinutes(entry.end));
    start = Math.floor(Math.min(...starts) / 60) * 60;
    end = Math.ceil(Math.max(...ends) / 60) * 60;
  }

  if (nowMinutes !== null) {
    start = Math.min(start, Math.floor(nowMinutes / 60) * 60);
    end = Math.max(end, Math.ceil(nowMinutes / 60) * 60);
  }

  return { start, end };
}

function getDayLayout(entries) {
  const events = entries.map(entry => ({
    entry,
    start: timeToMinutes(entry.start),
    end: timeToMinutes(entry.end)
  })).sort((first, second) => first.start - second.start);
  const blocks = [];

  for (const event of events) {
    let block = blocks.at(-1);
    if (!block || event.start >= block.end) {
      block = { end: event.end, laneEnds: [], events: [] };
      blocks.push(block);
    }

    // A lane is free when its previous class has ended.
    const freeLane = block.laneEnds.findIndex(end => end <= event.start);
    const lane = freeLane === -1 ? block.laneEnds.length : freeLane;
    block.laneEnds[lane] = event.end;
    block.end = Math.max(block.end, event.end);
    block.events.push({ ...event, lane });
  }

  return blocks;
}

function createEvent({ entry, start, end, lane }, calendarStart, laneCount) {
  const event = document.createElement("button");
  const title = document.createElement("strong");
  const time = document.createElement("span");
  const location = document.createElement("span");

  event.type = "button";
  event.className = `calendar-event ${entry.kind}`;
  event.classList.toggle("compact", end - start <= 60);
  event.setAttribute("aria-haspopup", "dialog");
  event.style.top = `${(start - calendarStart) * pixelsPerMinute}px`;
  event.style.height = `${(end - start) * pixelsPerMinute}px`;

  if (laneCount > 1) {
    const laneWidth = 100 / laneCount;
    event.style.left = `calc(${lane * laneWidth}% + 4px)`;
    event.style.right = `calc(${(laneCount - lane - 1) * laneWidth}% + 4px)`;
  }

  title.textContent = entry.subject;
  time.className = "event-time";
  time.textContent = formatRange(start, end);
  location.className = "event-location";
  location.textContent = entry.location;
  event.append(title, time);

  if (entry.location) {
    event.append(location);
  }

  event.addEventListener("click", () => {
    eventTitle.textContent = entry.subject;
    eventTime.textContent = `${entry.day}, ${formatRange(start, end)}`;
    eventLocation.textContent = entry.location;
    eventLocation.hidden = !entry.location;
    eventDetails.showModal();
  });

  return event;
}

let examDataRequest;

function loadExamData() {
  if (Array.isArray(window.examScheduleData)) return Promise.resolve();
  examDataRequest ??= loadScript("content/exams.js").catch(error => {
    examDataRequest = undefined;
    throw error;
  });
  return examDataRequest;
}

function parseExamDate(value) {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatExamTime(value) {
  const match = String(value ?? "").match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "";
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return "";
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
}

function createExamCard(exam) {
  const card = document.createElement("article");
  const copy = document.createElement("div");
  const subject = document.createElement("h3");
  const tag = document.createElement("span");
  card.className = "exam-card";
  copy.className = "exam-card-copy";
  subject.textContent = exam.subject;
  copy.append(subject);
  const start = formatExamTime(exam.start);
  const end = formatExamTime(exam.end);
  const details = [start && end ? `${start}–${end}` : start || end, exam.hall].filter(Boolean);
  if (details.length) {
    const detail = document.createElement("p");
    detail.className = "exam-card-details";
    detail.textContent = details.join(" · ");
    copy.append(detail);
  }
  tag.className = "exam-card-tag";
  tag.textContent = exam.type === "finals" ? "Final" : "Midterm";
  card.append(copy, tag);
  return card;
}

// Exam dates are not weekly classes, so they get a dated list in the same
// panel instead of a place on the week grid.
async function displayExams() {
  const semester = currentSchedule.semester;
  examList.replaceChildren();
  scheduleStatus.textContent = `Loading Semester ${semester} exams…`;
  try {
    await loadExamData();
  } catch {
    scheduleStatus.textContent = "The exam schedule could not be loaded. Try refreshing the page.";
    return;
  }

  const exams = (Array.isArray(window.examScheduleData) ? window.examScheduleData : [])
    .filter(exam => exam.semester === semester && exam.subject && parseExamDate(exam.date))
    .sort((first, second) => String(first.date).localeCompare(String(second.date))
      || String(first.start ?? "").localeCompare(String(second.start ?? "")));

  if (exams.length === 0) {
    scheduleStatus.textContent = `No exam dates for Semester ${semester} yet.`;
    const note = document.createElement("p");
    const link = document.createElement("a");
    note.className = "exam-empty";
    link.href = `exams.html?semester=${semester}`;
    link.textContent = "Open the exams page";
    note.append("Midterm and final dates will show here once they are added. ", link);
    examList.append(note);
    return;
  }

  scheduleStatus.textContent = "";
  let currentDate = "";
  let currentList = null;
  for (const exam of exams) {
    if (exam.date !== currentDate) {
      currentDate = exam.date;
      const day = document.createElement("section");
      const heading = document.createElement("h3");
      const list = document.createElement("div");
      day.className = "exam-day";
      heading.className = "exam-day-heading";
      heading.textContent = new Intl.DateTimeFormat("en-US", {
        weekday: "long", month: "long", day: "numeric", year: "numeric"
      }).format(parseExamDate(exam.date));
      list.className = "exam-day-cards";
      day.append(heading, list);
      examList.append(day);
      currentList = list;
    }
    currentList.append(createExamCard(exam));
  }
}

function displaySchedule() {
  const showingExams = selectedKind === "exam";
  scheduleTitle.textContent = showingExams ? "Exam schedule" : "Weekly schedule";
  calendarScroll.hidden = showingExams;
  examList.hidden = !showingExams;
  if (showingExams) {
    displayExams();
    return;
  }

  const visibleEntries = getVisibleEntries();
  const dayLayouts = days.map(day => getDayLayout(visibleEntries.filter(entry => entry.day === day)));
  const laneCounts = dayLayouts.map(blocks => Math.max(1, ...blocks.map(block => block.laneEnds.length)));
  const totalLanes = laneCounts.reduce((total, count) => total + count, 0);
  const columns = [
    `${timeColumnWidth}px`,
    ...laneCounts.map(count => `minmax(${count * minDayWidth}px, ${count}fr)`)
  ];
  weekCalendar.style.setProperty("--calendar-width", `${timeColumnWidth + totalLanes * minDayWidth}px`);
  weekCalendar.style.setProperty("--calendar-columns", columns.join(" "));

  const nowMinutes = showsCurrentWeek() ? getNowMinutes() : null;
  const { start: calendarStart, end: calendarEnd } = getCalendarRange(visibleEntries, nowMinutes);
  currentCalendarStart = calendarStart;
  currentCalendarEnd = calendarEnd;
  const calendarHeight = (calendarEnd - calendarStart) * pixelsPerMinute;
  const hourHeight = 60 * pixelsPerMinute;

  calendarDays.textContent = "";
  calendarBody.textContent = "";
  calendarBody.style.setProperty("--calendar-height", `${calendarHeight}px`);
  calendarBody.style.setProperty("--hour-height", `${hourHeight}px`);
  scheduleStatus.textContent = currentSchedule.entries.length === 0
    ? `No schedule for Semester ${currentSchedule.semester} yet.`
    : visibleEntries.length === 0
      ? "No classes in this selection."
      : "";

  calendarDays.append(document.createElement("div"));

  for (const day of days) {
    const heading = document.createElement("div");
    heading.className = "calendar-day-heading";
    heading.textContent = day.slice(0, 3);
    calendarDays.append(heading);
  }

  const timeColumn = document.createElement("div");
  timeColumn.className = "time-column";

  for (let minutes = calendarStart; minutes <= calendarEnd; minutes += 60) {
    const label = document.createElement("span");
    label.className = "time-label";
    label.style.top = `${(minutes - calendarStart) * pixelsPerMinute}px`;
    label.textContent = formatTime(minutes);
    timeColumn.append(label);
  }

  calendarBody.append(timeColumn);

  for (const blocks of dayLayouts) {
    const dayColumn = document.createElement("div");
    dayColumn.className = "day-column";

    for (const block of blocks) {
      for (const event of block.events) {
        dayColumn.append(createEvent(event, calendarStart, block.laneEnds.length));
      }
    }

    calendarBody.append(dayColumn);
  }

  markOverflowingCards();
  displayNowLine(nowMinutes);
}

// A short card that still runs out of room drops the time line rather than clipping it.
function markOverflowingCards() {
  for (const card of calendarBody.querySelectorAll(".calendar-event.compact")) {
    if (card.scrollHeight > card.clientHeight + 1) {
      card.classList.add("tight");
    }
  }
}

function displayNowLine(nowMinutes) {
  const existing = calendarBody.querySelector(".now-line");
  existing?.remove();

  if (nowMinutes === null) {
    return;
  }

  const column = calendarBody.querySelectorAll(".day-column")[getTodayIndex()];
  if (!column) {
    return;
  }

  const line = document.createElement("div");
  line.className = "now-line";
  line.setAttribute("aria-hidden", "true");
  line.style.top = `${(nowMinutes - currentCalendarStart) * pixelsPerMinute}px`;
  column.append(line);
}

function updateNowLine() {
  const line = calendarBody.querySelector(".now-line");
  if (!line || currentCalendarStart === null) {
    return;
  }

  const nowMinutes = getNowMinutes();
  const outsideRange = nowMinutes < currentCalendarStart || nowMinutes > currentCalendarEnd;
  line.hidden = outsideRange || !showsCurrentWeek();

  if (!line.hidden) {
    line.style.top = `${(nowMinutes - currentCalendarStart) * pixelsPerMinute}px`;
  }
}

function clearSchedule() {
  currentSchedule = null;
  scheduleControls.textContent = "";
  calendarDays.textContent = "";
  calendarBody.textContent = "";
  examList.replaceChildren();
  examList.hidden = true;
  calendarScroll.hidden = false;
}

async function openSemester(semester) {
  const request = ++loadRequest;
  clearSchedule();
  semesterSelect.value = semester;
  scheduleHeading.textContent = `Semester ${semester}`;
  scheduleStatus.textContent = `Loading Semester ${semester}…`;
  history.replaceState(null, "", `?semester=${semester}`);
  setNavigationSemester(semester);
  window.dispatchEvent(new CustomEvent("semesterchange", {
    detail: { semester }
  }));

  try {
    const schedule = await loadScheduleData(semester);
    if (request !== loadRequest) {
      return;
    }

    currentSchedule = schedule;
    selectedKind = "lecture";
    selectedGroup = schedule.lectureGroups[0] ?? "";
    displayControls();
    displaySchedule();
  } catch (error) {
    if (request === loadRequest) {
      clearSchedule();
      scheduleStatus.textContent = error.message;
    }
  }
}

setInterval(updateNowLine, 60000);

// The schedule is drawn before the account is known, so the now line may have
// been decided without it. Decide it again once, and let the minute timer carry
// it from there.
if (typeof rxAuthReady !== "undefined") {
  rxAuthReady.then(() => {
    if (currentSchedule) displayNowLine(showsCurrentWeek() ? getNowMinutes() : null);
  });
}

const initialScheduleSemester = getSelectedSemester();
populateSemesterSelect(semesterSelect, initialScheduleSemester);
semesterSelect.addEventListener("change", () => {
  openSemester(semesterSelect.value);
});

openSemester(initialScheduleSemester);
