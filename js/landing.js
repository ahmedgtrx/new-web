(() => {
  const params = new URLSearchParams(location.search);
  // Existing dashboard bookmarks used index.html with a semester query.
  if (params.has("semester") && location.hash !== "#landing") {
    location.replace(`home.html${location.search}`);
  } else if (params.has("semester")) {
    document.querySelector(".premium-cta").href = `home.html${location.search}`;
  }
})();
