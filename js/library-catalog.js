async function loadCatalog(semester, { fresh = false } = {}) {
  const source = `content/${semester}/catalog.js`;
  await loadScript(fresh ? `${source}?v=${Date.now()}` : source);
  const catalog = window.libraryCatalog;
  if (catalog?.semester !== semester || !Array.isArray(catalog.lectures)) {
    throw new Error(`Library catalog for Semester ${semester} is invalid.`);
  }
  return catalog;
}
