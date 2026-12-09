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

// The label is decided by a state on <html>, so the button shows the right
// words without a swap. The answer is remembered for the next visit's first
// frame; the button keeps one width for all three labels.
function setCtaState(state) {
  document.documentElement.setAttribute("data-cta", state);
  try {
    localStorage.setItem("rxflow-landing-cta", state);
  } catch {
    // The label still applies for this visit.
  }
}

rxAuthReady.then(() => {
  setCtaState(!rxSession ? "find" : (rxProfile?.semester ? "continue" : "finish"));
  if (!rxSession) return;
  const name = rxProfile?.full_name?.trim();
  sessionNote.textContent = name ? `Signed in as ${name}` : "You are signed in";
});
