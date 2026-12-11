// One line under the lecture title: what the timetable is doing right now, and
// what comes next. It reads the same semester schedule the home page draws, so
// there is one answer, not two.

async function showLectureLiveLine(semester) {
  const line = document.getElementById("lecture-live");
  if (!line || document.body.classList.contains("embedded")) return;

  let schedule;
  try {
    schedule = await loadScheduleData(semester);
  } catch {
    // No timetable for this semester: nothing to orient against.
    return;
  }
  if (scheduleLectures(schedule).length === 0) return;

  const paint = () => paintLectureLiveLine(line, schedule, new Date());
  paint();
  repeatEveryMinute(paint);
}

// The timer only decides when to repaint. The paint itself reads the clock, so
// a tab that slept for an hour is right on its first frame back.
function repeatEveryMinute(paint) {
  let timer = null;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      paint();
      arm();
    }, 60000 - (Date.now() % 60000) + 50);
  };
  arm();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    paint();
    arm();
  });
}

function clockLabel(value) {
  return String(value ?? "").replace(/^0/, "");
}

function lectureLiveParts(schedule, now) {
  const live = liveLectures(schedule, now);
  const next = nextLectures(schedule, now);
  const parts = { live: null, pct: null, next: null };

  if (live.length === 1) {
    const phase = lecturePhaseAt(live[0], now);
    const minutesLeft = Math.max(1, Math.ceil(phase.msLeft / 60000));
    parts.live = `Live now · ${live[0].subject} · ${minutesLeft} min left`;
    parts.pct = Math.min(100, Math.max(1, Math.round(phase.pct * 100)));
  } else if (live.length > 1) {
    // A semester that splits lectures into groups can run several at once, and
    // this page does not know which group the reader is in. Say how many rather
    // than name one and be wrong.
    parts.live = `Live now · ${live.length} sessions`;
  }

  if (next.length === 1) {
    const entry = next[0].entry;
    const today = entry.day === WEEK_DAYS[(now.getDay() + 1) % 7];
    const when = today ? clockLabel(entry.start) : `${shortDay(entry)} ${clockLabel(entry.start)}`;
    parts.next = `Next · ${entry.subject} · ${when}`;
  } else if (next.length > 1) {
    parts.next = `Next · ${next.length} sessions · ${shortDay(next[0].entry)} ${clockLabel(next[0].entry.start)}`;
  }

  return parts;
}

function paintLectureLiveLine(line, schedule, now) {
  const parts = lectureLiveParts(schedule, now);
  if (!parts.live && !parts.next) {
    line.hidden = true;
    return;
  }

  const nodes = [];
  if (parts.live) {
    if (parts.pct !== null) {
      const dot = document.createElement("span");
      dot.className = "lecture-live-dot";
      dot.setAttribute("aria-hidden", "true");
      nodes.push(dot);
    }
    const text = document.createElement("span");
    text.className = "lecture-live-text";
    text.textContent = parts.live;
    nodes.push(text);
    if (parts.pct !== null) {
      const track = document.createElement("span");
      const fill = document.createElement("span");
      track.className = "lecture-live-track";
      track.setAttribute("aria-hidden", "true");
      fill.className = "lecture-live-fill";
      fill.style.width = `${parts.pct}%`;
      track.append(fill);
      nodes.push(track);
    }
  }
  if (parts.next) {
    const next = document.createElement("span");
    next.className = "lecture-live-next";
    next.textContent = parts.next;
    nodes.push(next);
  }

  line.replaceChildren(...nodes);
  line.hidden = false;
}
