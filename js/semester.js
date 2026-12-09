// Changing the semester: the only thing in the site that writes it now.

async function changeSemester(value) {
  const saved = await setSemester(value);
  if (!saved) {
    alert("The semester was not saved. Check your connection and try again.");
    return;
  }
  location.href = `home.html?semester=${value}`;
}

function openSemesterDialog() {
  const dialog = document.getElementById("semester-dialog");
  const select = document.getElementById("semester-change");
  populateSemesterSelect(select, getSelectedSemester());
  dialog.showModal();
}
