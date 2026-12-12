const examsHeading = document.getElementById("exams-heading");
const examsStatus = document.getElementById("exams-status");
const examDays = document.getElementById("exam-days");
const examTypeButtons = [...document.querySelectorAll("[data-exam-type]")];
let activeExamType = "midterm";

function renderExams() {
  const count = renderExamList(examDays, getSelectedSemester(), activeExamType);
  examsStatus.textContent = count ? "" : activeExamType === "midterm"
    ? "No midterm exams listed yet." : "No finals listed yet.";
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

whenSignedIn(async () => {
  examsHeading.textContent = "Semester " + getSelectedSemester() + " exams";
  try {
    await loadExamData();
    for (const button of examTypeButtons) button.onclick = () => setExamType(button.dataset.examType);
    renderExams();
  } catch {
    examsStatus.textContent = "The exam schedule could not be loaded. Try refreshing the page.";
  }
});
