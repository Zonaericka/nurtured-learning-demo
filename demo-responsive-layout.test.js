import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const styles = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");

describe("demo responsive presentation", () => {
  it("clips horizontal overflow in the app shell", () => {
    expect(styles).toMatch(/\.main\s*\{[^}]*overflow-x:\s*clip/s);
  });

  it("shows the mobile bottom navigation at phone width", () => {
    expect(styles).toMatch(/@media\s*\(max-width:\s*520px\)[\s\S]*?\.mobile-nav\s*\{[^}]*display:\s*flex/);
  });

  it("stacks content cards at narrow widths", () => {
    expect(styles).toMatch(/@media\s*\(max-width:\s*900px\)[\s\S]*?\.children-grid[\s\S]*?grid-template-columns:\s*1fr/);
  });

  it("keeps the demo notice visible while scrolling", () => {
    expect(styles).toMatch(/\.demo-notice-bar\s*\{[^}]*position:\s*sticky[^}]*top:\s*0/s);
  });

  it("stacks the purchase callout on smaller screens", () => {
    expect(styles).toMatch(/@media\s*\(max-width:\s*700px\)[\s\S]*?\.demo-purchase-callout\s*\{[^}]*flex-direction:\s*column/s);
  });
});
