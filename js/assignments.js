const activeList = document.getElementById("active-assignments");
const completedList = document.getElementById("completed-assignments");
let assignmentSemester = "";
let assignments = [];
let assignmentProgress;

function createAssignmentItem(assignment, isCompleted) {
  const item = document.createElement("li");
  const label = document.createElement("label");
  const checkbox = document.createElement("input");

  checkbox.type = "checkbox";
  checkbox.checked = isCompleted;
  checkbox.dataset.assignmentId = assignment.id;
  label.append(checkbox, ` ${assignment.title} — Due: ${assignment.dueDate}`);
  item.append(label);

  checkbox.addEventListener("change", () => {
    const list = item.parentElement;
    const neighbor = item.nextElementSibling ?? item.previousElementSibling;
    const nextId = neighbor?.querySelector("input").dataset.assignmentId;
    assignmentProgress.set(assignment.id, checkbox.checked);

    if (nextId) {
      [...list.querySelectorAll("input")].find(input => input.dataset.assignmentId === nextId)?.focus();
    } else if (checkbox.checked && !completedList.parentElement.open) {
      completedList.parentElement.querySelector("summary").focus();
    } else {
      const destination = checkbox.checked ? completedList : activeList;
      [...destination.querySelectorAll("input")]
        .find(input => input.dataset.assignmentId === assignment.id)?.focus();
    }
  });

  return item;
}

function displayAssignmentStatus(text) {
  const message = document.createElement("li");
  message.className = "empty-message";
  message.textContent = text;
  activeList.replaceChildren(message);
  completedList.textContent = "";
}

function displayAssignments() {
  if (assignments.length === 0) {
    displayAssignmentStatus(`No assignments for Semester ${assignmentSemester} yet.`);
    return;
  }

  activeList.textContent = "";
  completedList.textContent = "";

  for (const assignment of assignments) {
    const isCompleted = assignmentProgress.ids.has(assignment.id);
    const item = createAssignmentItem(assignment, isCompleted);
    (isCompleted ? completedList : activeList).append(item);
  }
}

async function openAssignments(semester) {
  assignmentSemester = semester;
  try {
    const data = await loadSemesterData(semester, "assignments", "assignmentDataBySemester", "Assignments");
    assignments = data.assignments;
    if (!assignments.length) return displayAssignments();
    assignmentProgress = progressStore("assignment", semester);
    displayAssignments();
    assignmentProgress.subscribe(displayAssignments);
    await assignmentProgress.refresh();
  } catch {
    displayAssignmentStatus("Could not load assignments.");
  }
}
