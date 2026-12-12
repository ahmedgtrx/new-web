import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptFolder = path.dirname(fileURLToPath(import.meta.url));
const projectFolder = path.dirname(scriptFolder);
const sourceFolder = process.argv[2] ?? process.env.RXFLOW_SCHEDULES;
if (!sourceFolder) throw new Error("Pass a schedules directory or set RXFLOW_SCHEDULES.");

const sourceConfigs = [
  { semester: "101", lectures: "SECTION_101_LECTURE_SESSIONS", practicals: "SECTION_101_PRACTICAL_SESSIONS", metadata: "SECTION_101_METADATA" },
  { semester: "102", lectures: "SECTION_102_LECTURE_SESSIONS", practicals: "SECTION_102_PRACTICAL_SESSIONS", common: "SECTION_102_COMMON_ACTIVITIES", metadata: "SECTION_102_METADATA" },
  { semester: "201", lectures: "SECTION_201_LECTURE_SESSIONS", practicals: "SECTION_201_PRACTICAL_SESSIONS", common: "SECTION_201_COMMON_ACTIVITIES", metadata: "SECTION_201_METADATA" },
  { semester: "202", lectures: "SECTION_202_LECTURE_SESSIONS", practicals: "SECTION_202_PRACTICAL_SESSIONS", metadata: "SECTION_202_METADATA" },
  { semester: "301", lectures: "SECTION_301_LECTURE_SESSIONS", practicals: "SECTION_301_PRACTICAL_SESSIONS", common: "SECTION_301_COMMON_ACTIVITIES", metadata: "SECTION_301_METADATA" }
];

function normalizeEntry(entry, kind) {
  return {
    id: entry.id,
    kind,
    group: entry.group ?? null,
    day: entry.dayLabel,
    start: entry.start ?? entry.startTime,
    end: entry.end ?? entry.endTime,
    subject: entry.title ?? entry.subject,
    location: entry.location ?? ""
  };
}

async function writeSchedule(schedule) {
  const semesterFolder = path.join(projectFolder, "content", schedule.semester);
  await mkdir(semesterFolder, { recursive: true });
  const output = `window.scheduleData = ${JSON.stringify(schedule, null, 2)};\n`;
  await writeFile(path.join(semesterFolder, "schedule.js"), output, "utf8");
}

for (const config of sourceConfigs) {
  const sourcePath = path.join(sourceFolder, `section${config.semester}Schedule.js`);
  const source = await import(pathToFileURL(sourcePath).href);
  const metadata = source[config.metadata];
  const lectures = source[config.lectures].map(entry => normalizeEntry(entry, "lecture"));
  const practicals = source[config.practicals].map(entry => normalizeEntry(entry, "practical"));
  const common = config.common
    ? source[config.common].map(entry => normalizeEntry(entry, "practical"))
    : [];

  await writeSchedule({
    semester: config.semester,
    lectureGroups: [...(metadata.lectureGroups ?? [])],
    practicalGroups: [...(metadata.practicalGroups ?? [])],
    practicalLabel: "Practicals",
    entries: [...lectures, ...practicals, ...common]
  });
}

const schedule402Path = path.join(projectFolder, "content", "402", "schedule.js");
const schedule402Source = await readFile(schedule402Path, "utf8");
const currentContext = { window: {} };
vm.runInNewContext(schedule402Source, currentContext);

let schedule402Entries = currentContext.window.scheduleData?.entries;
if (!schedule402Entries) {
  const legacyContext = { result: null };
  vm.runInNewContext(`${schedule402Source}\nresult = scheduleEntries;`, legacyContext);
  schedule402Entries = legacyContext.result.map(entry => normalizeEntry(
    { ...entry, dayLabel: entry.day },
    entry.type === "lecture" ? "lecture" : "practical"
  ));
}

await writeSchedule({
  semester: "402",
  lectureGroups: [],
  practicalGroups: ["A", "B"],
  practicalLabel: "Clinical rounds",
  entries: schedule402Entries
});
