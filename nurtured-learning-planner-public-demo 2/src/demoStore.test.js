import { beforeEach, describe, expect, it } from "vitest";
import {
  ACTIVE_PAGE_KEY,
  DEMO_SESSION_PREFIX,
  DEMO_STORAGE_KEYS,
  DEMO_STORAGE_PREFIX,
  clearDemoStorage,
  createDemoSnapshot,
  ensureDemoState,
  resetDemoState,
} from "./demoStore.js";

const fixedNow = new Date(2026, 7, 24, 10, 30, 0);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("isolated interactive demo state", () => {
  it("creates only Taylor, Avery, and Riley as fictional people", () => {
    const snapshot = createDemoSnapshot(fixedNow);
    expect(snapshot.account.displayName).toBe("Taylor");
    expect(snapshot.planner.children.map(({ name, grade }) => [name, grade])).toEqual([
      ["Avery", "3rd Grade"],
      ["Riley", "6th Grade"],
    ]);
  });

  it("includes the five named sample lessons", () => {
    const titles = createDemoSnapshot(fixedNow).planner.lessons.map((lesson) => lesson.title);
    expect(titles).toEqual([
      "Multiplication practice",
      "Reading chapter 3",
      "Science observation journal",
      "Vocabulary review",
      "Watercolor nature study",
    ]);
  });

  it("includes all required sample subjects", () => {
    const maps = Object.values(createDemoSnapshot(fixedNow).planner.subjectsByChild);
    const names = new Set(maps.flatMap((subjects) => Object.values(subjects).map((subject) => subject.displayName)));
    expect(names).toEqual(new Set(["Math", "Language Arts", "Reading", "Science", "Art"]));
  });

  it("contains both planned and completed lessons with durations", () => {
    const lessons = createDemoSnapshot(fixedNow).planner.lessons;
    expect(new Set(lessons.map((lesson) => lesson.status))).toEqual(new Set(["Planned", "Completed"]));
    expect(lessons.every((lesson) => Number(lesson.duration) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(lesson.date))).toBe(true);
  });

  it("seeds a valid demo schema and opens Today", () => {
    const planner = resetDemoState(fixedNow).planner;
    expect(planner.demoSchemaVersion).toBe(1);
    expect(JSON.parse(localStorage.getItem(DEMO_STORAGE_KEYS.planner))).toEqual(planner);
    expect(sessionStorage.getItem(ACTIVE_PAGE_KEY)).toBe("Today");
  });

  it("repairs corrupt demo data with the original sample", () => {
    localStorage.setItem(DEMO_STORAGE_KEYS.planner, "{not-json");
    expect(ensureDemoState(fixedNow).children.map((child) => child.name)).toEqual(["Avery", "Riley"]);
  });

  it("repairs incompatible demo schemas", () => {
    localStorage.setItem(DEMO_STORAGE_KEYS.planner, JSON.stringify({ demoSchemaVersion: 99, children: [] }));
    expect(ensureDemoState(fixedNow).demoSchemaVersion).toBe(1);
  });

  it("never removes storage belonging to the real planner", () => {
    localStorage.setItem("nurtured-planner-data", "owner-planner-must-remain");
    localStorage.setItem(`${DEMO_STORAGE_PREFIX}temporary`, "demo");
    sessionStorage.setItem(`${DEMO_SESSION_PREFIX}temporary`, "demo");
    clearDemoStorage();
    expect(localStorage.getItem("nurtured-planner-data")).toBe("owner-planner-must-remain");
    expect(localStorage.getItem(`${DEMO_STORAGE_PREFIX}temporary`)).toBeNull();
    expect(sessionStorage.getItem(`${DEMO_SESSION_PREFIX}temporary`)).toBeNull();
  });

  it("restores the original sample after demo changes", () => {
    resetDemoState(fixedNow);
    const changed = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEYS.planner));
    changed.children.push({ id: "temporary", name: "Temporary", grade: "4th Grade" });
    localStorage.setItem(DEMO_STORAGE_KEYS.planner, JSON.stringify(changed));
    const restored = resetDemoState(fixedNow).planner;
    expect(restored.children.map((child) => child.name)).toEqual(["Avery", "Riley"]);
  });
});
