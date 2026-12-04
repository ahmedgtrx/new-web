function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.addEventListener("load", () => {
      script.remove();
      resolve();
    });
    script.addEventListener("error", () => {
      script.remove();
      reject(new Error(`Could not load ${src}.`));
    });
    document.head.append(script);
  });
}

async function loadSemesterData(semester, file, dataKey, label) {
  if (!window[dataKey]?.[semester]) {
    await loadScript(`content/${semester}/${file}.js`).catch(() => {
      throw new Error(`${label} could not be loaded.`);
    });
  }
  const data = window[dataKey]?.[semester];
  if (!data) throw new Error(`${label} data is invalid.`);
  return data;
}

function createOptionButton(title, countLabel, onClick) {
  const button = document.createElement("button");
  const titleText = document.createElement("span");
  const countText = document.createElement("span");
  button.type = "button";
  button.className = "library-option";
  titleText.className = "library-option-title";
  titleText.textContent = title;
  countText.className = "library-option-count";
  countText.textContent = countLabel;
  button.append(titleText, countText);
  button.addEventListener("click", () => onClick(button));
  return button;
}
