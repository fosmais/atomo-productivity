import { expect } from "@playwright/test";

/** No sideways page scroll on phones ("linguição" lateral / layout quebrado). */
export async function expectNoHorizontalOverflow(page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll, "a página não pode rolar para o lado").toBeLessThanOrEqual(width + 1);
}

/** Collects uncaught page errors (crashes), ignoring network noise from placeholder services. */
export function trackPageErrors(page) {
  const errors = [];
  page.on("pageerror", e => errors.push(String(e?.message ?? e)));
  return errors;
}
