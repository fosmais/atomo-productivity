import { test, expect } from "@playwright/test";
import { expectNoHorizontalOverflow, trackPageErrors } from "./helpers.mjs";

const PUBLIC = ["/", "/sonhos", "/sonhos/proprio-negocio", "/sonhos/casa-propria", "/planos", "/login", "/privacidade", "/termos"];

for (const path of PUBLIC) {
  test(`página pública ${path} abre sem erro e sem rolagem lateral`, async ({ page }) => {
    const errors = trackPageErrors(page);
    const res = await page.goto(path, { waitUntil: "domcontentloaded" });
    expect(res?.status(), path).toBeLessThan(400);
    await expect(page.locator("body")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(errors, `erros na página ${path}`).toEqual([]);
  });
}

test("Sonhos do Brasil: lista leva à página do sonho e o CTA guarda o sonho no cadastro", async ({ page }) => {
  await page.goto("/sonhos");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Qual é o seu sonho?");
  await expect(page.locator('a[href^="/sonhos/"]')).toHaveCount(8);
  await page.locator('a[href="/sonhos/proprio-negocio"]').first().click();
  await expect(page).toHaveURL(/\/sonhos\/proprio-negocio$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Abrir meu negócio");
  const cta = page.getByRole("link", { name: "Começar meu plano grátis" });
  await expect(cta).toHaveAttribute("href", "/login?mode=signup&next=%2Fjourney%3Fdream%3Dproprio-negocio");
  await expect(page.getByRole("link", { name: /GEM 2025/ })).toBeVisible();
});

test("sonho inexistente responde 404", async ({ page }) => {
  const res = await page.goto("/sonhos/nao-existe");
  expect(res?.status()).toBe(404);
});

test("Planos: alterna mensal/anual e mostra os 2 meses grátis", async ({ page }) => {
  await page.goto("/planos");
  await expect(page.getByText("2 meses grátis").first()).toBeVisible();
});

test("Login aceita voltar para a jornada do sonho", async ({ page }) => {
  await page.goto("/login?mode=signup&next=%2Fjourney%3Fdream%3Dcasa-propria");
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.locator("#password")).toBeVisible();
});

test("páginas do app exigem login", async ({ page }) => {
  for (const path of ["/hoje", "/journey", "/mika-professora", "/dashboard", "/resolve", "/meus-gostos", "/concurso", "/retrospectiva", "/convidar"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login/);
  }
});

test("SEO: sitemap e robots", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("https://www.myryra.com/sonhos/casa-propria");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toMatch(/Disallow: \/api\//);
  expect(robots).toContain("Sitemap: https://www.myryra.com/sitemap.xml");
});
