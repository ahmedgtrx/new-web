whenSignedIn(() => {
  if (rxProfile?.semester) {
    location.replace(`home.html?semester=${rxProfile.semester}`);
    return;
  }
  renderChoices();
});

function renderChoices() {
  const grid = document.getElementById("semester-choices");
  grid.replaceChildren();
  for (const value of websiteSemesters) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "semester-choice";
    button.textContent = value;
    button.addEventListener("click", () => void chooseSemester(value));
    grid.append(button);
  }
}

async function chooseSemester(value) {
  const status = document.getElementById("onboarding-status");
  status.textContent = `Saving Semester ${value}\u2026`;
  const buttons = document.querySelectorAll(".semester-choice");
  for (const button of buttons) button.disabled = true;
  const saved = await setSemester(value);
  if (!saved) {
    for (const button of buttons) button.disabled = false;
    status.textContent = "Could not save that. Try again.";
    return;
  }
  location.replace(`home.html?semester=${value}`);
}
