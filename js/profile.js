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
  showProfilePhoto(photo, rxProfile?.avatar_url);
  // Painted once, when the answer is known: the heading never shows a name it
  // would have to take back.
  name.textContent = rxProfile?.full_name || rxSession.user.email || "Your profile";
  name.removeAttribute("aria-busy");
  semester.textContent = `Semester ${getSelectedSemester()}`;
}

// The circle always shows something: the photo once it has actually loaded,
// otherwise the person icon that is already in the markup. A photo that fails
// leaves the icon, never an empty box.
function showProfilePhoto(photo, url) {
  if (!photo) return;
  photo.hidden = true;
  const box = photo.closest(".profile-avatar");
  photo.onload = () => {
    photo.hidden = false;
    box?.classList.add("has-photo");
  };
  photo.onerror = () => {
    photo.hidden = true;
    photo.removeAttribute("src");
    box?.classList.remove("has-photo");
  };
  if (!url) {
    photo.removeAttribute("src");
    box?.classList.remove("has-photo");
    return;
  }
  // Google's photo host answers 403 to requests that carry a referrer.
  photo.referrerPolicy = "no-referrer";
  photo.src = url;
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
