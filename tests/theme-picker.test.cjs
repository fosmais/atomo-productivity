const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = p => fs.readFileSync(p, "utf8");

test("each person picks the app colors; applied app-wide before paint", () => {
  assert.match(read("src/app/globals.css"), /@import "\.\/themes\.generated\.css";/);
  const css = read("src/app/themes.generated.css");
  for (const t of ["areia", "grafite", "verde"]) assert.match(css, new RegExp(`html\\[data-theme="${t}"\\]\\{--color-slate-50`));
  assert.match(css, /--color-violet-600/);                 // accent buttons follow the palette
  const layout = read("src/app/layout.tsx");
  assert.match(layout, /localStorage\.getItem\("myryra:theme"\)/);
  assert.match(layout, /suppressHydrationWarning/);
  const picker = read("src/components/theme-picker.tsx");
  assert.match(picker, /THEME_KEY = "myryra:theme"/);
  for (const id of ["myryra", "areia", "grafite", "verde"]) assert.match(picker, new RegExp(`id: "${id}"`));
  assert.match(read("src/app/hoje/page.tsx"), /<ThemePicker compact \/>/);
  assert.match(read("src/app/dashboard/theme-preferences.tsx"), /<ThemePicker \/>/);
});

test("every hard-coded dark background follows the palette (light theme gets a pale tint)", () => {
  const css = read("src/app/themes.generated.css");
  for (const hex of ["#0b1d1a", "#0b1630", "#1d160b", "#081321"]) {
    assert.ok(css.includes(`html[data-theme="areia"] [class*="bg-[${hex}]"]`), hex);
  }
  assert.match(css, /html\[data-theme="areia"\]\{[^}]*--color-blue-950:#eff6ff/);
});

test("todo fundo escuro usado nas telas existe nas três paletas (rode scripts/gen-themes.py)", () => {
  const { readFileSync, readdirSync } = require("node:fs");
  const css = readFileSync("src/app/themes.generated.css", "utf8");
  const missing = new Set();
  for (const f of readdirSync("src", { recursive: true })) {
    if (!/\.tsx?$/.test(f)) continue;
    for (const [, hex] of readFileSync(`src/${f}`, "utf8").matchAll(/(?:bg|from|via|to)-\[(#[0-9a-fA-F]{3,8})\]/g)) {
      const h = hex.slice(1), full = h.length === 3 ? [...h].map(c => c + c).join("") : h.slice(0, 6);
      const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255);
      if (0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.22) continue;
      for (const t of ["grafite", "verde", "areia"]) if (!css.includes(`html[data-theme="${t}"] [class*="bg-[${hex}]"]`)) missing.add(`${t} ${hex} ${f}`);
    }
  }
  assert.deepEqual([...missing], []);
});
