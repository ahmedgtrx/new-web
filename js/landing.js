// The landing page stays viewable either way. Signed in, the button is the way
// back into the app and the page says who is signed in; signed out, the button
// starts Google.

const startButton = document.getElementById("start-btn");
const sessionNote = document.getElementById("hero-session");

function dashboardUrl() {
  return rxProfile?.semester ? `home.html?semester=${rxProfile.semester}` : "onboarding.html";
}

startButton.addEventListener("click", () => {
  if (rxSession) {
    location.assign(dashboardUrl());
    return;
  }
  void signInWithGoogle();
});

rxAuthReady.then(() => {
  if (!rxSession) return;
  const name = rxProfile?.full_name?.trim();
  sessionNote.textContent = name ? `Signed in as ${name}` : "You are signed in";
  sessionNote.hidden = false;
  startButton.textContent = rxProfile?.semester ? "Continue to your dashboard" : "Finish setting up";
});
