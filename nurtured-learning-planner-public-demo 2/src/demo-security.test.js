import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path) => readFileSync(join(root, path), "utf8");
const runtimeSource = ["src/main.jsx", "src/demoStore.js"].map(read).join("\n");

describe("demo privacy and release boundaries", () => {
  it("contains no Supabase, authentication, or planner API runtime", () => {
    expect(runtimeSource).not.toMatch(/supabase|planner-api|edge function|signInWithPassword|getAuthenticatedSession/i);
  });

  it("contains no browser network calls", () => {
    expect(read("src/main.jsx") + read("src/demoStore.js")).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket\s*\(/);
  });

  it("does not ship production backends, Sites bindings, or Netlify Functions", () => {
    expect(existsSync(join(root, "netlify/functions/planner-api.mjs"))).toBe(false);
    expect(existsSync(join(root, "supabase/functions"))).toBe(false);
    expect(existsSync(join(root, "supabase/migrations"))).toBe(false);
    expect(existsSync(join(root, ".openai/hosting.json"))).toBe(false);
    expect(existsSync(join(root, "server/sites-adapter.js"))).toBe(false);
  });

  it("does not ship a PWA service worker or manifest", () => {
    expect(existsSync(join(root, "public/sw.js"))).toBe(false);
    expect(existsSync(join(root, "public/manifest.webmanifest"))).toBe(false);
    expect(read("index.html")).not.toMatch(/rel=["']manifest|apple-mobile-web-app/i);
  });

  it("is explicitly excluded from search indexing", () => {
    expect(read("index.html")).toContain('name="robots" content="noindex, nofollow, noarchive, nosnippet"');
  });

  it("uses the exact interactive-demo title", () => {
    expect(read("index.html")).toContain("<title>Nurtured Learning Planner — Interactive Demo</title>");
  });

  it("contains no fixed access codes, private preview bypass, or revision diagnostics", () => {
    const forbiddenFixedCodes = [[1, 2, 3, 4, 5, 6].join(""), "0".repeat(6)];
    forbiddenFixedCodes.forEach((code) => expect(runtimeSource).not.toContain(code));
    expect(runtimeSource).not.toMatch(/private developer preview|enter preview planner|revision\s+\d+/i);
  });

  it("contains only the documented fictional sample identities", () => {
    expect(runtimeSource).toContain("Taylor");
    expect(runtimeSource).toContain("Avery");
    expect(runtimeSource).toContain("Riley");
  });

  it("uses only demo-prefixed planner browser keys", () => {
    const main = read("src/main.jsx");
    expect(main).not.toMatch(/["']nurtured-(?!demo)/);
    expect(main).toContain("nurtured-demo-v1-");
  });

  it("keeps the exact safe Etsy destination", () => {
    const main = read("src/main.jsx");
    expect(main).toContain('https://studioakcire.etsy.com/');
    expect(main).toContain('rel="noopener noreferrer"');
    expect(main).toContain('target="_blank"');
  });

  it("ships a static-only Netlify configuration", () => {
    const netlify = read("netlify.toml");
    expect(netlify).toContain('publish = "dist"');
    expect(netlify).toContain('command = "npm run build"');
    expect(netlify).not.toMatch(/function|SUPABASE|secret|token|api[_-]?key/i);
  });
});
