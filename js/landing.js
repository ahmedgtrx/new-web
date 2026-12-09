// The landing page. Signed in with a semester: go straight in.
// Not signed in: leave the page alone, the button starts Google.

rxAuthReady.then(() => {
  if (!rxSession) return;
  if (rxProfile?.semester) location.replace(`home.html?semester=${rxProfile.semester}`);
  else location.replace("onboarding.html");
});

document.getElementById("start-btn").addEventListener("click", () => void signInWithGoogle());
