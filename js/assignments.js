const activeList = document.getElementById("active-assignments");
const completedList = document.getElementById("completed-assignments");
let assignmentSemester = "";
let assignments = [];
let completedAssignmentIds = new Set();
let assignmentRequest = 0;

function getCompletionKey(semester) {
  return `completed-assignments-${semester}`;
}

function readCompletedAssignments(semester) {
  try {
    return new Set(JSON.parse(localStorage.getItem(getCompletionKey(semester))) ?? []);
  } catch {
    return new Set();
  }
}

function saveCompletedAssignments() {
  try {
    localStorage.setItem(
      getCompletionKey(assignmentSemester),
      JSON.stringify([...completedAssignmentIds])
    );
  } catch {
    // The page still works when browser storage is unavailable.
  }
}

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
    if (checkbox.checked) {
      completedAssignmentIds.add(assignment.id);
    } else {
      completedAssignmentIds.delete(assignment.id);
    }

    const list = item.parentElement;
    const neighbor = item.nextElementSibling ?? item.previousElementSibling;
    const nextId = neighbor?.querySelector("input").dataset.assignmentId;
    saveCompletedAssignments();
    displayAssignments();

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
    const isCompleted = completedAssignmentIds.has(assignment.id);
    const item = createAssignmentItem(assignment, isCompleted);
    (isCompleted ? completedList : activeList).append(item);
  }
}

async function openAssignments(semester) {
  const request = ++assignmentRequest;
  displayAssignmentStatus(`Loading Semester ${semester} assignments…`);

  try {
    const data = await loadAssignmentData(semester);
    if (request !== assignmentRequest) {
      return;
    }

    assignmentSemester = semester;
    assignments = data.assignments;
    completedAssignmentIds = readCompletedAssignments(semester);
    displayAssignments();
  } catch {
    if (request === assignmentRequest) {
      displayAssignmentStatus(`Assignments for Semester ${semester} could not be loaded.`);
    }
  }
}

window.addEventListener("semesterchange", event => {
  openAssignments(event.detail.semester);
});
