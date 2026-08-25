import { act } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

const buttonNamed = (name, scope = document) => [...scope.querySelectorAll("button")]
  .find((button) => button.textContent.trim().includes(name));

const click = async (element) => {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeAll(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  document.body.innerHTML = '<div id="root"></div>';
  localStorage.clear();
  sessionStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("Network is disabled in demo tests"))));
  await act(async () => {
    await import("./main.jsx");
  });
});

describe("interactive demo interface", () => {
  it("opens directly on Today without a sign-in screen", () => {
    expect(document.querySelector(".main header h1")?.textContent).toBe("Today");
    expect(document.body.textContent).not.toMatch(/Sign in to your planner|Activate an Etsy Purchase/i);
  });

  it("permanently identifies sample information", () => {
    expect(document.querySelector(".demo-notice-bar")?.textContent).toContain("Interactive Demo");
    expect(document.querySelector(".demo-notice-bar")?.textContent).toContain("not connected to a real account");
    expect(document.body.textContent).toContain("SAMPLE DATA");
  });

  it("loads Taylor and the two fictional children", () => {
    expect(document.body.textContent).toContain("Taylor");
    expect(localStorage.getItem("nurtured-demo-v1-planner-data")).toContain("Avery");
    expect(localStorage.getItem("nurtured-demo-v1-planner-data")).toContain("Riley");
  });

  it("navigates among core demo pages", async () => {
    await click(buttonNamed("Planner", document.querySelector("aside")));
    expect(document.querySelector(".main header h1")?.textContent).toBe("Planner");
    await click(buttonNamed("Progress", document.querySelector("aside")));
    expect(document.querySelector(".main header h1")?.textContent).toBe("Progress");
    expect(document.body.textContent).toContain("Progress by child");
    expect(document.body.textContent).toContain("Progress by subject");
  });

  it("uses a safe Etsy link and the required purchase message", () => {
    const link = document.querySelector('.demo-purchase-callout a[href="https://studioakcire.etsy.com/"]');
    expect(link?.textContent).toContain("Get the full planner on Etsy");
    expect(link?.target).toBe("_blank");
    expect(link?.rel).toBe("noopener noreferrer");
    expect(document.body.textContent).toContain("Purchase Nurtured Learning Planner on Etsy to get your own private planner.");
  });

  it("resets only demo data and returns to Today", async () => {
    localStorage.setItem("nurtured-planner-data", "real-planner-sentinel");
    const planner = JSON.parse(localStorage.getItem("nurtured-demo-v1-planner-data"));
    planner.children.push({ id: "demo-temporary", name: "Temporary", grade: "4th Grade" });
    localStorage.setItem("nurtured-demo-v1-planner-data", JSON.stringify(planner));
    await click(buttonNamed("Reset Demo", document.querySelector(".demo-notice-bar")));
    expect(document.querySelector(".main header h1")?.textContent).toBe("Today");
    expect(localStorage.getItem("nurtured-demo-v1-planner-data")).not.toContain("Temporary");
    expect(localStorage.getItem("nurtured-planner-data")).toBe("real-planner-sentinel");
    expect(document.body.style.overflow).toBe("");
  });

  it("performs no JavaScript network request during demo use", () => {
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
