export const DEMO_STORAGE_PREFIX = "nurtured-demo-v1-";
export const PLANNER_DATA_KEY = `${DEMO_STORAGE_PREFIX}planner-data`;

const KEYS = Object.freeze({
  planner: PLANNER_DATA_KEY,
  account: `${DEMO_STORAGE_PREFIX}account`,
  settings: `${DEMO_STORAGE_PREFIX}settings`,
  setupComplete: `${DEMO_STORAGE_PREFIX}setup-complete`,
  setupDraft: `${DEMO_STORAGE_PREFIX}setup-draft`,
  setupStatus: `${DEMO_STORAGE_PREFIX}setup-status`,
  children: `${DEMO_STORAGE_PREFIX}children`,
  subjects: `${DEMO_STORAGE_PREFIX}subjects`,
  lessons: `${DEMO_STORAGE_PREFIX}lessons`,
  progress: `${DEMO_STORAGE_PREFIX}progress`,
});

export const DEMO_SESSION_PREFIX = "nurtured-demo-session-v1-";
export const ACTIVE_PAGE_KEY = `${DEMO_SESSION_PREFIX}active-page`;
export const HELP_SECTION_KEY = `${DEMO_SESSION_PREFIX}help-section`;

function localNoon(value = new Date()) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
}

function addDays(value, amount) {
  const date = localNoon(value);
  date.setDate(date.getDate() + amount);
  return date;
}

function isoDate(value) {
  const date = localNoon(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function mondayFor(value) {
  const date = localNoon(value);
  const offset = (date.getDay() + 6) % 7;
  return addDays(date, -offset);
}

const subject = (displayName, color, duration, frequency) => ({
  displayName,
  curriculum: "Demo curriculum",
  color,
  duration,
  frequency,
});

export function createDemoSnapshot(now = new Date()) {
  const today = localNoon(now);
  const monday = mondayFor(today);
  const year = today.getFullYear();
  const children = [
    { id: "demo-avery", name: "Avery", grade: "3rd Grade", age: 8 },
    { id: "demo-riley", name: "Riley", grade: "6th Grade", age: 11 },
  ];
  const subjectsByChild = {
    "demo-avery": {
      math: subject("Math", "#B98272", 30, 4),
      reading: subject("Reading", "#82947A", 30, 4),
      science: subject("Science", "#A98974", 45, 3),
      art: subject("Art", "#C8A45E", 40, 2),
    },
    "demo-riley": {
      math: subject("Math", "#B98272", 40, 4),
      languageArts: subject("Language Arts", "#859BA5", 35, 4),
      reading: subject("Reading", "#82947A", 40, 5),
      science: subject("Science", "#A98974", 45, 3),
    },
  };
  const schoolYear = {
    name: `${year}–${year + 1} Demo School Year`,
    start: isoDate(addDays(today, -30)),
    end: isoDate(addDays(today, 300)),
    firstDay: "Monday",
    timeZone: "America/Chicago",
  };
  const schedule = {
    days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    startTime: "09:00",
    duration: 30,
    showWeekends: false,
  };
  const setup = {
    schoolYear,
    schedule,
    child: children[0],
    subjects: subjectsByChild[children[0].id],
  };
  const lessons = [
    {
      id: "demo-multiplication",
      childId: "demo-avery",
      child: "Avery",
      subjectKey: "math",
      subject: "Math",
      title: "Multiplication practice",
      date: isoDate(monday),
      startTime: "09:00",
      duration: 30,
      notes: "Sample lesson",
      status: "Completed",
      color: "#B98272",
    },
    {
      id: "demo-reading",
      childId: "demo-riley",
      child: "Riley",
      subjectKey: "reading",
      subject: "Reading",
      title: "Reading chapter 3",
      date: isoDate(addDays(monday, 1)),
      startTime: "09:30",
      duration: 40,
      notes: "Sample lesson",
      status: "Completed",
      color: "#82947A",
    },
    {
      id: "demo-science",
      childId: "demo-avery",
      child: "Avery",
      subjectKey: "science",
      subject: "Science",
      title: "Science observation journal",
      date: isoDate(today),
      startTime: "10:15",
      duration: 45,
      notes: "Record one outdoor observation.",
      status: "Planned",
      color: "#A98974",
    },
    {
      id: "demo-vocabulary",
      childId: "demo-riley",
      child: "Riley",
      subjectKey: "languageArts",
      subject: "Language Arts",
      title: "Vocabulary review",
      date: isoDate(addDays(monday, 3)),
      startTime: "11:00",
      duration: 25,
      notes: "Sample lesson",
      status: "Planned",
      color: "#859BA5",
    },
    {
      id: "demo-watercolor",
      childId: "demo-avery",
      child: "Avery",
      subjectKey: "art",
      subject: "Art",
      title: "Watercolor nature study",
      date: isoDate(addDays(monday, 4)),
      startTime: "13:00",
      duration: 40,
      notes: "Sample lesson",
      status: "Planned",
      color: "#C8A45E",
    },
  ];
  const account = {
    firstName: "Taylor",
    displayName: "Taylor",
  };
  const planner = {
    app: "Nurtured Learning Planner Interactive Demo",
    demoSchemaVersion: 1,
    schemaVersion: 2,
    updatedAt: new Date(now).toISOString(),
    setup,
    children,
    subjects: setup.subjects,
    subjectsByChild,
    lessons,
    progress: { completedLessons: 2, plannedLessons: 5, completedMinutes: 70 },
    checklist: {
      schoolYear: true,
      firstChild: true,
      subjects: true,
      firstLesson: true,
      completedLesson: true,
    },
  };
  const settings = {
    account,
    schoolYear,
    schedule,
    preferences: { theme: "light", chartRange: "4 weeks" },
  };
  return { planner, account, settings, setup };
}

function writeSnapshot(snapshot) {
  localStorage.setItem(KEYS.planner, JSON.stringify(snapshot.planner));
  localStorage.setItem(KEYS.account, JSON.stringify(snapshot.account));
  localStorage.setItem(KEYS.settings, JSON.stringify(snapshot.settings));
  localStorage.setItem(KEYS.setupComplete, JSON.stringify(snapshot.setup));
  localStorage.setItem(KEYS.setupDraft, JSON.stringify(snapshot.setup));
  localStorage.setItem(KEYS.setupStatus, JSON.stringify({ completed: true, currentStep: 6, resetConfirmed: false }));
  localStorage.setItem(KEYS.children, JSON.stringify(snapshot.planner.children));
  localStorage.setItem(KEYS.subjects, JSON.stringify(snapshot.planner.subjectsByChild));
  localStorage.setItem(KEYS.lessons, JSON.stringify(snapshot.planner.lessons));
  localStorage.setItem(KEYS.progress, JSON.stringify(snapshot.planner.progress));
  return snapshot;
}

export function clearDemoStorage() {
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(DEMO_STORAGE_PREFIX)) localStorage.removeItem(key);
  }
  for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
    const key = sessionStorage.key(index);
    if (key?.startsWith(DEMO_SESSION_PREFIX)) sessionStorage.removeItem(key);
  }
}

export function resetDemoState(now = new Date()) {
  clearDemoStorage();
  sessionStorage.setItem(ACTIVE_PAGE_KEY, "Today");
  return writeSnapshot(createDemoSnapshot(now));
}

export function ensureDemoState(now = new Date()) {
  try {
    const planner = JSON.parse(localStorage.getItem(KEYS.planner));
    if (
      planner?.demoSchemaVersion === 1
      && planner?.schemaVersion === 2
      && Array.isArray(planner.children)
      && Array.isArray(planner.lessons)
      && planner.subjectsByChild
    ) return planner;
  } catch {}
  return resetDemoState(now).planner;
}

export const DEMO_STORAGE_KEYS = KEYS;
