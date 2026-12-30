import { expect, test } from "@playwright/test";
import { applyPortalEnv } from "./support/env";

applyPortalEnv();

test.skip(
  process.env.EDUPAY_USE_DEMO_DATA !== "true",
  "Usa la familia con un abono de EDUPAY_USE_DEMO_DATA.",
);

test("Un abono recibido en el colegio se ve en la cuota y Webpay cobra el saldo", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("12.345.678-9 o nombre@empresa.cl").fill("12.345.678-9");
  await page.getByPlaceholder("Tu contraseña").fill("demo123");
  await Promise.all([
    page.waitForURL((url) => url.pathname === "/"),
    page.getByRole("button", { name: "Entrar al portal" }).click(),
  ]);

  const tomas = page.getByRole("article").filter({ hasText: "Tomás Fuentes" });
  await expect(tomas.getByText("Abonado $40.000 de $138.000").filter({ visible: true })).toHaveCount(1);
  // Las cuotas sin abono, vencidas o no, no muestran el texto.
  const martina = page.getByRole("article").filter({ hasText: "Martina Fuentes" });
  await expect(martina.getByText(/^Abonado/)).toHaveCount(0);

  await tomas.locator("label").filter({ hasText: "Abonado" }).getByRole("checkbox").check();
  const request = page.waitForRequest("**/api/webpay/init");
  await page.route("**/api/webpay/init", (route) => route.fulfill({ status: 409, json: {} }));
  await page.getByRole("button", { name: "Pagar con Webpay" }).click();
  expect((await request).postDataJSON()).toMatchObject({ amount: 98_000, edupayPayload: [105] });
});
