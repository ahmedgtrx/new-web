(() => {
  const photoKey = "rxflow-profile-photo";
  const avatar = document.getElementById("profile-avatar");
  const photo = document.getElementById("profile-photo");
  const remove = document.getElementById("profile-remove");
  const status = document.getElementById("profile-status");
  const semester = document.getElementById("profile-semester");
  const heading = document.getElementById("profile-semester-heading");

  function displayPhoto(url) {
    avatar.hidden = !url;
    avatar.previousElementSibling.hidden = Boolean(url);
    remove.hidden = !url;
    if (url) avatar.src = url;
    else avatar.removeAttribute("src");
  }

  function selectSemester(value) {
    semester.value = value;
    heading.textContent = `Semester ${value}`;
    setNavigationSemester(value);
    history.replaceState(null, "", `?semester=${value}`);
    try {
      localStorage.setItem("rxflow-semester", value);
    } catch {
      // The URL still keeps the selected semester.
    }
  }

  populateSemesterSelect(semester, getSelectedSemester());
  selectSemester(semester.value);
  semester.addEventListener("change", () => selectSemester(semester.value));

  document.getElementById("profile-night").addEventListener("change", event => setNightMode(event.target.checked));

  try {
    const saved = localStorage.getItem(photoKey);
    if (saved?.startsWith("data:image/jpeg;")) displayPhoto(saved);
  } catch {
    // Use the default avatar.
  }

  photo.addEventListener("change", async () => {
    const file = photo.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      canvas.getContext("2d").drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 192, 192);
      const result = canvas.toDataURL("image/jpeg", .86);
      localStorage.setItem(photoKey, result);
      displayPhoto(result);
      status.textContent = "Photo saved.";
    } catch {
      status.textContent = "Could not save this photo. Try a JPEG or PNG.";
    } finally {
      URL.revokeObjectURL(url);
      photo.value = "";
    }
  });

  remove.addEventListener("click", () => {
    try {
      localStorage.removeItem(photoKey);
      displayPhoto("");
      status.textContent = "Photo removed.";
      photo.focus();
    } catch {
      status.textContent = "Could not remove the saved photo.";
    }
  });
})();
