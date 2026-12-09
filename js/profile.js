// The profile page: his Google photo, his name, his semester, and the buttons
// that change things. Nothing is stored on the device any more.

rxAuthReady.then(() => {
  if (!rxSession) return; // auth.js already sent him to the landing page
  fillProfile();
  wireButtons();
});

function fillProfile() {
  const photo = document.getElementById("profile-photo");
  const name = document.getElementById("profile-name");
  const semester = document.getElementById("profile-semester");
  if (rxProfile?.avatar_url) photo.src = rxProfile.avatar_url;
  name.textContent = rxProfile?.full_name || rxSession.user.email || "Your profile";
  semester.textContent = `Semester ${getSelectedSemester()}`;
}

function wireButtons() {
  document.getElementById("change-semester").addEventListener("click", openSemesterDialog);
  document.getElementById("sign-out").addEventListener("click", () => void signOutNow());
  document.getElementById("semester-save").addEventListener("click", () => {
    const value = document.getElementById("semester-change").value;
    document.getElementById("semester-dialog").close();
    void changeSemester(value);
  });
  document.getElementById("profile-night").addEventListener("change", (event) => setNightMode(event.target.checked));
}
