async function loadScheduleData(semester) {
  await loadScript(`content/${semester}/schedule.js`).catch(() => {
    throw new Error(`Schedule data for Semester ${semester} could not be loaded.`);
  });
  if (window.scheduleData?.semester !== semester) {
    throw new Error(`Schedule data for Semester ${semester} is invalid.`);
  }
  return window.scheduleData;
}
