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
  if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[3])) return null;
  return date;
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


function renderExamList(container, semester, type) {
  const entries = Array.isArray(window.examScheduleData) ? window.examScheduleData : [];
  const visible = entries.filter(exam =>
    exam.semester === semester && exam.subject && parseExamDate(exam.date) &&
    ["midterm", "finals"].includes(exam.type) && (!type || exam.type === type))
    .sort((a, b) => a.date.localeCompare(b.date) ||
      String(a.start ?? "").padStart(5, "0").localeCompare(String(b.start ?? "").padStart(5, "0")));
  container.replaceChildren();
  let currentDate = "";
  let currentList = null;
  for (const exam of visible) {
    if (exam.date !== currentDate) {
      currentDate = exam.date;
      const day = document.createElement("section");
      day.className = "exam-day";
      const heading = document.createElement("h3");
      heading.className = "exam-day-heading";
      heading.textContent = new Intl.DateTimeFormat("en-US", {
        weekday: "long", month: "long", day: "numeric", year: "numeric"
      }).format(parseExamDate(exam.date));
      currentList = document.createElement("div");
      currentList.className = "exam-day-cards";
      day.append(heading, currentList);
      container.append(day);
    }
    currentList.append(createExamCard(exam));
  }
  return visible.length;
}
