import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { applyPortalEnv } from "./support/env";

applyPortalEnv();

const prisma = new PrismaClient();
const tenantId = process.env.NEXT_PUBLIC_TENANT_ID ?? "colegio-pruebas";
const otherTenantId = "e2e-otro-colegio";
const guardianRut = "22.222.222-2";
const foreignOrderPrefix = "E2E-AJENA-";

test.skip(
  process.env.EDUPAY_USE_DEMO_DATA !== "true",
  "Usa la familia con descuentos de EDUPAY_USE_DEMO_DATA.",
);

async function removeForeignData() {
  await prisma.transaction.deleteMany({ where: { buyOrder: { startsWith: foreignOrderPrefix } } });
  await prisma.guardianUser.deleteMany({ where: { tenantId: otherTenantId } });
  await prisma.tenant.deleteMany({ where: { id: otherTenantId } });
}

test.beforeAll(removeForeignData);
test.afterAll(async () => {
  await removeForeignData();
  await prisma.$disconnect();
});

test.beforeEach(async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("12.345.678-9 o nombre@empresa.cl").fill(guardianRut);
  await page.getByPlaceholder("Tu contraseña").fill("demo123");
  await Promise.all([
    page.waitForURL((url) => url.pathname === "/"),
    page.getByRole("button", { name: "Entrar al portal" }).click(),
  ]);
  await expect(page.getByRole("heading", { name: /Estado de Cuenta Familiar/i })).toBeVisible();
});

async function openHistory(page: Page, student: string) {
  await page.getByRole("button", { name: "Historial" }).filter({ visible: true }).first().click();
  await page.getByRole("button", { name: new RegExp(student) }).click();
}

async function expectNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("El estado de cuenta explica cada descuento y cobra solo el saldo", async ({ page }) => {
  const sofia = page.getByRole("article").filter({ hasText: "Sofía Rojas" });
  const diego = page.getByRole("article").filter({ hasText: "Diego Rojas" });

  const covered = sofia.getByText("Cubierta por la promoción Año completo por adelantado").filter({ visible: true });
  await expect(covered).toHaveCount(1);
  // La matrícula cubierta no tiene casilla: solo las dos mensualidades pagadas, deshabilitadas.
  await expect(sofia.getByRole("checkbox")).toHaveCount(2);
  await expect(sofia.getByRole("checkbox", { disabled: false })).toHaveCount(0);
  await expect(diego.getByText("Cubierta por Beca de excelencia").filter({ visible: true })).toHaveCount(1);

  const april = diego.locator("label").filter({ hasText: "05 de abril de 2027" });
  await expect(april.getByText("Segundo hijo · 15% menos").filter({ visible: true })).toBeVisible();
  await expect(april.getByText("Valor normal $240.000").first()).toBeAttached();
  await expect(diego.getByText("Convenio · 12,5% menos").filter({ visible: true })).toBeVisible();
  await expect(diego.getByText("Abonado $100.000 de $204.000").filter({ visible: true })).toBeVisible();

  const summary = diego.getByRole("region", { name: "Descuentos 2027" });
  await expect(summary).toContainText("Segundo hijo−$108.000");
  await expect(summary).toContainText("Total a pagar$518.000");

  await april.getByRole("checkbox").check();
  const request = page.waitForRequest("**/api/webpay/init");
  await page.route("**/api/webpay/init", (route) => route.fulfill({ status: 409, json: {} }));
  await page.getByRole("button", { name: "Pagar con Webpay" }).click();
  expect((await request).postDataJSON()).toMatchObject({ amount: 204_000, edupayPayload: [313] });
});

test("Un pago en el colegio entrega una constancia sin datos de Webpay", async ({ page }) => {
  await openHistory(page, "Sofía Rojas");
  const history = page.locator("section").filter({ has: page.getByRole("heading", { name: "Historial de pagos" }) }).last();
  await expect(history).toContainText("Pagos registrados2");
  await expect(history).toContainText("Total documentado$446.400");
  await expect(history).toContainText("29 de diciembre de 2026");
  await expect(history).toContainText("Transferencia");
  await expect(history).not.toContainText(/Webpay|Orden|Matrícula/);

  await page.getByRole("button", { name: "Ver constancia de Mensualidad 2027 · Marzo 2027" }).click();
  const dialog = page.getByRole("dialog", { name: "Pagado en el colegio" });
  await expect(dialog).toContainText("Constancia de pago");
  await expect(dialog).toContainText("Esta constancia no reemplaza la boleta.");
  await expect(dialog).toContainText("29 de diciembre de 2026");
  await expect(dialog).not.toContainText(/Webpay|Transbank|Orden|autorización/i);

  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Descargar PDF" }).click();
  const pdf = await readFile(await (await download).path(), "latin1");
  expect(pdf).toContain("Transferencia");
  expect(pdf).toContain("29 de diciembre de 2026");
  expect(pdf).not.toMatch(/Webpay|Transbank|ORDEN DE COMPRA|AUTORIZACI/i);
});

test("Un pago del portal muestra su transacción y nunca una ajena", async ({ page }) => {
  // Misma cuota y mismo monto, pero de otro apoderado y de otro colegio.
  const neighbor = await prisma.guardianUser.findFirstOrThrow({ where: { tenantId, rut: "12.345.678-9" } });
  await prisma.tenant.create({ data: { id: otherTenantId, name: "Otro colegio", domain: `${otherTenantId}.test` } });
  const stranger = await prisma.guardianUser.create({
    data: { tenantId: otherTenantId, rut: guardianRut, passwordHash: "sin-acceso" },
  });
  await prisma.transaction.createMany({
    data: [neighbor, stranger].map((guardian, index) => ({
      tenantId: guardian.tenantId, guardianId: guardian.id, buyOrder: `${foreignOrderPrefix}${index}`,
      amount: 104_000, status: "AUTHORIZED", authorizationCode: "AJENO", edupayPayload: [312],
      transactionDate: new Date("2026-12-23T14:05:00.000Z"),
    })),
  });
  await page.reload();
  expect(await page.content()).not.toMatch(/E2E-AJENA|AJENO/);

  await openHistory(page, "Diego Rojas");
  await page.getByRole("button", { name: "Ver comprobante de Matrícula 2027 · Diciembre 2026" }).click();
  const receipt = page.getByRole("dialog", { name: "Pago aprobado" });
  for (const value of ["OC-26121801", "QA7311", "•••• 6623", "3 cuotas", "18 de diciembre de 2026", "$240.000"]) {
    await expect(receipt).toContainText(value);
  }
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Ver constancia de Mensualidad 2027 · Marzo 2027" }).first().click();
  const record = page.getByRole("dialog", { name: "Pago registrado" });
  await expect(record).toContainText("Webpay");
  await expect(record).toContainText("23 de diciembre de 2026");
  await expect(record).not.toContainText(/Transbank|Orden|autorización|AJEN/i);
});

test("En un teléfono no hay desborde y el respaldo se usa con teclado", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByText("Segundo hijo · 15% menos").filter({ visible: true }).first()).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await openHistory(page, "Diego Rojas");
  await expectNoHorizontalOverflow(page);
  const trigger = page.getByRole("button", { name: "Ver comprobante de Matrícula 2027 · Diciembre 2026" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Cerrar documento" })).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Cerrar documento" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
