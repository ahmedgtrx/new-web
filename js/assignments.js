const activeList = document.getElementById("active-assignments");
const completedList = document.getElementById("completed-assignments");
let assignmentSemester = "";
let assignments = [];
let completedAssignmentIds = new Set();
let assignmentRequest = 0;

function getCompletionKey(semester) {
  return `completed-assignments-${semester}`;
}

// The account is the real store. localStorage stays as the first paint and as
// the fallback when nobody is signed in.
async function readCompletedAssignments(semester) {
  const cached = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(getCompletionKey(semester))) ?? []) cached.add(id);
  } catch {
    // No cached copy for this semester.
  }

  if (typeof rxAuthReady !== "undefined") {
    try { await rxAuthReady; } catch { /* the guard already redirected */ }
  }
  if (typeof rxSession === "undefined" || !rxSession) return cached;

  const { data, error } = await supabaseClient
    .from("assignment_progress")
    .select("assignment_id")
    .eq("user_id", rxSession.user.id)
    .eq("semester", semester);
  if (error) {
    console.warn("Could not read assignment progress:", error.message);
    return cached;
  }
  const completed = new Set((data ?? []).map((row) => row.assignment_id));
  try {
    localStorage.setItem(getCompletionKey(semester), JSON.stringify([...completed]));
  } catch {
    // The view still shows the account's rows.
  }
  return completed;
}

async function saveCompletedAssignments() {
  try {
    localStorage.setItem(
      getCompletionKey(assignmentSemester),
      JSON.stringify([...completedAssignmentIds])
    );
  } catch {
    // The page still works when browser storage is unavailable.
  }
  if (typeof rxAuthReady !== "undefined") {
    try { await rxAuthReady; } catch { /* ignore */ }
  }
  if (typeof rxSession === "undefined" || !rxSession) return;
  const rows = [...completedAssignmentIds].map((id) => ({
    user_id: rxSession.user.id,
    assignment_id: id,
    semester: assignmentSemester
  }));
  if (rows.length === 0) return;
  const { error } = await supabaseClient
    .from("assignment_progress")
    .upsert(rows, { onConflict: "user_id,assignment_id", ignoreDuplicates: true });
  if (error) console.warn("Could not save assignment progress:", error.message);
}

async function deleteAssignmentProgress(id) {
  if (typeof rxSession === "undefined" || !rxSession) return;
  const { error } = await supabaseClient
    .from("assignment_progress")
    .delete()
    .eq("user_id", rxSession.user.id)
    .eq("assignment_id", id);
  if (error) console.warn("Could not clear assignment progress:", error.message);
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
      void deleteAssignmentProgress(assignment.id);
    }

    const list = item.parentElement;
    const neighbor = item.nextElementSibling ?? item.previousElementSibling;
    const nextId = neighbor?.querySelector("input").dataset.assignmentId;
    void saveCompletedAssignments();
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
    completedAssignmentIds = await readCompletedAssignments(semester);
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
