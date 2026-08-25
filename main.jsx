import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createPortal, flushSync } from "react-dom";
import * as I from "lucide-react";
import "./styles.css";
import {
  ACTIVE_PAGE_KEY,
  HELP_SECTION_KEY,
  PLANNER_DATA_KEY,
  ensureDemoState,
  resetDemoState,
} from "./demoStore.js";

const OFFLINE_MESSAGE = "This interactive demo stores changes only in this browser.";
const requireOnlinePlannerMutation = () => true;
const queuePersistentPlannerWrite = () => Promise.resolve();

const nav = [
  ["Today", I.House],
  ["Children", I.Users],
  ["Planner", I.CalendarDays],
  ["Lessons", I.BookOpen],
  ["Progress", I.ChartNoAxesColumnIncreasing],
  ["Help", I.CircleHelp],
];
const APP_PAGE_NAMES = new Set(nav.map(([name]) => name));

export function loadActivePage() {
  const savedPage = sessionStorage.getItem(ACTIVE_PAGE_KEY);
  return APP_PAGE_NAMES.has(savedPage) ? savedPage : "Today";
}

const subjects = [
  ["Math", "#B98272"],
  ["Language Arts", "#859BA5"],
  ["Reading", "#82947A"],
  ["Writing", "#C8A45E"],
  ["Science", "#A98974"],
];
export const ETSY_SHOP_URL = "https://studioakcire.etsy.com/";

function BranchMark({ decorative = false }) {
  return (
    <svg
      className="leaf"
      viewBox="0 0 32 32"
      aria-hidden={decorative || undefined}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Two-leaf botanical branch"}
    >
      <path d="M8 25c5-6 9-12 15-19" />
      <path d="M14.5 15.8C9.7 16.1 7.2 13.7 7 9c4.7-.3 7.6 2.1 7.5 6.8Z" />
      <path d="M18.4 11.2c.3-4.5 2.8-7 7.4-7.2.1 4.6-2.4 7.1-7.4 7.2Z" />
    </svg>
  );
}

function Logo() {
  return (
    <div className="logo">
      <BranchMark decorative />
      <div>
        <b>Nurtured Learning</b>
        <small>HOMESCHOOL PLANNER</small>
      </div>
    </div>
  );
}
function Button({ children, variant = "", className = "", ...p }) {
  return (
    <button className={`btn ${variant} ${className}`.trim()} {...p}>
      {children}
    </button>
  );
}
function HelpLink({ onClick }) {
  return (
    <button className="help-link" aria-label="Need help with this page?" onClick={onClick}>
      <I.CircleHelp /> <span>Need help with this page?</span>
    </button>
  );
}
function EtsyShopLink({ className = "", onBeforeNavigate }) {
  const handleNavigation = () => {
    onBeforeNavigate?.();
  };
  const contents = (
    <>
      <I.ExternalLink aria-hidden="true" />
      <span>Get the full planner on Etsy</span>
    </>
  );
  return (
    <a
      className={`etsy-shop-link ${className}`.trim()}
      href={ETSY_SHOP_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Get the full planner on Etsy (opens in a new tab)"
      onClick={handleNavigation}
    >
      {contents}
    </a>
  );
}
function Field({ label, children, error, id: providedId, ...p }) {
  const reactId = useId();
  const controlId = providedId || `field-${reactId.replace(/:/g, "")}`;
  const errorId = `${String(label).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-error`;
  const directControl = React.isValidElement(children)
    && ["input", "select", "textarea"].includes(children.type);
  const control = children
    ? (directControl ? React.cloneElement(children, { id: children.props.id || controlId }) : children)
    : (
      <input
        {...p}
        id={controlId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
    );
  return (
    <div className="field" data-field-owner={directControl || !children ? controlId : undefined}>
      {directControl || !children
        ? <label className="field-label" htmlFor={controlId}>{label}</label>
        : <span className="field-label">{label}</span>}
      {control}
      {error && (
        <small className="field-error inline" id={errorId} role="alert">
          <I.CircleAlert /> {error}
        </small>
      )}
    </div>
  );
}

const fallbackAccount = {
  firstName: "",
  displayName: "",
};

function accountDisplayName(account = {}) {
  return String(account.displayName || account.firstName || "").trim();
}

function loadAccount() {
  try {
    const saved = JSON.parse(localStorage.getItem("nurtured-demo-v1-account"));
    if (saved) return { ...fallbackAccount, ...saved };
    const legacy = JSON.parse(localStorage.getItem("nurtured-demo-v1-settings"));
    if (legacy?.account) {
      const migrated = {
        ...fallbackAccount,
        ...legacy.account,
        displayName: legacy.account.firstName || fallbackAccount.displayName,
      };
      localStorage.setItem("nurtured-demo-v1-account", JSON.stringify(migrated));
      return migrated;
    }
  } catch {}
  return fallbackAccount;
}

function readStoredJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function emptyProgress() {
  return { completedLessons: 0, plannedLessons: 0, completedMinutes: 0 };
}

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isSchoolYearComplete(schoolYear) {
  if (!schoolYear?.name?.trim()) return false;
  if (!isValidIsoDate(schoolYear.start) || !isValidIsoDate(schoolYear.end))
    return false;
  return schoolYear.end > schoolYear.start;
}

function suggestedSchoolYearName(start, end) {
  const startYear = isValidIsoDate(start) ? start.slice(0, 4) : "";
  const endYear = isValidIsoDate(end) ? end.slice(0, 4) : "";
  if (startYear && endYear) return `${startYear}–${endYear} School Year`;
  if (startYear) return `${startYear} School Year`;
  return "";
}

function buildPlannerData(setup, existing = null) {
  const child = setup?.child?.skipped || !setup?.child?.name
    ? null
    : { ...setup.child, id: setup.child.id || crypto.randomUUID() };
  const children = existing?.children || (child ? [child] : []);
  const subjectsByChild =
    existing?.subjectsByChild ||
    (child ? { [child.id]: setup?.subjects || {} } : {});
  return {
    app: "Nurtured Learning Planner",
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
    setup,
    children,
    subjects: setup?.subjects || {},
    subjectsByChild,
    lessons: existing?.lessons || [],
    progress: existing?.progress || emptyProgress(),
    checklist: existing?.checklist || {
      schoolYear: isSchoolYearComplete(setup?.schoolYear),
      firstChild: Boolean(setup?.child?.name && !setup?.child?.skipped),
      subjects: Boolean(Object.keys(setup?.subjects || {}).length),
      firstLesson: false,
      completedLesson: false,
    },
  };
}

function loadPlannerData() {
  const canonical = readStoredJson(PLANNER_DATA_KEY);
  if (canonical?.setup) {
    const children = (canonical.children || []).map((child) => ({
      ...child,
      id: child.id || crypto.randomUUID(),
    }));
    const firstChild = children[0];
    const normalized = {
      ...canonical,
      children,
      subjectsByChild:
        canonical.subjectsByChild ||
        (firstChild ? { [firstChild.id]: canonical.subjects || {} } : {}),
    };
    if (JSON.stringify(normalized) !== JSON.stringify(canonical))
      localStorage.setItem(PLANNER_DATA_KEY, JSON.stringify(normalized));
    return normalized;
  }
  const setup = readStoredJson("nurtured-demo-v1-setup-complete");
  if (!setup) return null;
  const sampleTitles = new Set([
    "Counting by 5s",
    "Wind Speed Measurement",
    "Fractions review",
    "Independent reading",
  ]);
  const migratedLessons = (readStoredJson("nurtured-demo-v1-lessons") || []).filter(
    (lesson) => !sampleTitles.has(lesson?.title),
  );
  const migrated = buildPlannerData(setup, {
    lessons: migratedLessons,
    progress: readStoredJson("nurtured-demo-v1-progress") || emptyProgress(),
  });
  localStorage.setItem(PLANNER_DATA_KEY, JSON.stringify(migrated));
  return migrated;
}

function persistCompletedSetup(setup) {
  if (!requireOnlinePlannerMutation()) throw new Error(OFFLINE_MESSAGE);
  const existing = loadPlannerData();
  const existingChildren = existing?.children || [];
  const existingSubjectsByChild = existing?.subjectsByChild || {};
  let children = existingChildren;
  let subjectsByChild = existingSubjectsByChild;

  if (!setup.child?.skipped && setup.child?.name?.trim()) {
    if (existingChildren.length) {
      const childId = setup.child.id;
      const childIndex = existingChildren.findIndex(
        (child) => child.id === childId,
      );
      if (!childId || childIndex < 0) {
        throw new Error(
          "We couldn’t safely match this child to the saved planner. No changes were saved. Return to Children and try again.",
        );
      }
      const savedChild = existingChildren[childIndex];
      const updatedChild = {
        ...savedChild,
        ...setup.child,
        id: savedChild.id,
        skipped: false,
      };
      children = existingChildren.map((child, index) =>
        index === childIndex ? updatedChild : child,
      );

      const savedSubjects = existingSubjectsByChild[childId] || {};
      const submittedSubjects = setup.subjects || {};
      // Guided setup can submit only the subjects currently represented in its
      // form. Treat that payload as an update, never as authority to delete
      // already-persisted subjects for the child.
      const updatedSubjects = Object.entries(submittedSubjects).reduce(
        (allSubjects, [key, subject]) => ({
          ...allSubjects,
          [key]: JSON.stringify(savedSubjects[key]) === JSON.stringify(subject)
            ? savedSubjects[key]
            : { ...(savedSubjects[key] || {}), ...subject },
        }),
        { ...savedSubjects },
      );
      subjectsByChild = {
        ...existingSubjectsByChild,
        [childId]: updatedSubjects,
      };
    } else {
      const child = { ...setup.child, id: setup.child.id || crypto.randomUUID() };
      children = [child];
      subjectsByChild = { [child.id]: setup.subjects || {} };
    }
  }

  const firstChild = children[0] || null;
  const nextSetup = {
    ...setup,
    child: firstChild
      ? { ...firstChild, skipped: false }
      : { skipped: true, name: "", grade: "", age: "" },
    subjects: firstChild ? subjectsByChild[firstChild.id] || {} : {},
  };
  const canonical = buildPlannerData(nextSetup, {
    ...(existing || {}),
    children,
    subjectsByChild,
    lessons: existing?.lessons || [],
    progress: existing?.progress || emptyProgress(),
    checklist: existing?.checklist,
  });
  canonical.children = children;
  canonical.subjectsByChild = subjectsByChild;
  canonical.subjects = nextSetup.subjects;
  canonical.setup = nextSetup;
  const settings = readStoredJson("nurtured-demo-v1-settings") || {};
  const nextSettings = {
    ...settings,
    schoolYear: nextSetup.schoolYear,
    schedule: nextSetup.schedule,
  };
  localStorage.setItem(PLANNER_DATA_KEY, JSON.stringify(canonical));
  localStorage.setItem("nurtured-demo-v1-setup-complete", JSON.stringify(nextSetup));
  localStorage.setItem("nurtured-demo-v1-setup-draft", JSON.stringify(nextSetup));
  localStorage.setItem("nurtured-demo-v1-settings", JSON.stringify(nextSettings));
  localStorage.setItem("nurtured-demo-v1-children", JSON.stringify(canonical.children));
  localStorage.setItem(
    "nurtured-demo-v1-subjects",
    JSON.stringify(canonical.subjectsByChild),
  );
  localStorage.setItem(
    "nurtured-demo-v1-lessons",
    JSON.stringify(canonical.lessons || []),
  );
  localStorage.setItem(
    "nurtured-demo-v1-progress",
    JSON.stringify(canonical.progress || emptyProgress()),
  );
  queuePersistentPlannerWrite();
  return canonical;
}

function persistPlannerData(planner) {
  if (!requireOnlinePlannerMutation()) return loadPlannerData();
  const children = planner.children || [];
  const firstChild = children[0];
  const subjectsByChild = planner.subjectsByChild || {};
  const nextSetup = {
    ...(planner.setup || {}),
    child: firstChild
      ? { ...firstChild, skipped: false }
      : { skipped: true, name: "", grade: "", age: "" },
    subjects: firstChild ? subjectsByChild[firstChild.id] || {} : {},
  };
  const next = {
    ...planner,
    updatedAt: new Date().toISOString(),
    setup: nextSetup,
    children,
    subjects: nextSetup.subjects,
    subjectsByChild,
    checklist: {
      ...(planner.checklist || {}),
      firstChild: children.length > 0,
      subjects: Object.values(subjectsByChild).some(
        (items) => Object.keys(items || {}).length > 0,
      ),
    },
  };
  localStorage.setItem(PLANNER_DATA_KEY, JSON.stringify(next));
  localStorage.setItem("nurtured-demo-v1-setup-complete", JSON.stringify(nextSetup));
  localStorage.setItem("nurtured-demo-v1-setup-draft", JSON.stringify(nextSetup));
  localStorage.setItem("nurtured-demo-v1-children", JSON.stringify(children));
  localStorage.setItem("nurtured-demo-v1-subjects", JSON.stringify(subjectsByChild));
  localStorage.setItem("nurtured-demo-v1-lessons", JSON.stringify(next.lessons || []));
  localStorage.setItem("nurtured-demo-v1-progress", JSON.stringify(next.progress || emptyProgress()));
  queuePersistentPlannerWrite();
  return next;
}

function persistSchedulePreferences(values) {
  if (!requireOnlinePlannerMutation()) return null;
  const planner = loadPlannerData();
  if (!planner?.setup) return null;
  const currentSchedule = planner.setup.schedule || {};
  const nextSchedule = { ...currentSchedule, ...values };
  const storedSettings = readStoredJson("nurtured-demo-v1-settings") || {};
  localStorage.setItem("nurtured-demo-v1-settings", JSON.stringify({
    ...storedSettings,
    schedule: { ...(storedSettings.schedule || currentSchedule), ...values },
  }));
  return persistPlannerData({
    ...planner,
    setup: { ...planner.setup, schedule: nextSchedule },
  });
}

function hasValidPlannerConfiguration() {
  const completed = readStoredJson("nurtured-demo-v1-setup-complete");
  const draft = readStoredJson("nurtured-demo-v1-setup-draft");
  const settings = readStoredJson("nurtured-demo-v1-settings");
  const setup = completed || draft;
  return Boolean(
    completed ||
    setup?.schoolYear?.name ||
    setup?.schoolYear?.start ||
    setup?.schedule?.days?.length ||
    setup?.child?.name ||
    Object.keys(setup?.subjects || {}).length ||
    settings?.schoolYear?.name ||
    settings?.schoolYear?.start ||
    settings?.schedule?.days?.length,
  );
}

function initializeSetupStatus() {
  const stored = readStoredJson("nurtured-demo-v1-setup-status");
  if (stored && typeof stored.completed === "boolean") {
    return { currentStep: 1, ...stored, migrated: false };
  }
  const completed = hasValidPlannerConfiguration();
  const status = {
    completed,
    currentStep: completed ? 6 : 1,
    resetConfirmed: false,
  };
  localStorage.setItem("nurtured-demo-v1-setup-status", JSON.stringify(status));
  return { ...status, migrated: completed };
}

const resetScrollPositionsNow = () => {
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  document.documentElement.scrollTop = 0;
  document.documentElement.scrollLeft = 0;
  document.body.scrollTop = 0;
  document.body.scrollLeft = 0;
  document
    .querySelectorAll(".app, .main, .content")
    .forEach((container) => {
      container.scrollTop = 0;
      container.scrollLeft = 0;
    });
};

const resetNavigationScroll = () => {
  resetScrollPositionsNow();
};

const isMobileTextEntry = (element) => Boolean(
  element?.matches?.('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="number"], input[type="tel"], input[type="url"]'),
);

function useMobilePageFocusStability(enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    const viewport = window.visualViewport;
    let session = null;
    const scrollOwner = () => document.scrollingElement || document.documentElement;
    const focusIn = (event) => {
      if (!isMobileTextEntry(event.target) || event.target.closest(".help-modal")) return;
      const owner = scrollOwner();
      session = {
        element: event.target,
        scrollTop: owner.scrollTop,
        scrollLeft: owner.scrollLeft,
        viewportHeight: viewport?.height || window.innerHeight,
        pendingRestore: false,
      };
      document.documentElement.dataset.mobileFocusSession = "active";
    };
    const restore = () => {
      if (!session?.pendingRestore) return;
      const owner = scrollOwner();
      owner.scrollTop = session.scrollTop;
      owner.scrollLeft = session.scrollLeft;
      document.body.scrollLeft = 0;
      delete document.documentElement.dataset.mobileFocusSession;
      session = null;
    };
    const focusOut = () => {
      if (!session) return;
      session.pendingRestore = true;
      queueMicrotask(() => {
        if (isMobileTextEntry(document.activeElement)) return;
        if (!viewport || viewport.height >= session.viewportHeight - 2) restore();
      });
    };
    document.addEventListener("focusin", focusIn, true);
    document.addEventListener("focusout", focusOut, true);
    return () => {
      document.removeEventListener("focusin", focusIn, true);
      document.removeEventListener("focusout", focusOut, true);
      delete document.documentElement.dataset.mobileFocusSession;
    };
  }, [enabled]);
}

ensureDemoState();

function DemoNoticeBar({ onReset }) {
  return (
    <section className="demo-notice-bar" aria-label="Interactive Demo information">
      <div>
        <span className="demo-label">Interactive Demo</span>
        <p>
          Explore the planner with sample information. Changes in this demo are temporary and are not connected to a real account.
        </p>
      </div>
      <button type="button" className="demo-reset-button" onClick={onReset}>
        <I.RotateCcw aria-hidden="true" /> Reset Demo
      </button>
    </section>
  );
}

function DemoPurchaseCallout({ closeOverlays }) {
  return (
    <section className="demo-purchase-callout" aria-labelledby="demo-purchase-title">
      <div>
        <p className="eyebrow">READY WHEN YOU ARE</p>
        <h2 id="demo-purchase-title">Ready to start your own planner?</h2>
        <p>
          Purchase Nurtured Learning Planner on Etsy to get your own private planner.
        </p>
      </div>
      <EtsyShopLink className="demo-purchase-link" onBeforeNavigate={closeOverlays} />
    </section>
  );
}

function DemoHelp() {
  const [activeCategory, setActiveCategory] = useState(null);
  const categories = [
    [I.Rocket, "Explore the demo", "Try adding children, subjects, and lessons with sample information."],
    [I.CalendarRange, "Plan a week", "Move between weeks and mark a sample lesson complete."],
    [I.ChartNoAxesColumnIncreasing, "Review progress", "Use the child filter to compare sample calculations."],
    [I.ShieldCheck, "Temporary sample data", "Everything stays only in this browser and Reset Demo restores the original sample."],
  ];
  return (
    <>
      <section className="help-hero">
        <p className="eyebrow">DEMO HELP</p>
        <h2>Explore at your own pace</h2>
        <p>No account is needed. All changes are temporary sample data.</p>
      </section>
      <div className="help-grid">
        {categories.map(([Icon, title, description]) => (
          <button
            type="button"
            className={`card ${activeCategory === title ? "selected" : ""}`}
            key={title}
            aria-pressed={activeCategory === title}
            onClick={() => setActiveCategory(activeCategory === title ? null : title)}
          >
            <Icon aria-hidden="true" />
            <div><b>{title}</b><small>{description}</small></div>
            <I.ChevronRight aria-hidden="true" />
          </button>
        ))}
      </div>
      {activeCategory && (
        <section className="support help-category-detail" aria-live="polite">
          <div>
            <p className="eyebrow">SAMPLE DATA</p>
            <h3>{activeCategory}</h3>
            <p>{categories.find(([, title]) => title === activeCategory)?.[2]}</p>
          </div>
          <Button variant="secondary" onClick={() => setActiveCategory(null)}>Close</Button>
        </section>
      )}
    </>
  );
}

function renderDemoPage(page, setPage, options) {
  if (page === "Today") return (
    <Today
      setPage={setPage}
      account={options.account}
      setupComplete
      plannerData={options.plannerData}
      onPlannerChanged={options.plannerChanged}
      helpRequest={options.todayHelpRequest}
      onHelpClosed={options.todayHelpClosed}
    />
  );
  if (page === "Children") return (
    <Children
      setupComplete
      plannerData={options.plannerData}
      onPlannerChanged={options.plannerChanged}
      helpRequest={options.childrenHelpRequest}
      onHelpClosed={options.childrenHelpClosed}
    />
  );
  if (page === "Planner") return (
    <Planner
      plannerData={options.plannerData}
      onPlannerChanged={options.plannerChanged}
      helpRequest={options.plannerHelpRequest}
      onHelpClosed={options.plannerHelpClosed}
    />
  );
  if (page === "Lessons") return (
    <Lessons
      setPage={setPage}
      plannerData={options.plannerData}
      onPlannerChanged={options.plannerChanged}
      helpRequest={options.lessonsHelpRequest}
      onHelpClosed={options.lessonsHelpClosed}
    />
  );
  if (page === "Progress") return <Progress plannerData={options.plannerData} />;
  if (page === "Help") return <DemoHelp />;
  return <Today setPage={setPage} account={options.account} setupComplete plannerData={options.plannerData} />;
}

function DemoMobileNav({ page, setPage, more, setMore, onReset }) {
  const sheet = useRef(null);
  const trigger = useRef(null);
  const items = [
    ["Today", I.House],
    ["Planner", I.CalendarDays],
    ["Lessons", I.BookOpen],
    ["Progress", I.ChartNoAxesColumnIncreasing],
  ];
  useEffect(() => {
    if (!more) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setMore(false);
      requestAnimationFrame(() => trigger.current?.focus());
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [more, setMore]);
  const closeMore = () => {
    setMore(false);
    document.body.style.removeProperty("overflow");
    document.documentElement.style.removeProperty("overflow");
  };
  return (
    <>
      <nav className="mobile-nav" aria-label="Demo navigation">
        {items.map(([name, Icon]) => (
          <button type="button" key={name} className={page === name ? "active" : ""} onClick={() => setPage(name)}>
            <Icon aria-hidden="true" /><span>{name}</span>
          </button>
        ))}
        <button
          type="button"
          ref={trigger}
          className={more || ["Children", "Help"].includes(page) ? "active" : ""}
          aria-expanded={more}
          aria-controls="demo-mobile-more-menu"
          onClick={() => setMore(!more)}
        >
          <I.Menu aria-hidden="true" /><span>More</span>
        </button>
      </nav>
      {more && (
        <div className="more-menu-backdrop" onPointerDown={(event) => event.target === event.currentTarget && closeMore()}>
          <section id="demo-mobile-more-menu" className="more-menu" role="dialog" aria-modal="true" aria-labelledby="demo-more-title" ref={sheet}>
            <header><h2 id="demo-more-title">More</h2><button type="button" aria-label="Close More menu" onClick={closeMore}><I.X /></button></header>
            <button type="button" className={page === "Children" ? "active" : ""} onClick={() => { closeMore(); setPage("Children"); }}>
              <I.Users aria-hidden="true" /><span>Children</span><I.ChevronRight aria-hidden="true" />
            </button>
            <button type="button" className={page === "Help" ? "active" : ""} onClick={() => { closeMore(); setPage("Help"); }}>
              <I.CircleHelp aria-hidden="true" /><span>Help Center</span><I.ChevronRight aria-hidden="true" />
            </button>
            <EtsyShopLink className="mobile-more-shop-link" onBeforeNavigate={closeMore} />
            <button type="button" className="demo-reset-menu-button" onClick={() => { closeMore(); onReset(); }}>
              <I.RotateCcw aria-hidden="true" /><span>Reset Demo</span>
            </button>
          </section>
        </div>
      )}
    </>
  );
}

function DemoApp() {
  const [page, setPage] = useState(loadActivePage);
  const [account, setAccount] = useState(loadAccount);
  const [more, setMore] = useState(false);
  const [storageRevision, setStorageRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [todayHelpRequest, setTodayHelpRequest] = useState(0);
  const [plannerHelpRequest, setPlannerHelpRequest] = useState(0);
  const [lessonsHelpRequest, setLessonsHelpRequest] = useState(0);
  const [childrenHelpRequest, setChildrenHelpRequest] = useState(0);
  useMobilePageFocusStability(true);
  useLayoutEffect(() => resetNavigationScroll(), [page]);
  useEffect(() => {
    sessionStorage.setItem(ACTIVE_PAGE_KEY, page);
  }, [page]);
  const openPage = (nextPage) => {
    const safePage = APP_PAGE_NAMES.has(nextPage) ? nextPage : "Today";
    setMore(false);
    setPage(safePage);
  };
  const closeOverlays = () => {
    setMore(false);
    document.body.style.removeProperty("overflow");
    document.documentElement.style.removeProperty("overflow");
  };
  const resetDemo = () => {
    resetDemoState();
    closeOverlays();
    setAccount(loadAccount());
    setPage("Today");
    setTodayHelpRequest(0);
    setPlannerHelpRequest(0);
    setLessonsHelpRequest(0);
    setChildrenHelpRequest(0);
    setStorageRevision((revision) => revision + 1);
    setNotice("Demo restored to the original sample information.");
    resetNavigationScroll();
  };
  const plannerChanged = () => {
    setStorageRevision((revision) => revision + 1);
    setNotice("Sample data updated in this browser only.");
  };
  const plannerData = loadPlannerData();
  return (
    <div className="app demo-app" data-demo-only="true">
      <aside>
        <Logo />
        <span className="aside-demo-label">Interactive Demo</span>
        <nav>
          {nav.map(([name, Icon]) => (
            <button type="button" key={name} className={page === name ? "active" : ""} onClick={() => openPage(name)}>
              <Icon aria-hidden="true" />{name}
            </button>
          ))}
        </nav>
        <EtsyShopLink className="aside-shop-link" onBeforeNavigate={closeOverlays} />
        <div className="aside-bottom demo-aside-bottom">
          <span className="avatar">T</span>
          <span><b>Taylor</b><small>Sample data</small></span>
          <button type="button" className="demo-aside-reset" aria-label="Reset Demo" title="Reset Demo" onClick={resetDemo}><I.RotateCcw /></button>
        </div>
      </aside>
      <div className="main">
        <DemoNoticeBar onReset={resetDemo} />
        <header>
          <div><p className="eyebrow">NURTURED LEARNING PLANNER · SAMPLE DATA</p><h1>{page}</h1></div>
          <div className="header-actions">
            {page !== "Help" && <HelpLink onClick={() => {
              if (page === "Today") setTodayHelpRequest((value) => value + 1);
              else if (page === "Planner") setPlannerHelpRequest((value) => value + 1);
              else if (page === "Lessons") setLessonsHelpRequest((value) => value + 1);
              else if (page === "Children") setChildrenHelpRequest((value) => value + 1);
              else openPage("Help");
            }} />}
            <span className="avatar small" aria-label="Taylor sample profile">T</span>
          </div>
        </header>
        <div className="content" key={`demo-content-${storageRevision}`}>
          {notice && <div className="settings-notice success" role="status"><I.CheckCircle2 /> {notice}</div>}
          {renderDemoPage(page, openPage, {
            account,
            plannerData,
            plannerChanged,
            todayHelpRequest,
            plannerHelpRequest,
            lessonsHelpRequest,
            childrenHelpRequest,
            todayHelpClosed: () => setTodayHelpRequest(0),
            plannerHelpClosed: () => setPlannerHelpRequest(0),
            lessonsHelpClosed: () => setLessonsHelpRequest(0),
            childrenHelpClosed: () => setChildrenHelpRequest(0),
          })}
          <DemoPurchaseCallout closeOverlays={closeOverlays} />
        </div>
      </div>
      <DemoMobileNav page={page} setPage={openPage} more={more} setMore={setMore} onReset={resetDemo} />
    </div>
  );
}

function captureExteriorState(sourceView = "Demo") {
  return {
    sourceView,
    scrollX: Number(window.scrollX || 0),
    scrollY: Number(window.scrollY || 0),
  };
}

function SettingsModal({
  title,
  onClose,
  children,
  footer = null,
  closeControllerRef = null,
}) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";
    const requestClose = (reason = "close") => onCloseRef.current?.(reason);
    if (closeControllerRef) closeControllerRef.current = requestClose;
    const onKeyDown = (event) => {
      if (event.key === "Escape") requestClose("escape");
    };
    document.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      if (closeControllerRef?.current === requestClose) closeControllerRef.current = null;
      requestAnimationFrame(() => previouslyFocused?.focus?.({ preventScroll: true }));
    };
  }, [closeControllerRef]);

  return createPortal(
    <div
      className="help-modal-backdrop"
      onPointerDown={(event) => event.target === event.currentTarget && onCloseRef.current?.("backdrop")}
    >
      <section
        className="help-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-modal-title"
        ref={dialogRef}
      >
        <div className="help-modal-head">
          <div>
            <p className="eyebrow">INTERACTIVE DEMO · SAMPLE DATA</p>
            <h2 id="demo-modal-title">{title}</h2>
          </div>
          <button ref={closeRef} type="button" aria-label={`Close ${title}`} onClick={() => onCloseRef.current?.("close")}>
            <I.X aria-hidden="true" />
          </button>
        </div>
        <div className="help-modal-body">{children}</div>
        {footer && <div className="help-modal-footer">{footer}</div>}
      </section>
    </div>,
    document.body,
  );
}

const gradeOptions = [
  "Preschool",
  "Pre-K",
  "Kindergarten",
  ...Array.from(
    { length: 12 },
    (_, index) => `${index + 1}${index === 0 ? "st" : index === 1 ? "nd" : index === 2 ? "rd" : "th"} Grade`,
  ),
  "Ungraded / Other",
];
const subjectOptions = [
  "Math",
  "Language Arts",
  "Reading",
  "Writing",
  "Science",
  "Social Studies",
  "History",
  "Art",
  "Music",
  "Physical Education",
  "Life Skills",
  "Other",
];
const frequencyOptions = [1, 2, 3, 4, 5, 6, 7];
const durationOptions = [15, 20, 25, 30, 45, 60, 75, 90];
const subjectColors = ["#B98272", "#859BA5", "#82947A", "#C8A45E", "#A98974", "#87949B"];
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LESSON_DURATION_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 75, 90, 120];

export function localDate(value = new Date()) {
  if (typeof value === "string") {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day, 12);
  }
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
}
export function isoDate(value) {
  const date = localDate(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function addDays(value, days) {
  const date = localDate(value);
  date.setDate(date.getDate() + days);
  return date;
}
export function startOfPlannerWeek(value, firstDay) {
  const date = localDate(value);
  const target = firstDay === "Sunday" ? 0 : 1;
  const offset = (date.getDay() - target + 7) % 7;
  return addDays(date, -offset);
}
export function plannerWeekLabel(start) {
  const end = addDays(start, 6);
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-US", { month: "short", day: "numeric", year: sameYear ? undefined : "numeric" });
  const endLabel = end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${startLabel} – ${endLabel}`;
}

function visiblePlannerRangeLabel(days, fallbackStart) {
  if (!days.length) return plannerWeekLabel(fallbackStart);
  const start = days[0];
  const end = days[days.length - 1];
  const sameYear = start.getFullYear() === end.getFullYear();
  const startLabel = start.toLocaleDateString("en-US", { month: "short", day: "numeric", year: sameYear ? undefined : "numeric" });
  const endLabel = end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${startLabel} – ${endLabel}`;
}

export function isoDateInTimeZone(value, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);
    const part = (type) => parts.find((item) => item.type === type)?.value;
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return isoDate(value);
  }
}

function greetingInTimeZone(value, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      hourCycle: "h23",
    }).formatToParts(value);
    const hour = Number(parts.find((item) => item.type === "hour")?.value);
    if (hour >= 5 && hour < 12) return "Good morning";
    if (hour >= 12 && hour < 17) return "Good afternoon";
    return "Good evening";
  } catch {
    return "Good evening";
  }
}

export function formatLessonTime(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || "").trim());
  if (!match) return String(value || "");
  const hour = Number(match[1]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return String(value || "");
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`;
}

function isDateOutsideSchoolYear(value, schoolYear) {
  if (!isValidIsoDate(value)) return false;
  if (!isValidIsoDate(schoolYear?.start) || !isValidIsoDate(schoolYear?.end)) return false;
  return value < schoolYear.start || value > schoolYear.end;
}

function normalizedPlannerDay(value) {
  const normalized = String(value || "").trim().slice(0, 3).toLowerCase();
  return DAY_SHORT.find((day) => day.toLowerCase() === normalized) || "";
}

function SharedLessonEditor({
  plannerData,
  mode = "add",
  lessonId,
  initialChildId = "",
  initialDate = "",
  schoolYear = {},
  onClose,
  onChanged,
  onSaved,
  sourcePage = "Unknown",
  exteriorState = null,
}) {
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const lessons = plannerData?.lessons || [];
  const lesson = lessons.find((item) => item.id === lessonId);
  const resolvedChild = lesson
    ? children.find((item) => item.id === lesson.childId || item.name === lesson.child)
    : null;
  const resolvedChildId = lesson?.childId || resolvedChild?.id || initialChildId || "";
  const resolvedSubjects = subjectsByChild[resolvedChildId] || {};
  const resolvedSubjectKey = lesson
    ? lesson.subjectKey || Object.entries(resolvedSubjects).find(([, item]) => (item.displayName || "") === lesson.subject)?.[0] || ""
    : "";
  const savedDuration = Number(lesson?.duration);
  const [draft, setDraft] = useState(() => ({
    childId: resolvedChildId,
    subjectKey: resolvedSubjectKey,
    title: lesson?.title || "",
    date: lesson?.date || initialDate,
    startTime: lesson?.startTime || lesson?.time || "",
    durationChoice: lesson ? (LESSON_DURATION_OPTIONS.includes(savedDuration) ? String(savedDuration) : "custom") : "",
    duration: lesson ? String(lesson.duration || "") : "",
    notes: lesson?.notes || "",
    status: lesson?.status || "Planned",
  }));
  const [view, setView] = useState("lesson");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [subjectDraft, setSubjectDraft] = useState({ subject: "", customName: "", curriculum: "", frequency: 5, duration: 45, customDuration: "", color: subjectColors[0] });
  const [subjectError, setSubjectError] = useState("");
  const subjectActionRef = useRef(null);
  const subjectPresetRef = useRef(null);
  const subjectErrorRef = useRef(null);
  const lessonCloseControllerRef = useRef(null);
  const selectedSubjects = subjectsByChild[draft.childId] || {};

  const requestLessonClose = (reason) => {
    if (lessonCloseControllerRef.current) lessonCloseControllerRef.current(reason);
    else onClose?.(reason);
  };

  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };
  const chooseChild = (childId) => {
    setDraft((current) => {
      const belongsToChild = Boolean((subjectsByChild[childId] || {})[current.subjectKey]);
      return { ...current, childId, subjectKey: belongsToChild ? current.subjectKey : "" };
    });
    setErrors((current) => ({ ...current, childId: "", subjectKey: "" }));
  };
  const chooseSubject = (subjectKey) => {
    if (subjectKey === "__add_subject__") {
      const count = Object.keys(selectedSubjects).length;
      setSubjectDraft({ subject: "", customName: "", curriculum: "", frequency: 5, duration: 45, customDuration: "", color: subjectColors[count % subjectColors.length] });
      setSubjectError("");
      setView("subject");
      requestAnimationFrame(() => subjectPresetRef.current?.focus());
      return;
    }
    const config = selectedSubjects[subjectKey];
    const duration = Number(config?.duration);
    setDraft((current) => ({
      ...current,
      subjectKey,
      durationChoice: Number.isFinite(duration) ? (LESSON_DURATION_OPTIONS.includes(duration) ? String(duration) : "custom") : current.durationChoice,
      duration: Number.isFinite(duration) ? String(duration) : current.duration,
    }));
    setErrors((current) => ({ ...current, subjectKey: "", duration: "" }));
  };
  const chooseDuration = (durationChoice) => {
    setDraft((current) => ({ ...current, durationChoice, duration: durationChoice === "custom" ? (LESSON_DURATION_OPTIONS.includes(Number(current.duration)) ? "" : current.duration) : durationChoice }));
    setErrors((current) => ({ ...current, duration: "" }));
  };
  const cancelSubject = () => {
    setSubjectDraft({ subject: "", customName: "", curriculum: "", frequency: 5, duration: 45, customDuration: "", color: subjectColors[0] });
    setView("lesson");
    setSubjectError("");
    requestAnimationFrame(() => subjectActionRef.current?.focus());
  };
  const revealSubjectError = (focus = false) => {
    requestAnimationFrame(() => {
      const target = subjectErrorRef.current;
      const container = target?.closest(".help-modal");
      if (!target || !container) return;
      const targetRect = target.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      if (targetRect.bottom > containerRect.bottom - 20) container.scrollTop += targetRect.bottom - containerRect.bottom + 20;
      else if (targetRect.top < containerRect.top + 16) container.scrollTop -= containerRect.top + 16 - targetRect.top;
      container.scrollLeft = 0;
      if (focus) target.focus();
    });
  };
  const saveSubject = async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = (subjectDraft.subject === "Other" ? subjectDraft.customName : subjectDraft.subject).trim();
    if (!name) {
      setSubjectError(subjectDraft.subject === "Other" ? "Enter a subject name." : "Select a subject.");
      revealSubjectError();
      return;
    }
    const duplicate = Object.values(selectedSubjects).some((item) => String(item.displayName || "").trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (duplicate) {
      setSubjectError("This subject has already been added for this child.");
      revealSubjectError(true);
      return;
    }
    const duration = subjectDraft.duration === "Custom" ? Number(subjectDraft.customDuration) : Number(subjectDraft.duration);
    if (!Number.isInteger(duration) || duration < 5 || duration > 240) {
      setSubjectError("Enter a lesson duration from 5 to 240 minutes.");
      return;
    }
    busyRef.current = true;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    const latestSubjectsByChild = latest?.subjectsByChild || {};
    const latestChildSubjects = latestSubjectsByChild[draft.childId] || {};
    const latestDuplicate = Object.values(latestChildSubjects).some(
      (item) => String(item.displayName || "").trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
    );
    if (latestDuplicate) {
      busyRef.current = false;
      setBusy(false);
      setSubjectError("This subject has already been added for this child.");
      requestAnimationFrame(() => subjectErrorRef.current?.focus());
      return;
    }
    const key = `${subjectDraft.subject}-${crypto.randomUUID()}`;
    persistPlannerData({
      ...latest,
      subjectsByChild: {
        ...latestSubjectsByChild,
        [draft.childId]: {
          ...latestChildSubjects,
          [key]: { displayName: name, curriculum: subjectDraft.curriculum.trim(), frequency: Number(subjectDraft.frequency), duration, color: subjectDraft.color },
        },
      },
    });
    setDraft((current) => ({ ...current, subjectKey: key, durationChoice: LESSON_DURATION_OPTIONS.includes(duration) ? String(duration) : "custom", duration: String(duration) }));
    busyRef.current = false;
    setBusy(false);
    setView("lesson");
    onChanged?.();
    requestAnimationFrame(() => subjectActionRef.current?.focus());
  };
  const validate = () => {
    const next = {};
    if (!draft.childId) next.childId = "Select a child.";
    if (!draft.subjectKey) next.subjectKey = "Select a subject.";
    if (!draft.title.trim()) next.title = "Enter a lesson title.";
    if (!isValidIsoDate(draft.date)) next.date = "Choose a valid date.";
    const duration = Number(draft.duration);
    if (!draft.durationChoice) next.duration = "Select a duration.";
    else if (!Number.isInteger(duration) || duration < 1 || duration > 600) next.duration = "Enter a duration between 1 and 600 minutes.";
    setErrors(next);
    return !Object.keys(next).length;
  };
  const saveLesson = async (event) => {
    event.preventDefault();
    if (busy || !validate()) return;
    const latest = loadPlannerData();
    const latestSubjects = latest.subjectsByChild?.[draft.childId] || {};
    const config = latestSubjects[draft.subjectKey];
    const child = latest.children?.find((item) => item.id === draft.childId);
    if (!config || !child) {
      setErrors((current) => ({ ...current, subjectKey: "Choose a subject assigned to this child." }));
      return;
    }
    busyRef.current = true;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const currentLesson = latest.lessons?.find((item) => item.id === lessonId);
    const saved = {
      ...(currentLesson || {}), id: currentLesson?.id || crypto.randomUUID(), childId: draft.childId, child: child.name,
      subjectKey: draft.subjectKey, subject: config.displayName || draft.subjectKey, title: draft.title.trim(), date: draft.date,
      startTime: draft.startTime, duration: Number(draft.duration), notes: draft.notes.trim(), status: draft.status || "Planned",
      color: config.color || "#859BA5", outsideSchoolYear: isDateOutsideSchoolYear(draft.date, schoolYear),
    };
    persistPlannerData({ ...latest, lessons: currentLesson ? latest.lessons.map((item) => item.id === saved.id ? saved : item) : [...(latest.lessons || []), saved] });
    busyRef.current = false;
    setBusy(false);
    onChanged?.();
    onSaved?.(currentLesson ? "Lesson updated successfully" : "Lesson added successfully", saved);
    requestLessonClose("save-lesson");
  };

  const lessonFormId = "shared-lesson-editor-form";
  const lessonFooter = view === "lesson" ? (
    <div className="help-modal-actions modal-form-actions">
      <Button type="button" variant="secondary" disabled={busy} onClick={() => requestLessonClose("cancel")}>Cancel</Button>
      <Button type="submit" form={lessonFormId} disabled={busy}>{busy ? "Saving…" : mode === "edit" ? "Save changes" : "Add lesson"}</Button>
    </div>
  ) : null;

  return <SettingsModal closeControllerRef={lessonCloseControllerRef} exteriorState={exteriorState} sourcePage={sourcePage} positionKey={view} footer={lessonFooter} title={view === "subject" ? `Add subject for ${children.find((item) => item.id === draft.childId)?.name || "child"}` : mode === "edit" ? "Edit lesson" : "Add lesson"} onClose={() => !busyRef.current && (view === "subject" ? cancelSubject() : onClose?.())}>
    {view === "subject" ? <form className="form-stack child-modal-form lesson-subject-subview" onSubmit={saveSubject}>
      <Field label="Subject name"><select ref={subjectPresetRef} value={subjectDraft.subject} aria-invalid={Boolean(subjectError)} aria-describedby={subjectError ? "shared-subject-error" : undefined} onChange={(event) => { setSubjectDraft((current) => ({ ...current, subject: event.target.value })); setSubjectError(""); }}><option value="">Select a subject</option>{subjectOptions.map((subject) => <option key={subject}>{subject}</option>)}</select></Field>
      {subjectDraft.subject === "Other" && <Field label="Custom subject name"><input autoFocus value={subjectDraft.customName} aria-invalid={Boolean(subjectError)} aria-describedby={subjectError ? "shared-subject-error" : undefined} onChange={(event) => { setSubjectDraft((current) => ({ ...current, customName: event.target.value })); setSubjectError(""); }} /></Field>}
      <div className="subject-error-slot">{subjectError && <p id="shared-subject-error" ref={subjectErrorRef} className="field-error subject-validation-error" role="alert" tabIndex="-1">{subjectError}</p>}</div>
      <Field label="Curriculum name (optional)" id="shared-subject-curriculum"><input aria-label="Curriculum name (optional)" value={subjectDraft.curriculum} onChange={(event) => setSubjectDraft((current) => ({ ...current, curriculum: event.target.value }))} /></Field>
      <div className="grid2"><Field label="Days per week"><select value={subjectDraft.frequency} onChange={(event) => setSubjectDraft((current) => ({ ...current, frequency: Number(event.target.value) }))}>{frequencyOptions.map((days) => <option key={days} value={days}>{days} {days === 1 ? "day" : "days"}/week</option>)}</select></Field><Field label="Default lesson duration"><select value={subjectDraft.duration} onChange={(event) => setSubjectDraft((current) => ({ ...current, duration: event.target.value === "Custom" ? "Custom" : Number(event.target.value) }))}>{durationOptions.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}<option value="Custom">Custom</option></select></Field></div>
      {subjectDraft.duration === "Custom" && <Field label="Custom duration (minutes)"><input type="number" min="5" max="240" value={subjectDraft.customDuration} onChange={(event) => setSubjectDraft((current) => ({ ...current, customDuration: event.target.value }))} /></Field>}
      <fieldset className="subject-color-field"><legend>Subject color</legend><div className="subject-color-options">{subjectColors.map((color) => <label key={color} title={color}><input type="radio" name="lesson-subject-color" value={color} checked={subjectDraft.color === color} onChange={() => setSubjectDraft((current) => ({ ...current, color }))} /><span style={{ background: color }}></span></label>)}</div></fieldset>
      <div className="help-modal-actions modal-form-actions"><Button type="button" variant="secondary" disabled={busy} onClick={cancelSubject}>Cancel</Button><Button type="submit" disabled={busy || Boolean(subjectError)}>{busy ? "Saving…" : "Add subject"}</Button></div>
    </form> : <form id={lessonFormId} className="form-stack planner-lesson-form" noValidate onSubmit={saveLesson} data-shared-lesson-editor="true">
      <Field label="Child"><select aria-label="Child" value={draft.childId} aria-invalid={Boolean(errors.childId)} onChange={(event) => chooseChild(event.target.value)}><option value="">Select a child</option>{children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}</select>{errors.childId && <small className="field-error inline" role="alert">{errors.childId}</small>}</Field>
      <Field label="Subject">{!draft.childId ? <select ref={subjectActionRef} aria-label="Subject" value="" disabled><option value="">Select a child first</option></select> : Object.keys(selectedSubjects).length ? <select ref={subjectActionRef} aria-label="Subject" value={draft.subjectKey} aria-invalid={Boolean(errors.subjectKey)} onChange={(event) => chooseSubject(event.target.value)}><option value="">Select a subject</option>{Object.entries(selectedSubjects).map(([key, subject]) => <option value={key} key={key}>{subject.displayName || key}</option>)}<option value="__add_subject__">+ Add another subject</option></select> : <div className="lesson-no-subjects"><p>No subjects assigned yet.</p><button ref={subjectActionRef} type="button" className="btn secondary" onClick={() => chooseSubject("__add_subject__")}><I.Plus /> Add another subject</button></div>}{errors.subjectKey && <small className="field-error inline" role="alert">{errors.subjectKey}</small>}</Field>
      <Field id="shared-lesson-title" label="Lesson title" aria-label="Lesson title" value={draft.title} error={errors.title} onChange={(event) => updateDraft("title", event.target.value)} />
      <div className="grid2 lesson-native-date-time-row"><Field id="shared-lesson-date" label="Date" aria-label="Date" className="lesson-date-input" type="date" value={draft.date} error={errors.date} onChange={(event) => updateDraft("date", event.target.value)} /><Field label="Start time (optional)" aria-label="Start time (optional)" className="lesson-start-time-input" type="time" value={draft.startTime} onChange={(event) => updateDraft("startTime", event.target.value)} /></div>
      {isDateOutsideSchoolYear(draft.date, schoolYear) && <p className="field-warning" role="status">This date is outside your current school year. You can still save this lesson.</p>}
      <div className="grid2"><Field label="Duration"><select aria-label="Duration" value={draft.durationChoice} aria-invalid={Boolean(errors.duration)} onChange={(event) => chooseDuration(event.target.value)}><option value="">Select duration</option>{LESSON_DURATION_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}<option value="custom">Custom duration</option></select>{errors.duration && draft.durationChoice !== "custom" && <small className="field-error inline" role="alert">{errors.duration}</small>}</Field><Field label="Status"><select aria-label="Status" value={draft.status} onChange={(event) => updateDraft("status", event.target.value)}><option value="Planned">Planned</option><option value="Completed">Completed</option></select></Field></div>
      {draft.durationChoice === "custom" && <Field label="Custom minutes" aria-label="Custom minutes" type="number" min="1" max="600" step="1" inputMode="numeric" value={draft.duration} error={errors.duration} onChange={(event) => updateDraft("duration", event.target.value)} />}
      <Field id="shared-lesson-notes" label="Notes (optional)"><textarea className="lesson-notes" rows="4" aria-label="Notes (optional)" value={draft.notes} onChange={(event) => updateDraft("notes", event.target.value)} /></Field>
    </form>}
  </SettingsModal>;
}

function LessonDetails({ lesson, children, subjectsByChild, onClose }) {
  if (!lesson) return null;
  const child = children.find((item) => item.id === lesson.childId);
  const subject = subjectsByChild[lesson.childId]?.[lesson.subjectKey];
  return (
    <SettingsModal title={lesson.title} onClose={onClose}>
      <div className="lesson-read-details">
        <dl>
          <div><dt>Child</dt><dd>{child?.name || lesson.child}</dd></div>
          <div><dt>Subject</dt><dd>{subject?.displayName || lesson.subject}</dd></div>
          <div><dt>Date</dt><dd>{localDate(lesson.date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</dd></div>
          <div><dt>Start time</dt><dd>{lesson.startTime ? formatLessonTime(lesson.startTime) : "No start time"}</dd></div>
          <div><dt>Duration</dt><dd>{lesson.duration} min</dd></div>
          <div><dt>Status</dt><dd>{lesson.status || "Planned"}</dd></div>
        </dl>
        {lesson.notes?.trim() && <section className="lesson-read-notes"><h3>Notes</h3><p>{lesson.notes}</p></section>}
        <div className="help-modal-actions"><Button className="primary-return-action" onClick={onClose}>Close</Button></div>
      </div>
    </SettingsModal>
  );
}

function Planner({ plannerData, onPlannerChanged, helpRequest = 0, onHelpClosed }) {
  const setup = plannerData?.setup || {};
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const lessons = plannerData?.lessons || [];
  const savedSettings = readStoredJson("nurtured-demo-v1-settings") || {};
  const setupSchedule = setup.schedule || {};
  const savedSchedule = savedSettings.schedule || {};
  const schedule = {
    ...setupSchedule,
    ...savedSchedule,
    days: savedSchedule.days?.length ? savedSchedule.days : setupSchedule.days || [],
    showWeekends: typeof savedSchedule.showWeekends === "boolean"
      ? savedSchedule.showWeekends
      : Boolean(setupSchedule.showWeekends),
  };
  const schoolYear = {
    ...(savedSettings.schoolYear || {}),
    ...(setup.schoolYear || {}),
    firstDay: savedSettings.schoolYear?.firstDay || setup.schoolYear?.firstDay || "Monday",
  };
  const todayValue = isoDateInTimeZone(new Date(), schoolYear.timeZone);
  const todayDate = localDate(todayValue);
  const [weekStart, setWeekStart] = useState(() => startOfPlannerWeek(todayDate, schoolYear.firstDay));
  const [childFilter, setChildFilter] = useState("all");
  const [modal, setModal] = useState(null);
  const [draft, setDraft] = useState({ childId: "", subjectKey: "", title: "", date: "", startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuLessonId, setMenuLessonId] = useState(null);

  useEffect(() => {
    if (helpRequest) setModal({ type: "help" });
  }, [helpRequest]);
  useEffect(() => {
    setWeekStart(startOfPlannerWeek(todayDate, schoolYear.firstDay));
  }, [schoolYear.firstDay]);
  useEffect(() => {
    const close = (event) => {
      if (!event.target.closest(".lesson-menu-wrap")) setMenuLessonId(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const configured = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  if (schedule.showWeekends) {
    configured.add("Sat");
    configured.add("Sun");
  } else {
    configured.delete("Sat");
    configured.delete("Sun");
  }
  const visibleDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
    .filter((date) => configured.has(DAY_SHORT[date.getDay()]));
  const visibleRangeLabel = visiblePlannerRangeLabel(visibleDays, weekStart);
  const filteredLessons = childFilter === "all"
    ? lessons
    : lessons.filter((lesson) => lesson.childId === childFilter);
  const selectedSubjects = subjectsByChild[draft.childId] || {};
  const selectedLesson = lessons.find((lesson) => lesson.id === modal?.lessonId);
  const subjectConfig = selectedSubjects[draft.subjectKey];

  const defaultLessonDate = () => {
    const currentWeek = startOfPlannerWeek(todayDate, schoolYear.firstDay);
    const viewingCurrentWeek = isoDate(currentWeek) === isoDate(weekStart);
    if (viewingCurrentWeek) return todayValue;
    return visibleDays.length ? isoDate(visibleDays[0]) : isoDate(weekStart);
  };
  const openAdd = (selectedDate = "") => {
    const generationSnapshot = captureExteriorState("Planner");
    setDraft({ childId: "", subjectKey: "", title: "", date: selectedDate || defaultLessonDate(), startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
    setErrors({}); setNotice(""); setModal({ type: "add", generationSnapshot });
  };
  const openEdit = (lesson) => {
    const generationSnapshot = captureExteriorState("Planner");
    const child = children.find((item) => item.id === lesson.childId || item.name === lesson.child);
    const childId = lesson.childId || child?.id || "";
    const childSubjects = subjectsByChild[childId] || {};
    const subjectKey = lesson.subjectKey || Object.entries(childSubjects).find(([, item]) => (item.displayName || "") === lesson.subject)?.[0] || "";
    const savedDuration = Number(lesson.duration);
    setDraft({ childId, subjectKey, title: lesson.title || "", date: lesson.date || defaultLessonDate(), startTime: lesson.startTime || lesson.time || "", durationChoice: LESSON_DURATION_OPTIONS.includes(savedDuration) ? String(savedDuration) : "custom", duration: String(lesson.duration || ""), notes: lesson.notes || "", status: lesson.status || "Planned" });
    setErrors({}); setNotice(""); setMenuLessonId(null); setModal({ type: "edit", lessonId: lesson.id, generationSnapshot });
  };
  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };
  const chooseChild = (childId) => {
    setDraft((current) => ({ ...current, childId, subjectKey: "", durationChoice: "", duration: "" }));
    setErrors((current) => ({ ...current, childId: "", subjectKey: "", duration: "" }));
  };
  const chooseSubject = (subjectKey) => {
    const config = (subjectsByChild[draft.childId] || {})[subjectKey];
    const defaultDuration = Number(config?.duration);
    setDraft((current) => ({
      ...current,
      subjectKey,
      durationChoice: Number.isFinite(defaultDuration)
        ? LESSON_DURATION_OPTIONS.includes(defaultDuration) ? String(defaultDuration) : "custom"
        : current.durationChoice,
      duration: Number.isFinite(defaultDuration) ? String(defaultDuration) : current.duration,
    }));
    setErrors((current) => ({ ...current, subjectKey: "", duration: "" }));
  };
  const chooseDuration = (durationChoice) => {
    setDraft((current) => ({
      ...current,
      durationChoice,
      duration: durationChoice === "custom"
        ? LESSON_DURATION_OPTIONS.includes(Number(current.duration)) ? "" : current.duration
        : durationChoice,
    }));
    setErrors((current) => ({ ...current, duration: "" }));
  };
  const validate = () => {
    const next = {};
    if (!draft.childId) next.childId = "Select a child.";
    if (!draft.subjectKey) next.subjectKey = "Select a subject.";
    if (!draft.title.trim()) next.title = "Enter a lesson title.";
    if (!isValidIsoDate(draft.date)) next.date = "Choose a valid date.";
    const duration = Number(draft.duration);
    if (!draft.durationChoice) next.duration = "Select a duration.";
    else if (!Number.isInteger(duration) || duration < 1 || duration > 600) next.duration = "Enter a duration between 1 and 600 minutes.";
    setErrors(next);
    return !Object.keys(next).length;
  };
  const saveLesson = async (event) => {
    event.preventDefault();
    if (busy || !validate()) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const child = children.find((item) => item.id === draft.childId);
    const config = (subjectsByChild[draft.childId] || {})[draft.subjectKey];
    const lesson = {
      ...(selectedLesson || {}),
      id: selectedLesson?.id || crypto.randomUUID(),
      childId: draft.childId,
      child: child.name,
      subjectKey: draft.subjectKey,
      subject: config.displayName || draft.subjectKey,
      title: draft.title.trim(),
      date: draft.date,
      startTime: draft.startTime,
      duration: Number(draft.duration),
      notes: draft.notes.trim(),
      status: draft.status || "Planned",
      color: config.color || "#859BA5",
      outsideSchoolYear: isDateOutsideSchoolYear(draft.date, schoolYear),
    };
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: selectedLesson
      ? (latest.lessons || []).map((item) => item.id === lesson.id ? lesson : item)
      : [...(latest.lessons || []), lesson] });
    setBusy(false); setModal(null); setNotice(selectedLesson ? "Lesson updated successfully" : "Lesson added successfully");
    setWeekStart(startOfPlannerWeek(draft.date, schoolYear.firstDay));
    onPlannerChanged?.();
  };
  const deleteLesson = async () => {
    if (!selectedLesson || busy) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: (latest.lessons || []).filter((lesson) => lesson.id !== selectedLesson.id) });
    setBusy(false); setModal(null); setNotice("Lesson deleted successfully"); onPlannerChanged?.();
  };

  return <>
    {notice && <div className="settings-notice success" role="status"><I.CheckCircle2 /> {notice}</div>}
    <section className="planner-toolbar" aria-label="Planner controls">
      <div className="planner-week-nav">
        <Button variant="secondary" onClick={() => setWeekStart(startOfPlannerWeek(todayDate, schoolYear.firstDay))}>Today</Button>
        <button type="button" className="icon-button" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}><I.ChevronLeft /></button>
        <button type="button" className="icon-button" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}><I.ChevronRight /></button>
        <h2 aria-live="polite">{visibleRangeLabel}</h2>
      </div>
      <div className="planner-actions">
        <label className="planner-filter"><span>Child</span><select aria-label="All children" value={childFilter} onChange={(event) => setChildFilter(event.target.value)}><option value="all">All children</option>{children.map((child) => <option value={child.id} key={child.id}>{child.name}</option>)}</select></label>
        <Button onClick={() => openAdd()}><I.Plus /> Add lesson</Button>
      </div>
    </section>
    <section className="planner-week" style={{ "--planner-columns": visibleDays.length }} aria-label={`Week of ${visibleRangeLabel}`}>
      {visibleDays.map((date) => {
        const dateValue = isoDate(date);
        const dayLessons = filteredLessons.filter((lesson) => lesson.date === dateValue).sort((a, b) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));
        const total = dayLessons.reduce((sum, lesson) => sum + Number(lesson.duration || 0), 0);
        const isToday = dateValue === todayValue;
        return <article className={`planner-day card${isToday ? " is-today" : ""}`} key={dateValue}>
          <header><div><p className="eyebrow">{DAY_SHORT[date.getDay()]}</p><h3>{date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</h3></div><div className="planner-day-actions"><div className="planner-day-totals"><small>{dayLessons.length} {dayLessons.length === 1 ? "lesson" : "lessons"}</small><small>{total} min planned</small></div><button type="button" className="icon-button planner-day-add" data-lesson-date={dateValue} aria-label={`Schedule on ${date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`} onClick={() => openAdd(dateValue)}><I.Plus /></button></div></header>
          <div className="planner-day-lessons">
            {!dayLessons.length && <p className="planner-empty-day">No lessons planned</p>}
            {dayLessons.map((lesson) => {
              const child = children.find((item) => item.id === lesson.childId);
              const config = subjectsByChild[lesson.childId]?.[lesson.subjectKey];
              const color = config?.color || lesson.color || "#859BA5";
              return <div className="planner-lesson" key={lesson.id} style={{ "--lesson-color": color }}>
                <div className="planner-lesson-head"><button type="button" className="lesson-details-trigger" aria-label={`Read ${lesson.title}`} onClick={() => setModal({ type: "details", lessonId: lesson.id })}><b>{lesson.title}</b></button><div className="lesson-menu-wrap"><button type="button" aria-label={`Manage ${lesson.title}`} aria-haspopup="menu" aria-expanded={menuLessonId === lesson.id} onClick={() => setMenuLessonId(menuLessonId === lesson.id ? null : lesson.id)}><I.MoreHorizontal /></button>{menuLessonId === lesson.id && <div className="child-menu lesson-menu" role="menu"><button role="menuitem" onClick={() => openEdit(lesson)}>Edit lesson</button><button role="menuitem" className="danger" onClick={() => { setMenuLessonId(null); setModal({ type: "delete", lessonId: lesson.id }); }}>Delete lesson</button></div>}</div></div>
                <span>{child?.name || lesson.child} · {config?.displayName || lesson.subject}</span>
                <small>{lesson.startTime ? `${formatLessonTime(lesson.startTime)} · ` : ""}{lesson.duration} min · {lesson.status || "Planned"}</small>
                {lesson.notes?.trim() && <p className="lesson-notes-preview">{lesson.notes}</p>}
              </div>;
            })}
          </div>
        </article>;
      })}
    </section>
    {(modal?.type === "add" || modal?.type === "edit") && <SharedLessonEditor exteriorState={modal.generationSnapshot} sourcePage="Planner" plannerData={plannerData} mode={modal.type} lessonId={modal.lessonId} initialChildId={draft.childId} initialDate={draft.date || defaultLessonDate()} schoolYear={schoolYear} onClose={() => setModal(null)} onChanged={onPlannerChanged} onSaved={(message, saved) => { setNotice(message); setWeekStart(startOfPlannerWeek(saved.date, schoolYear.firstDay)); }} />}
    {modal?.type === "details" && <LessonDetails lesson={selectedLesson} children={children} subjectsByChild={subjectsByChild} onClose={() => setModal(null)} />}
    {modal?.type === "delete" && selectedLesson && <SettingsModal title="Delete this lesson?" onClose={() => !busy && setModal(null)}><p>This lesson will be removed from the planner. This action cannot be undone.</p><div className="help-modal-actions modal-form-actions"><Button variant="secondary" disabled={busy} onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={deleteLesson}>{busy ? "Saving…" : "Delete lesson"}</Button></div></SettingsModal>}
    {modal?.type === "help" && <SettingsModal title="Using the Planner" onClose={() => { setModal(null); onHelpClosed?.(); }}><ul><li>Use the arrows to move between weeks and Today to return to the current week.</li><li>Choose Add lesson to schedule a subject for one of your children.</li><li>Use the three-dot menu on a lesson to edit or delete it.</li><li>Use All children to show one child or the whole household.</li><li>The planner follows the school days and weekend preference saved in Settings.</li></ul><div className="help-modal-actions"><Button className="primary-return-action" onClick={() => { setModal(null); onHelpClosed?.(); }}>Back to Planner</Button></div></SettingsModal>}
  </>;
}

function Today({
  setPage,
  account = fallbackAccount,
  setupComplete = true,
  plannerData,
  onPlannerChanged,
  onChecklistDestination,
  helpRequest = 0,
  onHelpClosed,
}) {
  const [showHelp, setShowHelp] = useState(false);
  const [showAddLesson, setShowAddLesson] = useState(false);
  const [detailLessonId, setDetailLessonId] = useState(null);
  const [lessonGenerationSnapshot, setLessonGenerationSnapshot] = useState(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [draft, setDraft] = useState({ childId: "", subjectKey: "", title: "", date: "", startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
  useEffect(() => {
    if (helpRequest) setShowHelp(true);
  }, [helpRequest]);
  if (!setupComplete)
    return (
      <section className="card empty-setup planner-empty-state">
        <I.Sprout />
        <p className="eyebrow">GUIDED SETUP</p>
        <h2>Your planner is ready for a fresh start.</h2>
        <p>
          Complete guided setup to add your school year, children, subjects, and
          first lessons.
        </p>
        <Button onClick={() => setPage("Settings")}>
          View account settings
        </Button>
      </section>
    );
  const setup = plannerData?.setup || {};
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const lessons = plannerData?.lessons || [];
  const savedSettings = readStoredJson("nurtured-demo-v1-settings") || {};
  const schoolYear = {
    ...(savedSettings.schoolYear || {}),
    ...(setup.schoolYear || {}),
    firstDay: savedSettings.schoolYear?.firstDay || setup.schoolYear?.firstDay || "Monday",
  };
  const setupSchedule = setup.schedule || {};
  const savedSchedule = savedSettings.schedule || {};
  const schedule = {
    ...setupSchedule,
    ...savedSchedule,
    days: savedSchedule.days?.length ? savedSchedule.days : setupSchedule.days || [],
    showWeekends: typeof savedSchedule.showWeekends === "boolean"
      ? savedSchedule.showWeekends
      : Boolean(setupSchedule.showWeekends),
  };
  const timeZone = schoolYear.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const todayValue = isoDateInTimeZone(new Date(), timeZone);
  const todayDate = localDate(todayValue);
  const greeting = greetingInTimeZone(new Date(), timeZone);
  const todayLessons = lessons.filter((lesson) => lesson.date === todayValue);
  const plannedMinutes = todayLessons.reduce((total, lesson) => total + Number(lesson.duration || 0), 0);
  const completedMinutes = todayLessons.filter((lesson) => lesson.status === "Completed").reduce((total, lesson) => total + Number(lesson.duration || 0), 0);
  const formatMinutes = (minutes) =>
    minutes >= 60
      ? `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`
      : `${minutes}m`;
  const child = children[0];
  const schoolYearReady = isSchoolYearComplete(schoolYear);
  const weekStart = startOfPlannerWeek(todayDate, schoolYear.firstDay);
  const configuredDays = new Set(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  if (schedule.showWeekends) {
    configuredDays.add("Sat");
    configuredDays.add("Sun");
  }
  const chartDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)).filter((date) => configuredDays.has(DAY_SHORT[date.getDay()]));
  const chartDateValues = new Set(chartDays.map(isoDate));
  const weekLessons = lessons.filter((lesson) => chartDateValues.has(lesson.date));
  const completedWeekLessons = weekLessons.filter((lesson) => lesson.status === "Completed");
  const completedByChartDate = new Map(chartDays.map((date) => {
    const dateValue = isoDate(date);
    return [dateValue, completedWeekLessons.filter((lesson) => lesson.date === dateValue).length];
  }));
  const maximumDailyCompletions = Math.max(1, ...completedByChartDate.values());
  const weeklyPercent = weekLessons.length ? Math.round((completedWeekLessons.length / weekLessons.length) * 100) : 0;
  const selectedSubjects = subjectsByChild[draft.childId] || {};
  const formatDate = (options) => todayDate.toLocaleDateString("en-US", options);
  const initialLessonDate = () => todayValue;
  const openAddLesson = () => {
    const generationSnapshot = captureExteriorState("Today");
    setLessonGenerationSnapshot(generationSnapshot);
    setDraft({ childId: "", subjectKey: "", title: "", date: initialLessonDate(), startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
    setErrors({}); setNotice(""); setShowAddLesson(true);
  };
  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };
  const chooseChild = (childId) => {
    setDraft((current) => ({ ...current, childId, subjectKey: "", durationChoice: "", duration: "" }));
    setErrors((current) => ({ ...current, childId: "", subjectKey: "", duration: "" }));
  };
  const chooseSubject = (subjectKey) => {
    const duration = Number((subjectsByChild[draft.childId] || {})[subjectKey]?.duration);
    setDraft((current) => ({ ...current, subjectKey, durationChoice: Number.isFinite(duration) ? LESSON_DURATION_OPTIONS.includes(duration) ? String(duration) : "custom" : current.durationChoice, duration: Number.isFinite(duration) ? String(duration) : current.duration }));
    setErrors((current) => ({ ...current, subjectKey: "", duration: "" }));
  };
  const chooseDuration = (durationChoice) => {
    setDraft((current) => ({ ...current, durationChoice, duration: durationChoice === "custom" ? LESSON_DURATION_OPTIONS.includes(Number(current.duration)) ? "" : current.duration : durationChoice }));
    setErrors((current) => ({ ...current, duration: "" }));
  };
  const saveLesson = async (event) => {
    event.preventDefault();
    if (busy) return;
    const nextErrors = {};
    if (!draft.childId) nextErrors.childId = "Select a child.";
    if (!draft.subjectKey) nextErrors.subjectKey = "Select a subject.";
    if (!draft.title.trim()) nextErrors.title = "Enter a lesson title.";
    if (!isValidIsoDate(draft.date)) nextErrors.date = "Choose a valid date.";
    const duration = Number(draft.duration);
    if (!draft.durationChoice) nextErrors.duration = "Select a duration.";
    else if (!Number.isInteger(duration) || duration < 1 || duration > 600) nextErrors.duration = "Enter a duration between 1 and 600 minutes.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const selectedChild = children.find((item) => item.id === draft.childId);
    const subject = selectedSubjects[draft.subjectKey];
    const lesson = { id: crypto.randomUUID(), childId: draft.childId, child: selectedChild.name, subjectKey: draft.subjectKey, subject: subject.displayName || draft.subjectKey, title: draft.title.trim(), date: draft.date, startTime: draft.startTime, duration, notes: draft.notes.trim(), status: draft.status || "Planned", color: subject.color || "#859BA5", outsideSchoolYear: isDateOutsideSchoolYear(draft.date, schoolYear) };
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: [...(latest.lessons || []), lesson] });
    setBusy(false); setShowAddLesson(false); setNotice("Lesson added successfully"); onPlannerChanged?.();
  };
  const toggleCompleted = (lesson) => {
    const status = lesson.status === "Completed" ? "Planned" : "Completed";
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: (latest.lessons || []).map((item) => item.id === lesson.id ? { ...item, status } : item) });
    onPlannerChanged?.();
  };
  return (
    <>
      {notice && <div className="settings-notice success" role="status"><I.CheckCircle2 /> {notice}</div>}
      <div className="welcome">
        <div>
          <p className="eyebrow">{formatDate({ weekday: "long", month: "long", day: "numeric" }).toUpperCase()}</p>
          <h2>{accountDisplayName(account) ? `${greeting}, ${accountDisplayName(account)}.` : "Welcome to your planner"}</h2>
          <p>
            {!schoolYearReady
              ? "Finish setting up your school year to get started."
              : child
              ? "Your school year is ready. Here’s a gentle look at your homeschool plans."
              : "Your school year is ready. Add your first child whenever you’re ready."}
          </p>
        </div>
      </div>
      <div className="today-grid">
        <section className="card learning">
          <div className="card-head">
            <div>
              <p className="eyebrow">TODAY’S LEARNING</p>
              <h3>{todayLessons.length} {todayLessons.length === 1 ? "lesson" : "lessons"} planned</h3>
            </div>
            <span className="date-chip">{formatDate({ weekday: "long", month: "short", day: "numeric" })}</span>
          </div>
          {todayLessons.length ? (
            todayLessons.map((lesson, index) => {
              const lessonChild = children.find((item) => item.id === lesson.childId);
              const subject = subjectsByChild[lesson.childId]?.[lesson.subjectKey];
              return <div className="lesson today-lesson" key={lesson.id || index} style={{ "--lesson-color": subject?.color || lesson.color || "#859BA5" }}>
                <span className="subject-dot"></span>
                <button type="button" className="today-lesson-details lesson-details-trigger" aria-label={`Read ${lesson.title}`} onClick={() => setDetailLessonId(lesson.id)}>
                  <b>{lesson.title}</b>
                  <small>{lessonChild?.name || lesson.child} · {subject?.displayName || lesson.subject}{lesson.startTime ? ` · ${formatLessonTime(lesson.startTime)}` : ""} · {lesson.duration} min · {lesson.status || "Planned"}</small>
                </button>
                <button type="button" className="lesson-complete-toggle" aria-label={lesson.status === "Completed" ? `Mark ${lesson.title} as planned` : `Mark ${lesson.title} as completed`} aria-pressed={lesson.status === "Completed"} onClick={() => toggleCompleted(lesson)}><span className="lesson-complete-icon" aria-hidden="true">{lesson.status === "Completed" ? <I.CheckCircle2 /> : <I.Circle />}</span><span>{lesson.status === "Completed" ? "Completed" : "Mark complete"}</span></button>
              </div>;
            })
          ) : (
            <p className="today-empty-learning">No lessons planned for today</p>
          )}
          <div className="card-foot">
            <div className="today-actions"><Button onClick={openAddLesson}><I.Plus /> Add lesson</Button><Button variant="secondary" onClick={() => setPage("Planner")}>View Planner</Button></div>
            <span>
              Planned time <b>{formatMinutes(plannedMinutes)}</b>
            </span>
          </div>
        </section>
        <section className="card stats">
          <p className="eyebrow">TODAY AT A GLANCE</p>
          <div>
            <span>
              <b>{todayLessons.length}</b>
              <small>Lessons planned</small>
            </span>
            <span>
              <b>{formatMinutes(plannedMinutes)}</b>
              <small>Planned time</small>
            </span>
            <span>
              <b>{formatMinutes(completedMinutes)}</b>
              <small>Completed time</small>
            </span>
          </div>
          <div className="soft-note">
            <I.Sparkles /> A fresh day is ready when you are.
          </div>
        </section>
        <section className="card weekly">
          <div className="card-head">
            <div>
              <p className="eyebrow">WEEKLY PROGRESS</p>
              <h3>{completedWeekLessons.length} {completedWeekLessons.length === 1 ? "lesson" : "lessons"} complete</h3>
            </div>
            <b>{weeklyPercent}%</b>
          </div>
          <div className="progress">
            <i style={{ width: `${weeklyPercent}%` }}></i>
          </div>
          <div className="weekdays">
            {chartDays.map((date) => {
              const d = DAY_SHORT[date.getDay()];
              const n = completedByChartDate.get(isoDate(date)) || 0;
              const barHeight = n === 0 ? 4 : Math.max(12, Math.round((n / maximumDailyCompletions) * 64));
              return (
              <span
                key={d}
                title={`${d}: ${n} completed ${n === 1 ? "lesson" : "lessons"}`}
                aria-label={`${d}: ${n} completed ${n === 1 ? "lesson" : "lessons"}`}
                role="img"
              >
                <strong>{n}</strong>
                <i
                  style={{ height: `${barHeight}px` }}
                  className={isoDate(date) === todayValue ? "current" : ""}
                ></i>
                <small>{d}</small>
              </span>);
            })}
          </div>
        </section>
        <Checklist
          plannerData={plannerData}
          onDestination={onChecklistDestination}
        />
      </div>
      {showHelp && (
        <SettingsModal title="Today & Getting Started" onClose={() => { setShowHelp(false); onHelpClosed?.(); }}>
          <p>
            Use Getting Started to review your school year, add children, and
            organize sample subjects.
          </p>
          <p>Today shows only lessons scheduled for your current local date. Add lessons here or use View Planner to review the full week.</p>
          <div className="help-modal-actions">
            <Button className="primary-return-action" onClick={() => { setShowHelp(false); onHelpClosed?.(); }}>Back to Today</Button>
          </div>
        </SettingsModal>
      )}
      {showAddLesson && <SharedLessonEditor exteriorState={lessonGenerationSnapshot} sourcePage="Today" plannerData={plannerData} initialChildId={draft.childId} initialDate={draft.date || todayValue} schoolYear={schoolYear} onClose={() => { setShowAddLesson(false); setLessonGenerationSnapshot(null); }} onChanged={onPlannerChanged} onSaved={(message) => setNotice(message)} />}
      {detailLessonId && <LessonDetails lesson={lessons.find((lesson) => lesson.id === detailLessonId)} children={children} subjectsByChild={subjectsByChild} onClose={() => setDetailLessonId(null)} />}
    </>
  );
}
function Checklist({ plannerData, onDestination }) {
  const setup = plannerData?.setup || {};
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const rows = [
    ["Create your school year", isSchoolYearComplete(setup.schoolYear), "school-year"],
    ["Add your first child", children.length > 0, "first-child"],
    ["Add subjects", Object.values(subjectsByChild).some((subjects) => Object.keys(subjects || {}).length > 0), "subjects"],
  ];
  const completedCount = rows.filter(([, done]) => done).length;
  if (completedCount === rows.length) return null;
  return (
    <section className="card checklist">
      <div className="card-head">
        <div>
          <p className="eyebrow">GETTING STARTED</p>
          <h3>You’re almost settled in</h3>
        </div>
        <span>{completedCount} of {rows.length}</span>
      </div>
      {rows.map(([x, d, destination]) => (
        <button
          key={x}
          type="button"
          className={d ? "done" : ""}
          onClick={() => onDestination?.(destination)}
          aria-label={`${x}${d ? ", completed" : ""}`}
        >
          <I.Check />
          {x}
          <I.ChevronRight />
        </button>
      ))}
    </section>
  );
}
function Children({
  setupComplete = true,
  plannerData,
  onPlannerChanged,
  helpRequest = 0,
  onHelpClosed,
  actionRequest,
  onActionHandled,
}) {
  const [modal, setModal] = useState(null);
  const [menuChildId, setMenuChildId] = useState(null);
  const [menuSubjectId, setMenuSubjectId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [subjectError, setSubjectError] = useState("");
  const [busy, setBusy] = useState(false);
  const subjectNameRef = useRef(null);
  const childExteriorStateRef = useRef(null);
  const subjectExteriorStateRef = useRef(null);
  const subjectCloseControllerRef = useRef(null);
  const [childDraft, setChildDraft] = useState({
    name: "",
    grade: "Kindergarten",
    age: "",
  });
  const [subjectDraft, setSubjectDraft] = useState({
    subject: "Math",
    customName: "",
    curriculum: "",
    frequency: 5,
    duration: 45,
    customDuration: "",
    color: subjectColors[0],
  });

  useEffect(() => {
    const closeMenu = (event) => {
      if (!event.target.closest(".child-menu-wrap")) setMenuChildId(null);
      if (!event.target.closest(".subject-menu-wrap")) setMenuSubjectId(null);
    };
    const closeMenuOnEscape = (event) => {
      if (event.key === "Escape") {
        setMenuChildId(null);
        setMenuSubjectId(null);
      }
    };
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeMenuOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeMenuOnEscape);
    };
  }, []);
  useEffect(() => {
    if (!helpRequest) return;
    setError("");
    setSubjectError("");
    setModal({ type: "children-help" });
  }, [helpRequest]);
  useLayoutEffect(() => {
    if (!actionRequest) return;
    resetScrollPositionsNow();
    document.getElementById("children-page-start")?.focus?.({ preventScroll: true });
    onActionHandled?.();
  }, [actionRequest?.id]);

  if (!setupComplete)
    return (
      <section className="card empty-setup planner-empty-state">
        <I.Users />
        <p className="eyebrow">CHILDREN & SUBJECTS</p>
        <h2>No children added yet.</h2>
        <p>Complete guided setup before adding children and subjects.</p>
      </section>
    );
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const selectedChild = children.find((child) => child.id === modal?.childId);
  const clearChildrenHelpLocation = () => {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has("help")) {
      url.searchParams.delete("help");
      changed = true;
    }
    if (url.hash === "#children-subjects") {
      url.hash = "";
      changed = true;
    }
    if (url.pathname.endsWith("/help/children-subjects")) {
      url.pathname = url.pathname.replace(/\/help\/children-subjects$/, "/");
      changed = true;
    }
    if (changed) window.history.replaceState({}, "", url);
  };
  const normalizeSubjectName = (value) =>
    String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  const getDraftSubjectName = (draft = subjectDraft) =>
    draft.subject === "Other" ? draft.customName.trim() : draft.subject;
  const isDuplicateSubject = (draft = subjectDraft) => {
    if (!selectedChild) return false;
    const candidate = normalizeSubjectName(getDraftSubjectName(draft));
    if (!candidate) return false;
    return Object.entries(subjectsByChild[selectedChild.id] || {}).some(
      ([key, item]) =>
        key !== modal?.subjectKey &&
        normalizeSubjectName(item.displayName || item.customName || key) === candidate,
    );
  };
  const validateSubjectChoice = (draft) => {
    const duplicate = isDuplicateSubject(draft);
    setSubjectError(
      duplicate
        ? "This subject has already been added for this child. Choose a different subject."
        : "",
    );
    return duplicate;
  };
  const updateSubjectName = (patch) => {
    const next = { ...subjectDraft, ...patch };
    setSubjectDraft(next);
    setError("");
    validateSubjectChoice(next);
  };
  const closeModal = (force = false) => {
    if (busy && !force) return;
    const closingChildrenHelp = modal?.type === "children-help";
    setModal(null);
    childExteriorStateRef.current = null;
    subjectExteriorStateRef.current = null;
    setError("");
    setSubjectError("");
    if (closingChildrenHelp) {
      clearChildrenHelpLocation();
      onHelpClosed?.();
    }
  };
  const openAddChild = () => {
    childExteriorStateRef.current = captureExteriorState("Children");
    setNotice("");
    setChildDraft({ name: "", grade: "Kindergarten", age: "" });
    setError("");
    setSubjectError("");
    setModal({ type: "add-child" });
  };
  const openEditChild = (child) => {
    childExteriorStateRef.current = captureExteriorState("Children");
    setNotice("");
    setChildDraft({ name: child.name, grade: child.grade, age: child.age || "" });
    setMenuChildId(null);
    setError("");
    setSubjectError("");
    setModal({ type: "edit-child", childId: child.id });
  };
  const validateChild = () => {
    if (!childDraft.name.trim()) {
      setError("Enter a first name or nickname.");
      return false;
    }
    if (
      childDraft.age !== "" &&
      (!Number.isInteger(Number(childDraft.age)) ||
        Number(childDraft.age) < 2 ||
        Number(childDraft.age) > 21)
    ) {
      setError("Enter an age from 2 to 21, or leave it blank.");
      return false;
    }
    return true;
  };
  const saveChild = async (event) => {
    event?.preventDefault();
    if (busy) return;
    if (!validateChild()) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    const latestChildren = latest?.children || [];
    const latestSubjectsByChild = latest?.subjectsByChild || {};
    const isEdit = modal?.type === "edit-child";
    const previous = isEdit
      ? latestChildren.find((child) => child.id === modal.childId)
      : null;
    const savedChild = {
      ...(previous || {}),
      id: previous?.id || crypto.randomUUID(),
      name: childDraft.name.trim(),
      grade: childDraft.grade,
      age: childDraft.age === "" ? "" : Number(childDraft.age),
      skipped: false,
    };
    const nextChildren = isEdit
      ? latestChildren.map((child) => (child.id === savedChild.id ? savedChild : child))
      : [...latestChildren, savedChild];
    const nextLessons = (latest.lessons || []).map((lesson) =>
      isEdit &&
      (lesson.childId === savedChild.id ||
        (!lesson.childId && lesson.child === previous?.name))
        ? { ...lesson, childId: savedChild.id, child: savedChild.name }
        : lesson,
    );
    persistPlannerData({
      ...latest,
      children: nextChildren,
      lessons: nextLessons,
      subjectsByChild: {
        ...latestSubjectsByChild,
        [savedChild.id]: latestSubjectsByChild[savedChild.id] || {},
      },
    });
    setBusy(false);
    setModal(null);
    setError("");
    setSubjectError("");
    setNotice(isEdit ? "Changes saved" : "Child added successfully");
    onPlannerChanged?.();
  };
  const deleteChild = async () => {
    if (!selectedChild || busy) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    const latestChildren = latest?.children || [];
    const nextSubjects = { ...(latest?.subjectsByChild || {}) };
    delete nextSubjects[selectedChild.id];
    const nextProgress = { ...(latest.progress || emptyProgress()) };
    if (nextProgress.byChild) {
      nextProgress.byChild = { ...nextProgress.byChild };
      delete nextProgress.byChild[selectedChild.id];
    }
    persistPlannerData({
      ...latest,
      children: latestChildren.filter((child) => child.id !== selectedChild.id),
      subjectsByChild: nextSubjects,
      lessons: (latest.lessons || []).filter(
        (lesson) =>
          lesson.childId !== selectedChild.id &&
          !(!lesson.childId && lesson.child === selectedChild.name),
      ),
      progress: nextProgress,
    });
    setBusy(false);
    setModal(null);
    setNotice("Child deleted successfully");
    onPlannerChanged?.();
  };
  const openAddSubject = (child) => {
    if (!subjectExteriorStateRef.current) subjectExteriorStateRef.current = captureExteriorState();
    setNotice("");
    setSubjectDraft({
      subject: "Math",
      customName: "",
      curriculum: "",
      frequency: 5,
      duration: 45,
      customDuration: "",
      color: subjectColors[
        Object.keys(subjectsByChild[child.id] || {}).length % subjectColors.length
      ],
    });
    setError("");
    setSubjectError("");
    setModal({ type: "add-subject", childId: child.id });
  };
  const openEditSubject = (child, subjectKey, config) => {
    subjectExteriorStateRef.current = captureExteriorState();
    setNotice("");
    const displayName = config.displayName || subjectKey;
    const preset = subjectOptions.includes(displayName) ? displayName : "Other";
    const duration = Number(config.duration || 45);
    setSubjectDraft({
      subject: preset,
      customName: preset === "Other" ? displayName : "",
      curriculum: config.curriculum || "",
      frequency: Number(config.frequency || 1),
      duration: durationOptions.includes(duration) ? duration : "Custom",
      customDuration: durationOptions.includes(duration) ? "" : duration,
      color: config.color || subjectColors[0],
    });
    setMenuSubjectId(null);
    setError("");
    setModal({ type: "edit-subject", childId: child.id, subjectKey });
  };
  const saveSubject = async (event) => {
    event?.preventDefault();
    if (!selectedChild || busy) return;
    const subjectName = getDraftSubjectName();
    if (!subjectName) {
      setError("Enter a custom subject name.");
      requestAnimationFrame(() => subjectNameRef.current?.focus());
      return;
    }
    const duration = subjectDraft.duration === "Custom"
      ? Number(subjectDraft.customDuration)
      : Number(subjectDraft.duration);
    if (!Number.isInteger(duration) || duration < 5 || duration > 240) {
      setError("Enter a lesson duration from 5 to 240 minutes.");
      return;
    }
    const childSubjects = subjectsByChild[selectedChild.id] || {};
    if (isDuplicateSubject()) {
      setSubjectError(
        "This subject has already been added for this child. Choose a different subject.",
      );
      requestAnimationFrame(() => subjectNameRef.current?.focus());
      return;
    }
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    const latestSubjectsByChild = latest?.subjectsByChild || {};
    const latestChildSubjects = latestSubjectsByChild[selectedChild.id] || {};
    const isEdit = modal?.type === "edit-subject";
    const key = isEdit ? modal.subjectKey : `${subjectDraft.subject}-${crypto.randomUUID()}`;
    persistPlannerData({
      ...latest,
      subjectsByChild: {
        ...latestSubjectsByChild,
        [selectedChild.id]: {
          ...latestChildSubjects,
          [key]: {
            displayName: subjectName,
            curriculum: subjectDraft.curriculum.trim(),
            frequency: Number(subjectDraft.frequency),
            duration,
            color: subjectDraft.color,
          },
        },
      },
    });
    setBusy(false);
    subjectCloseControllerRef.current?.("save");
    setError("");
    setSubjectError("");
    setNotice(isEdit ? "Changes saved" : "Subject added successfully");
    onPlannerChanged?.();
  };
  const deleteSubject = async () => {
    if (!selectedChild || busy) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    const latestSubjectsByChild = latest?.subjectsByChild || {};
    const childSubjects = { ...(latestSubjectsByChild[selectedChild.id] || {}) };
    delete childSubjects[modal.subjectKey];
    persistPlannerData({
      ...latest,
      subjectsByChild: { ...latestSubjectsByChild, [selectedChild.id]: childSubjects },
    });
    setBusy(false);
    setModal(null);
    setNotice("Subject deleted successfully");
    onPlannerChanged?.();
  };
  const subjectRows = (child, rows) =>
    rows.map(([key, s, c, curr, days, duration, config]) => {
      const curriculumLabel = curr?.trim() ? `Curriculum: ${curr.trim()}` : "";
      return <div className="subject-row" key={key} role="group"
        aria-label={`${s}${curriculumLabel ? `, ${curriculumLabel.toLowerCase()}` : ""}, ${days} days per week, ${duration} minutes per lesson.`}>
        <i style={{ background: c }}></i>
        <b>{s}</b>
        {curriculumLabel && <span className="subject-curriculum" title={curriculumLabel}>{curriculumLabel}</span>}
        <small className="subject-schedule">{days} days/wk · {duration} min</small>
        <div className="subject-menu-wrap">
          <button type="button" aria-label={`Manage ${s}`} aria-haspopup="menu"
            aria-expanded={menuSubjectId === `${child.id}:${key}`}
            onClick={() => setMenuSubjectId(menuSubjectId === `${child.id}:${key}` ? null : `${child.id}:${key}`)}>
            <I.MoreHorizontal />
          </button>
          {menuSubjectId === `${child.id}:${key}` && <div className="child-menu subject-menu" role="menu">
            <button role="menuitem" onClick={() => openEditSubject(child, key, config)}>Edit subject</button>
            <button role="menuitem" className="danger" onClick={() => {
              setMenuSubjectId(null);
              setModal({ type: "delete-subject", childId: child.id, subjectKey: key });
            }}>Delete subject</button>
          </div>}
        </div>
      </div>;
    });
  return (
    <>
      {notice && (
        <div className="settings-notice success" role="status">
          <I.CheckCircle2 /> {notice}
        </div>
      )}
      <div className="page-action" id="children-page-start" tabIndex="-1">
        <div>
          <h2>Your children</h2>
          <p>
            Use only a first name or nickname to protect your child’s privacy.
          </p>
        </div>
        <Button onClick={openAddChild}>
          <I.Plus /> Add child
        </Button>
      </div>
      <div className="children-grid">
        {!children.length && (
          <section className="card empty-setup planner-empty-state children-empty-card">
            <I.UserPlus />
            <h2>No children added yet.</h2>
            <p>Your school year is saved. Add a child whenever you’re ready.</p>
            <Button onClick={openAddChild}><I.Plus /> Add child</Button>
          </section>
        )}
        {children.map((child) => {
          const childSubjects = Object.entries(subjectsByChild[child.id] || {}).map(
            ([name, config]) => [
              name,
              config.displayName || (name === "Other" ? config.customName : name),
              config.color,
              config.curriculum,
              config.frequency,
              Number(config.duration || plannerData?.setup?.schedule?.duration || 0),
              config,
            ],
          );
          return <section className="card child" key={child.id}>
          <div className="child-title">
            <div className="avatar sage">{child.name.charAt(0).toUpperCase()}</div>
            <div>
              <h3>{child.name}</h3>
              <p>{child.grade}{child.age ? ` · Age ${child.age}` : ""}</p>
            </div>
            <div className="child-menu-wrap">
            <button
              aria-label={`Manage ${child.name}`}
              aria-haspopup="menu"
              aria-expanded={menuChildId === child.id}
              onClick={() => setMenuChildId(menuChildId === child.id ? null : child.id)}
            >
              <I.MoreHorizontal />
            </button>
            {menuChildId === child.id && (
              <div className="child-menu" role="menu">
                <button role="menuitem" onClick={() => openEditChild(child)}>Edit child</button>
                <button role="menuitem" className="danger" onClick={() => {
                  setMenuChildId(null);
                  setModal({ type: "delete-child", childId: child.id });
                }}>Delete child</button>
              </div>
            )}
            </div>
          </div>
          <p className="eyebrow">SUBJECTS</p>
          {childSubjects.length ? subjectRows(child, childSubjects) : <p className="child-empty-subjects">No subjects added yet.</p>}
          <Button
            variant="secondary"
            onPointerDown={() => { subjectExteriorStateRef.current = captureExteriorState(); }}
            onClick={() => openAddSubject(child)}
          >
            <I.Plus /> Add subject
          </Button>
        </section>})}
      </div>
      {(modal?.type === "add-child" || modal?.type === "edit-child") && (
        <SettingsModal
          title={modal.type === "add-child" ? "Add child" : `Edit ${selectedChild?.name || "child"}`}
          onClose={closeModal}
          positionKey={modal.type === "add-child" ? "child-add" : "child"}
          sourcePage="Children"
          exteriorState={childExteriorStateRef.current}
        >
          <form className="form-stack child-modal-form" onSubmit={saveChild}>
            <Field label="First name or nickname">
              <input value={childDraft.name} onChange={(event) => setChildDraft((current) => ({ ...current, name: event.target.value }))} />
            </Field>
            <Field label="Grade">
              <select value={childDraft.grade} onChange={(event) => setChildDraft((current) => ({ ...current, grade: event.target.value }))}>
                {gradeOptions.map((grade) => <option key={grade}>{grade}</option>)}
              </select>
            </Field>
            <Field label="Age (optional)">
              <input type="number" min="2" max="21" value={childDraft.age} onChange={(event) => setChildDraft((current) => ({ ...current, age: event.target.value }))} />
            </Field>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="help-modal-actions modal-form-actions">
              <Button type="button" variant="secondary" disabled={busy} onClick={closeModal}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? "Saving…" : modal.type === "add-child" ? "Add child" : "Save changes"}</Button>
            </div>
          </form>
        </SettingsModal>
      )}
      {modal?.type === "delete-child" && selectedChild && (
        <SettingsModal title={`Delete ${selectedChild.name}?`} onClose={closeModal}>
          <p>This will also remove this child’s subjects, lessons, and progress. This action cannot be undone.</p>
          <div className="help-modal-actions modal-form-actions">
            <Button variant="secondary" disabled={busy} onClick={closeModal}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={deleteChild}>{busy ? "Saving…" : "Delete child"}</Button>
          </div>
        </SettingsModal>
      )}
      {(modal?.type === "add-subject" || modal?.type === "edit-subject") && selectedChild && (
        <SettingsModal
          title={`${modal.type === "add-subject" ? "Add" : "Edit"} subject for ${selectedChild.name}`}
          onClose={(reason) => closeModal(reason === "save")}
          positionKey={modal.type === "add-subject" ? "children-subject-add" : "children-subject"}
          sourcePage="Children"
          exteriorState={subjectExteriorStateRef.current}
          closeControllerRef={subjectCloseControllerRef}
        >
          <form className="form-stack child-modal-form" onSubmit={saveSubject}>
            <Field label="Subject name">
              <select ref={subjectNameRef} value={subjectDraft.subject}
                aria-invalid={Boolean(subjectError)}
                aria-describedby={subjectError ? "subject-name-error" : undefined}
                onChange={(event) => updateSubjectName({ subject: event.target.value })}>
                {subjectOptions.map((subject) => <option key={subject}>{subject}</option>)}
              </select>
            </Field>
            {subjectDraft.subject === "Other" && <Field label="Custom subject name"><input aria-label="Custom subject name" value={subjectDraft.customName}
              aria-invalid={Boolean(subjectError)} aria-describedby={subjectError ? "subject-name-error" : undefined}
              onChange={(event) => updateSubjectName({ customName: event.target.value })} /></Field>}
            {subjectError && <div id="subject-name-error" className="subject-validation-error" aria-live="polite">
              <I.TriangleAlert /> <span>{subjectError}</span>
            </div>}
            <Field label="Curriculum name (optional)"><input value={subjectDraft.curriculum} onChange={(event) => setSubjectDraft((current) => ({ ...current, curriculum: event.target.value }))} /></Field>
            <div className="grid2">
              <Field label="Days per week"><select value={subjectDraft.frequency} onChange={(event) => setSubjectDraft((current) => ({ ...current, frequency: Number(event.target.value) }))}>{frequencyOptions.map((days) => <option key={days} value={days}>{days} {days === 1 ? "day" : "days"}/week</option>)}</select></Field>
              <Field label="Default lesson duration"><select value={subjectDraft.duration} onChange={(event) => setSubjectDraft((current) => ({ ...current, duration: event.target.value === "Custom" ? "Custom" : Number(event.target.value) }))}>{durationOptions.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}<option value="Custom">Custom</option></select></Field>
            </div>
            {subjectDraft.duration === "Custom" && <Field label="Custom duration (minutes)"><input type="number" min="5" max="240" value={subjectDraft.customDuration} onChange={(event) => setSubjectDraft((current) => ({ ...current, customDuration: event.target.value }))} /></Field>}
            <fieldset className="subject-color-field">
              <legend>Subject color</legend>
              <div className="subject-color-options">
                {subjectColors.map((color) => <label key={color} title={color}>
                  <input type="radio" name="subject-color" value={color} checked={subjectDraft.color === color} onChange={() => setSubjectDraft((current) => ({ ...current, color }))} />
                  <span style={{ background: color }}></span>
                </label>)}
              </div>
            </fieldset>
            {error && <p className="field-error" role="alert">{error}</p>}
            <div className="help-modal-actions modal-form-actions">
              <Button type="button" variant="secondary" disabled={busy} onClick={() => subjectCloseControllerRef.current?.("cancel")}>Cancel</Button>
              <Button type="submit" disabled={busy || Boolean(subjectError)}>{busy ? "Saving…" : modal.type === "add-subject" ? "Add subject" : "Save changes"}</Button>
            </div>
          </form>
        </SettingsModal>
      )}
      {modal?.type === "delete-subject" && selectedChild && (
        <SettingsModal title="Delete subject?" onClose={closeModal}>
          <p>Delete {subjectsByChild[selectedChild.id]?.[modal.subjectKey]?.displayName || modal.subjectKey} from {selectedChild.name}? Related subject details will also be removed.</p>
          <div className="help-modal-actions modal-form-actions">
            <Button variant="secondary" disabled={busy} onClick={closeModal}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={deleteSubject}>{busy ? "Saving…" : "Delete subject"}</Button>
          </div>
        </SettingsModal>
      )}
      {modal?.type === "children-help" && (
        <SettingsModal title="Children & Subjects" onClose={closeModal}>
          <div className="children-help-content">
            <p>Manage each child and keep their subjects organized in one place.</p>
            <ul>
              <li><b>Add a child:</b> Choose Add child, enter a first name or nickname, grade, and optional age.</li>
              <li><b>Edit a child:</b> Open the three-dot menu on the child’s card and choose Edit child.</li>
              <li><b>Add a subject:</b> Use Add subject inside the correct child’s card.</li>
              <li><b>Edit a subject:</b> Open its three-dot menu to change the subject, curriculum, days per week, lesson duration, or color.</li>
              <li><b>Duplicate subjects:</b> A child can have each subject only once. Different children may use the same subject.</li>
              <li><b>Curriculum:</b> Add or change the curriculum name at any time; it is optional.</li>
              <li><b>Delete a subject:</b> Choose Delete subject and confirm before it is removed.</li>
              <li><b>Delete a child:</b> This also removes that child’s subjects, lessons, and progress after confirmation.</li>
            </ul>
          </div>
          <div className="help-modal-actions modal-form-actions">
            <Button type="button" className="primary-return-action" onClick={closeModal}>Back to Children</Button>
          </div>
        </SettingsModal>
      )}
    </>
  );
}
function Lessons({ setPage, plannerData, onPlannerChanged, helpRequest = 0, onHelpClosed }) {
  const setup = plannerData?.setup || {};
  const children = plannerData?.children || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const lessons = plannerData?.lessons || [];
  const savedSettings = readStoredJson("nurtured-demo-v1-settings") || {};
  const schoolYear = {
    ...(savedSettings.schoolYear || {}),
    ...(setup.schoolYear || {}),
  };
  const timeZone = schoolYear.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [search, setSearch] = useState("");
  const [childFilter, setChildFilter] = useState("all");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [modal, setModal] = useState(null);
  const [menuLessonId, setMenuLessonId] = useState(null);
  const [draft, setDraft] = useState({ childId: "", subjectKey: "", title: "", date: "", startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (helpRequest) setModal({ type: "help" });
  }, [helpRequest]);
  useEffect(() => {
    const close = (event) => {
      if (!event.target.closest(".lesson-menu-wrap")) setMenuLessonId(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const selectedSubjects = subjectsByChild[draft.childId] || {};
  const selectedLesson = lessons.find((lesson) => lesson.id === modal?.lessonId);
  const normalizeSubjectName = (value) => String(value || "").trim().toLocaleLowerCase();
  const subjectOptions = Array.from(
    Object.values(subjectsByChild).flatMap((items) => Object.entries(items || {}))
      .reduce((options, [key, subject]) => {
        const name = String(subject.displayName || key).trim();
        const normalizedName = normalizeSubjectName(name);
        if (!options.has(normalizedName)) options.set(normalizedName, name);
        return options;
      }, new Map()).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));
  const lessonSubjectName = (lesson) => {
    const storedSubject = subjectsByChild[lesson.childId]?.[lesson.subjectKey];
    return storedSubject?.displayName || lesson.subject || lesson.subjectKey;
  };
  const filteredLessons = lessons
    .filter((lesson) => !search.trim() || lesson.title?.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((lesson) => childFilter === "all" || lesson.childId === childFilter)
    .filter((lesson) => subjectFilter === "all" || normalizeSubjectName(lessonSubjectName(lesson)) === subjectFilter)
    .filter((lesson) => statusFilter === "all" || (lesson.status || "Planned") === statusFilter)
    .filter((lesson) => !dateFrom || lesson.date >= dateFrom)
    .filter((lesson) => !dateTo || lesson.date <= dateTo)
    .sort((a, b) => `${a.date || ""}T${a.startTime || "23:59"}`.localeCompare(`${b.date || ""}T${b.startTime || "23:59"}`));
  const hasFilters = Boolean(search || childFilter !== "all" || subjectFilter !== "all" || statusFilter !== "all" || dateFrom || dateTo);

  const resetFilters = () => {
    setSearch(""); setChildFilter("all"); setSubjectFilter("all"); setStatusFilter("all"); setDateFrom(""); setDateTo("");
  };
  const openAdd = () => {
    const generationSnapshot = captureExteriorState("Lessons");
    setDraft({ childId: "", subjectKey: "", title: "", date: isoDateInTimeZone(new Date(), timeZone), startTime: "", durationChoice: "", duration: "", notes: "", status: "Planned" });
    setErrors({}); setNotice(""); setModal({ type: "add", generationSnapshot });
  };
  const openEdit = (lesson) => {
    const generationSnapshot = captureExteriorState("Lessons");
    const child = children.find((item) => item.id === lesson.childId || item.name === lesson.child);
    const childId = lesson.childId || child?.id || "";
    const childSubjects = subjectsByChild[childId] || {};
    const subjectKey = lesson.subjectKey || Object.entries(childSubjects).find(([, item]) => (item.displayName || "") === lesson.subject)?.[0] || "";
    const duration = Number(lesson.duration);
    setDraft({ childId, subjectKey, title: lesson.title || "", date: lesson.date || isoDateInTimeZone(new Date(), timeZone), startTime: lesson.startTime || lesson.time || "", durationChoice: LESSON_DURATION_OPTIONS.includes(duration) ? String(duration) : "custom", duration: String(lesson.duration || ""), notes: lesson.notes || "", status: lesson.status || "Planned" });
    setErrors({}); setNotice(""); setMenuLessonId(null); setModal({ type: "edit", lessonId: lesson.id, generationSnapshot });
  };
  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
  };
  const chooseChild = (childId) => {
    setDraft((current) => ({ ...current, childId, subjectKey: "", durationChoice: "", duration: "" }));
    setErrors((current) => ({ ...current, childId: "", subjectKey: "", duration: "" }));
  };
  const chooseSubject = (subjectKey) => {
    const config = (subjectsByChild[draft.childId] || {})[subjectKey];
    const duration = Number(config?.duration);
    setDraft((current) => ({ ...current, subjectKey, durationChoice: Number.isFinite(duration) ? LESSON_DURATION_OPTIONS.includes(duration) ? String(duration) : "custom" : current.durationChoice, duration: Number.isFinite(duration) ? String(duration) : current.duration }));
    setErrors((current) => ({ ...current, subjectKey: "", duration: "" }));
  };
  const chooseDuration = (durationChoice) => {
    setDraft((current) => ({ ...current, durationChoice, duration: durationChoice === "custom" ? LESSON_DURATION_OPTIONS.includes(Number(current.duration)) ? "" : current.duration : durationChoice }));
    setErrors((current) => ({ ...current, duration: "" }));
  };
  const validate = () => {
    const next = {};
    if (!draft.childId) next.childId = "Select a child.";
    if (!draft.subjectKey) next.subjectKey = "Select a subject.";
    if (!draft.title.trim()) next.title = "Enter a lesson title.";
    if (!isValidIsoDate(draft.date)) next.date = "Choose a valid date.";
    const duration = Number(draft.duration);
    if (!draft.durationChoice) next.duration = "Select a duration.";
    else if (!Number.isInteger(duration) || duration < 1 || duration > 600) next.duration = "Enter a duration between 1 and 600 minutes.";
    setErrors(next);
    return !Object.keys(next).length;
  };
  const saveLesson = async (event) => {
    event.preventDefault();
    if (busy || !validate()) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const child = children.find((item) => item.id === draft.childId);
    const config = (subjectsByChild[draft.childId] || {})[draft.subjectKey];
    const lesson = { ...(selectedLesson || {}), id: selectedLesson?.id || crypto.randomUUID(), childId: draft.childId, child: child.name, subjectKey: draft.subjectKey, subject: config.displayName || draft.subjectKey, title: draft.title.trim(), date: draft.date, startTime: draft.startTime, duration: Number(draft.duration), notes: draft.notes.trim(), status: draft.status || "Planned", color: config.color || "#859BA5", outsideSchoolYear: isDateOutsideSchoolYear(draft.date, schoolYear) };
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: selectedLesson
      ? (latest.lessons || []).map((item) => item.id === lesson.id ? lesson : item)
      : [...(latest.lessons || []), lesson] });
    setBusy(false); setModal(null); setNotice(selectedLesson ? "Lesson updated successfully" : "Lesson added successfully"); onPlannerChanged?.();
  };
  const deleteLesson = async () => {
    if (!selectedLesson || busy) return;
    setBusy(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const latest = loadPlannerData();
    persistPlannerData({ ...latest, lessons: (latest.lessons || []).filter((lesson) => lesson.id !== selectedLesson.id) });
    setBusy(false); setModal(null); setNotice("Lesson deleted successfully"); onPlannerChanged?.();
  };

  return <>
    {notice && <div className="settings-notice success" role="status"><I.CheckCircle2 /> {notice}</div>}
    <section className="lessons-intro">
      <div><h2>Lesson library</h2><p>Search, review, and manage every lesson in one place.</p></div>
      <div className="lessons-intro-actions"><Button variant="secondary" onClick={() => setPage("Planner")}><I.CalendarDays /> View Planner</Button><Button onClick={openAdd}><I.Plus /> Add lesson</Button></div>
    </section>
    <section className="card lessons-filters" aria-label="Lesson filters">
      <Field label="Search by lesson title" value={search} placeholder="Search lessons" onChange={(event) => setSearch(event.target.value)} />
      <Field label="Child"><select value={childFilter} onChange={(event) => setChildFilter(event.target.value)}><option value="all">All children</option>{children.map((child) => <option value={child.id} key={child.id}>{child.name}</option>)}</select></Field>
      <Field label="Subject"><select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}><option value="all">All subjects</option>{subjectOptions.map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></Field>
      <Field label="Status"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="Planned">Planned</option><option value="Completed">Completed</option></select></Field>
      <Field label="From" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} />
      <Field label="To" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} />
      <Button variant="secondary" className="lessons-reset" disabled={!hasFilters} onClick={resetFilters}><I.RotateCcw /> Reset filters</Button>
    </section>
    {!lessons.length ? <section className="card lessons-empty"><I.BookOpen /><h3>No lessons yet</h3><p>Add your first lesson to begin building your lesson library.</p><Button onClick={openAdd}><I.Plus /> Add lesson</Button></section>
      : !filteredLessons.length ? <section className="card lessons-empty"><I.SearchX /><h3>No lessons match these filters</h3><p>Try changing your search, child, subject, status, or date range.</p><Button variant="secondary" onClick={resetFilters}>Reset filters</Button></section>
      : <section className="lessons-list" aria-label={`${filteredLessons.length} lessons`}>
        <div className="lessons-list-summary"><b>{filteredLessons.length} {filteredLessons.length === 1 ? "lesson" : "lessons"}</b><span>Sorted by date and time</span></div>
        {filteredLessons.map((lesson) => {
          const child = children.find((item) => item.id === lesson.childId);
          const config = subjectsByChild[lesson.childId]?.[lesson.subjectKey];
          const color = config?.color || lesson.color || "#859BA5";
          return <article className="card lesson-library-row" key={lesson.id} style={{ "--lesson-color": color }}>
            <span className="lesson-library-color" aria-hidden="true"></span>
            <button type="button" className="lesson-library-title lesson-details-trigger" aria-label={`Read ${lesson.title}`} onClick={() => setModal({ type: "details", lessonId: lesson.id })}><b>{lesson.title}</b><span>{child?.name || lesson.child} · {config?.displayName || lesson.subject}</span>{lesson.notes?.trim() && <p className="lesson-notes-preview">{lesson.notes}</p>}</button>
            <div className="lesson-library-detail"><b>{localDate(lesson.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</b><span>{lesson.startTime ? formatLessonTime(lesson.startTime) : "No start time"}</span></div>
            <div className="lesson-library-detail"><b>{lesson.duration} min</b><span className={`lesson-status ${lesson.status === "Completed" ? "completed" : "planned"}`}>{lesson.status || "Planned"}</span></div>
            <div className="lesson-menu-wrap"><button type="button" aria-label={`Manage ${lesson.title}`} aria-haspopup="menu" aria-expanded={menuLessonId === lesson.id} onClick={() => setMenuLessonId(menuLessonId === lesson.id ? null : lesson.id)}><I.MoreHorizontal /></button>{menuLessonId === lesson.id && <div className="child-menu lesson-menu" role="menu"><button role="menuitem" onClick={() => openEdit(lesson)}>Edit lesson</button><button role="menuitem" className="danger" onClick={() => { setMenuLessonId(null); setModal({ type: "delete", lessonId: lesson.id }); }}>Delete lesson</button></div>}</div>
          </article>;
        })}
      </section>}
    {(modal?.type === "add" || modal?.type === "edit") && <SharedLessonEditor exteriorState={modal.generationSnapshot} sourcePage="Lessons" plannerData={plannerData} mode={modal.type} lessonId={modal.lessonId} initialChildId={draft.childId} initialDate={draft.date || isoDateInTimeZone(new Date(), timeZone)} schoolYear={schoolYear} onClose={() => setModal(null)} onChanged={onPlannerChanged} onSaved={(message) => setNotice(message)} />}
    {modal?.type === "details" && <LessonDetails lesson={selectedLesson} children={children} subjectsByChild={subjectsByChild} onClose={() => setModal(null)} />}
    {modal?.type === "delete" && selectedLesson && <SettingsModal title="Delete this lesson?" onClose={() => !busy && setModal(null)}><p>This lesson will be removed from the planner. This action cannot be undone.</p><div className="help-modal-actions modal-form-actions"><Button variant="secondary" disabled={busy} onClick={() => setModal(null)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={deleteLesson}>{busy ? "Saving…" : "Delete lesson"}</Button></div></SettingsModal>}
    {modal?.type === "help" && <SettingsModal title="Using the Lesson Library" onClose={() => { setModal(null); onHelpClosed?.(); }}><ul><li>Search lesson titles or narrow the list by child, subject, status, and date.</li><li>Choose Add lesson to schedule a new lesson using the same form as Planner.</li><li>Use the three-dot menu to edit or delete a lesson.</li><li>Reset filters returns the complete lesson library.</li></ul><div className="help-modal-actions"><Button className="primary-return-action" onClick={() => { setModal(null); onHelpClosed?.(); }}>Back to Lessons</Button></div></SettingsModal>}
  </>;
}

const excludedProgressStatuses = new Set(["cancelled", "canceled", "deleted"]);

export function isProgressLessonIncluded(lesson) {
  if (!lesson || lesson.deleted || lesson.isDeleted || lesson.deletedAt) return false;
  const status = String(lesson.status || "Planned").trim().toLowerCase();
  return isValidIsoDate(lesson.date) && !excludedProgressStatuses.has(status);
}

function progressLessonDuration(lesson) {
  const duration = Number(lesson?.duration || 0);
  return Number.isFinite(duration) && duration > 0 ? duration : 0;
}

export function formatProgressMinutes(minutes) {
  const safeMinutes = Math.max(0, Math.round(Number(minutes) || 0));
  if (safeMinutes < 60) return `${safeMinutes}m`;
  const hours = Math.floor(safeMinutes / 60);
  const remainder = safeMinutes % 60;
  return `${hours}h${remainder ? ` ${remainder}m` : ""}`;
}

export function summarizeProgressLessons(lessons) {
  const validLessons = (lessons || []).filter(isProgressLessonIncluded);
  const completedLessons = validLessons.filter(
    (lesson) => String(lesson.status || "").trim().toLowerCase() === "completed",
  );
  const planned = validLessons.length;
  const completed = completedLessons.length;
  const percentage = planned
    ? Math.min(100, Math.max(0, Math.round((completed / planned) * 100)))
    : 0;
  return {
    planned,
    completed,
    percentage,
    plannedMinutes: validLessons.reduce((total, lesson) => total + progressLessonDuration(lesson), 0),
    completedMinutes: completedLessons.reduce((total, lesson) => total + progressLessonDuration(lesson), 0),
  };
}

export function lessonsForProgressWeek(lessons, weekStart) {
  const firstDate = isoDate(weekStart);
  const lastDate = isoDate(addDays(weekStart, 6));
  return (lessons || []).filter(
    (lesson) => isProgressLessonIncluded(lesson)
      && lesson.date >= firstDate
      && lesson.date <= lastDate,
  );
}

function lessonMatchesProgressChild(lesson, child) {
  return String(lesson.childId ?? "") === String(child.id ?? "")
    || (!lesson.childId && lesson.child === child.name);
}

export function summarizeProgressBySubject(lessons, children, subjectsByChild = {}) {
  const groups = new Map();
  for (const lesson of (lessons || []).filter(isProgressLessonIncluded)) {
    const child = (children || []).find((item) => lessonMatchesProgressChild(lesson, item));
    const childId = String(child?.id ?? lesson.childId ?? lesson.child ?? "unknown-child");
    const subjectKey = String(lesson.subjectKey || lesson.subject || "Unassigned");
    const key = `${childId}::${subjectKey}`;
    const subject = subjectsByChild?.[child?.id]?.[lesson.subjectKey];
    const current = groups.get(key) || {
      key,
      childId,
      childName: child?.name || lesson.child || "Unknown child",
      subjectName: subject?.displayName || lesson.subject || subjectKey,
      lessons: [],
    };
    current.lessons.push(lesson);
    groups.set(key, current);
  }
  return Array.from(groups.values()).map((group) => ({
    ...group,
    ...summarizeProgressLessons(group.lessons),
  }));
}

function Progress({ plannerData }) {
  const setup = plannerData?.setup || {};
  const children = plannerData?.children || [];
  const lessons = plannerData?.lessons || [];
  const subjectsByChild = plannerData?.subjectsByChild || {};
  const savedSettings = readStoredJson("nurtured-demo-v1-settings") || {};
  const setupSchoolYear = setup.schoolYear || {};
  const savedSchoolYear = savedSettings.schoolYear || {};
  const schoolYear = {
    ...setupSchoolYear,
    ...savedSchoolYear,
    firstDay: savedSchoolYear.firstDay || setupSchoolYear.firstDay || "Monday",
    timeZone: savedSchoolYear.timeZone || setupSchoolYear.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  const todayValue = isoDateInTimeZone(new Date(), schoolYear.timeZone);
  const todayDate = localDate(todayValue);
  const [weekStart, setWeekStart] = useState(() => startOfPlannerWeek(todayDate, schoolYear.firstDay));
  const [childFilter, setChildFilter] = useState("all");

  useEffect(() => {
    setWeekStart(startOfPlannerWeek(todayDate, schoolYear.firstDay));
  }, [schoolYear.firstDay, schoolYear.timeZone, todayValue]);
  useEffect(() => {
    if (childFilter !== "all" && !children.some((child) => String(child.id) === childFilter)) {
      setChildFilter("all");
    }
  }, [childFilter, children]);

  const selectedWeekLessons = lessonsForProgressWeek(lessons, weekStart);
  const filteredWeekLessons = childFilter === "all"
    ? selectedWeekLessons
    : selectedWeekLessons.filter((lesson) => {
        const child = children.find((item) => String(item.id) === childFilter);
        return child ? lessonMatchesProgressChild(lesson, child) : false;
      });
  const overall = summarizeProgressLessons(filteredWeekLessons);
  const visibleChildren = childFilter === "all"
    ? children
    : children.filter((child) => String(child.id) === childFilter);
  const subjectProgress = summarizeProgressBySubject(filteredWeekLessons, children, subjectsByChild);
  const rangeLabel = plannerWeekLabel(weekStart);

  return (
    <div className="progress-page">
      <section className="planner-toolbar progress-toolbar" aria-label="Progress controls">
        <div className="planner-week-nav">
          <Button variant="secondary" onClick={() => setWeekStart(startOfPlannerWeek(todayDate, schoolYear.firstDay))}>Today</Button>
          <button type="button" className="icon-button" aria-label="Previous week" onClick={() => setWeekStart(addDays(weekStart, -7))}><I.ChevronLeft /></button>
          <button type="button" className="icon-button" aria-label="Next week" onClick={() => setWeekStart(addDays(weekStart, 7))}><I.ChevronRight /></button>
          <h2 aria-live="polite">{rangeLabel}</h2>
        </div>
        <div className="planner-actions">
          <label className="planner-filter">
            <span>Child</span>
            <select aria-label="All children" value={childFilter} onChange={(event) => setChildFilter(event.target.value)}>
              <option value="all">All children</option>
              {children.map((child) => <option value={String(child.id)} key={child.id}>{child.name}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="progress-summary-grid" aria-label={`Weekly summary for ${rangeLabel}`}>
        {[
          ["Lessons planned", overall.planned],
          ["Lessons completed", overall.completed],
          ["Completion rate", `${overall.percentage}%`],
          ["Planned time", formatProgressMinutes(overall.plannedMinutes)],
          ["Completed time", formatProgressMinutes(overall.completedMinutes)],
        ].map(([label, value]) => (
          <article className="card progress-stat" key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </article>
        ))}
      </section>

      <section className="card progress-overall-card">
        <div className="progress-overall-heading">
          <div>
            <p className="eyebrow">OVERALL PROGRESS</p>
            <h3>{overall.completed} of {overall.planned} lessons completed — {overall.percentage}%</h3>
          </div>
          <b>{overall.percentage}%</b>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${overall.percentage}% of lessons completed`}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={overall.percentage}
        >
          <span style={{ width: `${overall.percentage}%` }}></span>
        </div>
        {!overall.planned && <p className="progress-empty-message">No lessons planned for this week.</p>}
      </section>

      <section className="progress-by-child" aria-labelledby="progress-by-child-title">
        <h2 id="progress-by-child-title">Progress by child</h2>
        <div className="progress-children-grid">
          {visibleChildren.map((child) => {
            const childProgress = summarizeProgressLessons(
              selectedWeekLessons.filter((lesson) => lessonMatchesProgressChild(lesson, child)),
            );
            return (
              <article className="card progress-child-card" key={child.id}>
                <div className="progress-child-heading">
                  <div>
                    <h3>{child.name}</h3>
                    {childProgress.planned
                      ? <p>{childProgress.completed} of {childProgress.planned} lessons</p>
                      : <p>No lessons planned</p>}
                  </div>
                  <b>{childProgress.percentage}%</b>
                </div>
                <p>{formatProgressMinutes(childProgress.completedMinutes)} of {formatProgressMinutes(childProgress.plannedMinutes)}</p>
                <div
                  className="progress-track small"
                  role="progressbar"
                  aria-label={`${child.name}: ${childProgress.percentage}% of lessons completed`}
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={childProgress.percentage}
                >
                  <span style={{ width: `${childProgress.percentage}%` }}></span>
                </div>
              </article>
            );
          })}
          {!visibleChildren.length && (
            <article className="card progress-no-children">
              <h3>No children added yet</h3>
              <p>Add a child from Children to see individual weekly progress.</p>
            </article>
          )}
        </div>
      </section>

      <section className="progress-by-subject" aria-labelledby="progress-by-subject-title">
        <h2 id="progress-by-subject-title">Progress by subject</h2>
        <div className="progress-subjects-grid">
          {subjectProgress.map((subject) => (
            <article className="card progress-subject-card" key={subject.key}>
              <div className="progress-subject-heading">
                <div>
                  <h3>{subject.subjectName}</h3>
                  {childFilter === "all" && <p>{subject.childName}</p>}
                </div>
                <b>{subject.percentage}%</b>
              </div>
              <p>{subject.completed} of {subject.planned} lessons</p>
              <p>{formatProgressMinutes(subject.completedMinutes)} of {formatProgressMinutes(subject.plannedMinutes)}</p>
              <div
                className="progress-track small"
                role="progressbar"
                aria-label={`${subject.subjectName}, ${subject.childName}: ${subject.percentage}% of lessons completed`}
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={subject.percentage}
              >
                <span style={{ width: `${subject.percentage}%` }}></span>
              </div>
            </article>
          ))}
          {!subjectProgress.length && (
            <p className="card progress-subject-empty">No subject lessons planned for this week.</p>
          )}
        </div>
      </section>
    </div>
  );
}
function startPlannerApp() {
  createRoot(document.getElementById("root")).render(<DemoApp />);
}

startPlannerApp();
