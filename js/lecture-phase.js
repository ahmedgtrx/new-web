// The timetable is a weekly pattern, not a calendar: every entry carries a
// weekday name and two clock strings, and it repeats every week. These
// functions turn one entry into one instant and one phase, so the schedule and
// the lecture page read the same answer from the same code.

const WEEK_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function clockMinutes(value) {
  const [hours, minutes] = String(value ?? "").split(":").map(Number);
  return hours * 60 + minutes;
}

function entryDurationMs(entry) {
  return (clockMinutes(entry.end) - clockMinutes(entry.start)) * 60000;
}

// The next moment this weekday and clock time happens, as a timestamp. When
// today is the right weekday but the class is already over, the next one is a
// week away, not earlier today.
function nextStartAt(entry, now) {
  const todayIndex = (now.getDay() + 1) % 7;
  const dayIndex = WEEK_DAYS.indexOf(entry.day);
  if (dayIndex === -1) return null;

  const daysAhead = (dayIndex - todayIndex + 7) % 7;
  const [hours, minutes] = String(entry.start).split(":").map(Number);
  const at = new Date(now);
  at.setDate(at.getDate() + daysAhead);
  at.setHours(hours, minutes, 0, 0);

  if (at.getTime() + entryDurationMs(entry) <= now.getTime()) {
    at.setDate(at.getDate() + 7);
  }
  return at.getTime();
}

// live, before or after, for one entry at one moment.
function lecturePhaseAt(entry, now) {
  const start = nextStartAt(entry, now);
  if (start === null) return null;

  const end = start + entryDurationMs(entry);
  const moment = now.getTime();

  if (moment >= start && moment < end) {
    return {
      phase: "live",
      start,
      end,
      pct: (moment - start) / (end - start),
      msLeft: end - moment
    };
  }

  return {
    phase: moment < start ? "before" : "after",
    start,
    end,
    pct: 0,
    msLeft: start - moment
  };
}

function scheduleLectures(schedule) {
  return (schedule?.entries ?? []).filter(entry => entry.kind === "lecture");
}

// Every lecture happening at this moment. A semester that splits lectures into
// groups can have more than one at once, so this returns a list and the caller
// decides how to say it.
function liveLectures(schedule, now) {
  return scheduleLectures(schedule).filter(entry => lecturePhaseAt(entry, now)?.phase === "live");
}

// The soonest lecture that has not started, and every lecture that starts at
// that same moment (the groups again).
function nextLectures(schedule, now) {
  const upcoming = scheduleLectures(schedule)
    .map(entry => ({ entry, phase: lecturePhaseAt(entry, now) }))
    .filter(item => item.phase?.phase === "before")
    .sort((first, second) => first.phase.start - second.phase.start);

  if (upcoming.length === 0) return [];
  const soonest = upcoming[0].phase.start;
  return upcoming.filter(item => item.phase.start === soonest);
}

function shortDay(entry) {
  return String(entry.day ?? "").slice(0, 3);
}

function formatGap(ms) {
  const minutes = Math.max(0, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}
