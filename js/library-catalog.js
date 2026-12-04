async function loadCatalog(semester) {
  await loadScript(`content/${semester}/catalog.js`);
  const catalog = window.libraryCatalog;
  if (catalog?.semester !== semester || !Array.isArray(catalog.lectures)) {
    throw new Error(`Library catalog for Semester ${semester} is invalid.`);
  }
  return catalog;
}
