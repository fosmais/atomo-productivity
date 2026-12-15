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
