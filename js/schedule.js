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

function timeToMinutes(time) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function getGroupsForKind(kind) {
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
    createKindButton("practical", currentSchedule.practicalLabel)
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

function getCalendarRange() {
  if (currentSchedule.entries.length === 0) {
    return { start: 9 * 60, end: 18 * 60 };
  }

  const starts = currentSchedule.entries.map(entry => timeToMinutes(entry.start));
  const ends = currentSchedule.entries.map(entry => timeToMinutes(entry.end));
  return {
    start: Math.floor(Math.min(...starts) / 60) * 60,
    end: Math.ceil(Math.max(...ends) / 60) * 60
  };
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

  // Back-to-back classes in the same lane read as one continuous column.
  const lastInLane = new Map();

  for (const block of blocks) {
    const laneCount = block.laneEnds.length;

    for (const event of block.events) {
      const laneKey = `${event.lane}/${laneCount}`;
      const previous = lastInLane.get(laneKey);

      if (previous && previous.end === event.start) {
        previous.joinsNext = true;
        event.joinsPrevious = true;
      }

      lastInLane.set(laneKey, event);
    }
  }

  return blocks;
}

function createEvent({ entry, start, end, lane, joinsPrevious, joinsNext }, calendarStart, laneCount) {
  const event = document.createElement("button");
  const title = document.createElement("strong");
  const time = document.createElement("span");
  const location = document.createElement("span");

  event.type = "button";
  event.className = `calendar-event ${entry.kind}`;
  event.classList.toggle("joins-previous", Boolean(joinsPrevious));
  event.classList.toggle("joins-next", Boolean(joinsNext));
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
  time.textContent = `${entry.start}–${entry.end}`;
  location.className = "event-location";
  location.textContent = entry.location;
  event.append(title, time);

  if (entry.location) {
    event.append(location);
  }

  event.addEventListener("click", () => {
    eventTitle.textContent = entry.subject;
    eventTime.textContent = `${entry.day}, ${entry.start}–${entry.end}`;
    eventLocation.textContent = entry.location;
    eventLocation.hidden = !entry.location;
    eventDetails.showModal();
  });

  return event;
}

function displaySchedule() {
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

  const { start: calendarStart, end: calendarEnd } = getCalendarRange();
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
    label.textContent = `${minutes / 60}:00`;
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
}

function clearSchedule() {
  currentSchedule = null;
  scheduleControls.textContent = "";
  calendarDays.textContent = "";
  calendarBody.textContent = "";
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

const initialScheduleSemester = getSelectedSemester();
populateSemesterSelect(semesterSelect, initialScheduleSemester);
semesterSelect.addEventListener("change", () => {
  openSemester(semesterSelect.value);
});

openSemester(initialScheduleSemester);
