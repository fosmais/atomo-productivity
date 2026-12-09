import { test, expect } from "@playwright/test";
import { expectNoHorizontalOverflow, trackPageErrors } from "./helpers.mjs";

// Signed-in flows against HML (homologação). Runs only when the CI has a test account:
// secrets E2E_EMAIL / E2E_PASSWORD (account without MFA, HML only — never production).
const email = process.env.E2E_EMAIL, password = process.env.E2E_PASSWORD;
test.skip(!email || !password, "Sem conta de teste de homologação (E2E_EMAIL/E2E_PASSWORD).");
test.describe.configure({ mode: "serial" });

async function login(page) {
  await page.goto("/login?next=%2Fhoje");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('form button[type="submit"]').last().click();
  await page.waitForURL(/\/hoje/, { timeout: 30_000 });
}

test("Você abre com as filas no primeiro card e o cofrinho", async ({ page }) => {
  const errors = trackPageErrors(page);
  await login(page);
  await page.waitForTimeout(2500); // cards chegam depois (regressão das filas deslocadas)
  const offsets = await page.locator("[data-shelf-row]").evaluateAll(rows => rows.map(r => r.scrollLeft));
  for (const x of offsets) expect(x, "fila de cards deve abrir no começo").toBe(0);
  await expect(page.locator("#cofrinho")).toBeVisible();
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("Planeja: link de sonho preenche a jornada (regressão do Montar meu plano)", async ({ page }) => {
  await login(page);
  await page.goto("/journey?dream=casa-propria");
  await expect(page.locator("#journey-goal-input")).toHaveValue("Comprar minha casa", { timeout: 15_000 });
  await expect(page).not.toHaveURL(/dream=/);
  await expectNoHorizontalOverflow(page);
});

test("Ensina: trilha de aulas abre a partir do formulário", async ({ page }) => {
  await login(page);
  await page.goto("/mika-professora");
  await page.locator("#lesson-topic").fill("Inglês para viagem");
  await page.getByRole("button", { name: /Criar trilha de aulas/ }).click();
  await expect(page.getByRole("heading", { name: /Trilha de aulas/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Criar \d+ aulas na agenda/ })).toBeEnabled();
  await expectNoHorizontalOverflow(page);
});

test("Planeja não mostra mais a aba Mais", async ({ page }) => {
  await login(page);
  await page.goto("/journey");
  await expect(page.getByRole("link", { name: "Minhas jornadas" }).or(page.getByRole("button", { name: "Minhas jornadas" })).first()).toBeVisible();
  await expect(page.getByText("MIKA Professora", { exact: true })).toHaveCount(0);
});
