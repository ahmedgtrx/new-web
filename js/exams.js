const examsHeading = document.getElementById("exams-heading");
const semesterSelect = document.getElementById("exams-semester");
const examsStatus = document.getElementById("exams-status");
const examDays = document.getElementById("exam-days");
const examTypeButtons = [...document.querySelectorAll("[data-exam-type]")];
let activeExamType = "midterm";
const pad = (value) => String(value).padStart(2, "0");

function parseDate(value) {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[3])) return null;
  return date;
}

function formatTime(value) {
  if (!value) return "";
  const match = String(value).match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return "";
  return `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}`;
}

function makeExamCard(exam) {
  const card = document.createElement("article");
  card.className = "exam-card";
  const copy = document.createElement("div");
  copy.className = "exam-card-copy";
  const subject = document.createElement("h3");
  subject.textContent = exam.subject;
  copy.append(subject);
  const start = formatTime(exam.start);
  const end = formatTime(exam.end);
  const details = [start && end ? `${start}–${end}` : start || end, exam.hall].filter(Boolean);
  if (details.length) {
    const detail = document.createElement("p");
    detail.className = "exam-card-details";
    detail.textContent = details.join(" · ");
    copy.append(detail);
  }
  const tag = document.createElement("span");
  tag.className = "exam-card-tag";
  tag.textContent = activeExamType === "midterm" ? "Midterm" : "Final";
  card.append(copy, tag);
  return card;
}

function renderExams() {
  const entries = Array.isArray(window.examScheduleData) ? window.examScheduleData : [];
  const visible = entries
    .filter((exam) => exam.semester === semesterSelect.value && exam.type === activeExamType && exam.subject && parseDate(exam.date))
    .sort((first, second) => first.date.localeCompare(second.date) || String(first.start ?? "").localeCompare(String(second.start ?? "")));
  examDays.replaceChildren();
  if (visible.length === 0) {
    examsStatus.textContent = activeExamType === "midterm" ? "No midterm exams listed yet." : "No finals listed yet.";
    return;
  }
  examsStatus.textContent = "";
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
      }).format(parseDate(exam.date));
      currentList = document.createElement("div");
      currentList.className = "exam-day-cards";
      day.append(heading, currentList);
      examDays.append(day);
    }
    currentList.append(makeExamCard(exam));
  }
}

function setExamType(type) {
  activeExamType = type;
  for (const button of examTypeButtons) {
    const active = button.dataset.examType === type;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  renderExams();
}

const selectedSemester = getSelectedSemester();
populateSemesterSelect(semesterSelect, selectedSemester);
examsHeading.textContent = `Semester ${selectedSemester} exams`;
setNavigationSemester(selectedSemester);
semesterSelect.addEventListener("change", () => {
  const semester = semesterSelect.value;
  examsHeading.textContent = `Semester ${semester} exams`;
  setNavigationSemester(semester);
  history.replaceState(null, "", `?semester=${semester}`);
  renderExams();
});
for (const button of examTypeButtons) button.addEventListener("click", () => setExamType(button.dataset.examType));

loadScript("content/exams.js").then(renderExams).catch(() => {
  examDays.replaceChildren();
  examsStatus.textContent = "The exam schedule could not be loaded. Try refreshing the page.";
});
