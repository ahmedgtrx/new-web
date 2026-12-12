const startButton = document.getElementById("start-btn");
rxAuthReady.then(() => {
  startButton.disabled = false;
  if (authFailed) {
    startButton.textContent = "Retry sign-in";
    startButton.onclick = () => location.reload();
    return;
  }
  if (rxSession) {
    const name = rxProfile.full_name?.trim();
    document.getElementById("hero-session").textContent = name ? "Signed in as " + name : "You are signed in";
    startButton.textContent = rxProfile.semester ? "Continue to your dashboard" : "Finish setting up";
    startButton.onclick = () => location.assign(dashboardUrl());
    return;
  }
  startButton.textContent = "Find your flow";
  startButton.onclick = async () => {
    startButton.disabled = true;
    try { await signInWithGoogle(); }
    catch {
      startButton.disabled = false;
      showRetry("Could not start Google sign-in.");
    }
  };
});
