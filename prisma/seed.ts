import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const isProduction = process.env.NODE_ENV === "production";
const configuredTenantId = process.env.NEXT_PUBLIC_TENANT_ID;
const tenantId = configuredTenantId ?? "colegio-pruebas";

async function main() {
  if (isProduction && !configuredTenantId) {
    throw new Error("NEXT_PUBLIC_TENANT_ID debe estar definido en production.");
  }

  // ── 1. Usuario administrador ───────────────────────────────────
  const adminPassword = await bcrypt.hash("base2026", 10);
  const admin = await prisma.adminUser.upsert({
    where: { email: "admin@baselogic.cl" },
    update: {
      name: "BaseLogic Admin",
      password: adminPassword,
      role: "SUPERADMIN",
    },
    create: {
      email: "admin@baselogic.cl",
      password: adminPassword,
      name: "BaseLogic Admin",
      role: "SUPERADMIN",
    },
  });

  console.log(`✅ Super Admin: ${admin.email}`);

  // ── 2. Tenant ──────────────────────────────────────────────────
  const tenant = await prisma.tenant.upsert({
    where: { domain: "conquistadores.edupay.cl" },
    update: {
      id: tenantId,
      name: "Colegio Conquistadores",
      isActive: true,
    },
    create: {
      id: tenantId,
      name: "Colegio Conquistadores",
      domain: "conquistadores.edupay.cl",
      logoUrl: "/logo.png",
      themeColors: {
        primary: "#1a2779",
        secondary: "#e8b04d",
        background: "#ffffff",
      },
    },
  });

  console.log(`✅ Tenant: ${tenant.name} (${tenant.id})`);

  if (isProduction) {
    console.log("✅ Seed production: datos de prueba omitidos");
    return;
  }

  // ── 3. Apoderados ──────────────────────────────────────────────
  const hash1 = await bcrypt.hash("demo123", 10);
  const hash2 = await bcrypt.hash("test456", 10);

  // Apoderado 1 – Marcela Fuentes (2 alumnos: Martina 3°Medio, Tomás 5°Básico)
  const guardian1 = await prisma.guardianUser.upsert({
    where: {
      tenantId_rut: { tenantId: tenant.id, rut: "12.345.678-9" },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      rut: "12.345.678-9",
      email: "marcela.fuentes@example.com",
      passwordHash: hash1,
    },
  });

  console.log(`✅ Apoderado 1: ${guardian1.rut} / contraseña: demo123`);

  // Apoderado 2 – Roberto Sánchez (1 alumno: Valentina 1°Básico)
  const guardian2 = await prisma.guardianUser.upsert({
    where: {
      tenantId_rut: { tenantId: tenant.id, rut: "11.111.111-1" },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      rut: "11.111.111-1",
      email: "roberto.sanchez@example.com",
      passwordHash: hash2,
    },
  });

  console.log(`✅ Apoderado 2: ${guardian2.rut} / contraseña: test456`);

  // Apoderado 3 – Carolina Rojas (2 alumnos con descuentos 2027)
  const guardian3 = await prisma.guardianUser.upsert({
    where: {
      tenantId_rut: { tenantId: tenant.id, rut: "22.222.222-2" },
    },
    update: {},
    create: {
      tenantId: tenant.id,
      rut: "22.222.222-2",
      email: "carolina.rojas@example.com",
      passwordHash: hash1,
    },
  });

  console.log(`✅ Apoderado 3: ${guardian3.rut} / contraseña: demo123`);

  // ── 4. Transacciones de ejemplo ────────────────────────────────
  // Los ID numéricos corresponden a las cuotas de `EDUPAY_USE_DEMO_DATA`.
  const transactions = [
    {
      tenantId: tenant.id,
      guardianId: guardian3.id,
      buyOrder: "OC-26121801",
      amount: 240000,
      status: "AUTHORIZED",
      authorizationCode: "QA7311",
      cardLastFour: "6623",
      installmentsNumber: 3,
      transactionDate: new Date("2026-12-19T01:40:00.000Z"),
      edupayPayload: [311],
      receiptItems: [
        {
          installmentId: 311,
          studentName: "Diego Rojas",
          concept: "Matrícula 2027",
          month: "Diciembre 2026",
          amount: 240000,
        },
      ],
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian1.id,
      buyOrder: "OC-26030701",
      amount: 162000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-349821",
      edupayPayload: [101],
      transactionDate: new Date("2026-03-07T15:30:00.000Z"),
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian1.id,
      buyOrder: "OC-26050802",
      amount: 162000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-572410",
      edupayPayload: { installmentIds: ["mar-may"] },
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian1.id,
      buyOrder: "OC-26030503",
      amount: 138000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-840221",
      edupayPayload: [104],
      transactionDate: new Date("2026-03-09T15:30:00.000Z"),
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian1.id,
      buyOrder: "OC-26040604",
      amount: 138000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-748133",
      edupayPayload: { installmentIds: ["tom-abr"] },
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian1.id,
      buyOrder: "OC-26050605",
      amount: 138000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-984325",
      edupayPayload: { installmentIds: ["tom-may"] },
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian2.id,
      buyOrder: "OC-26030901",
      amount: 125000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-112233",
      edupayPayload: [201],
      transactionDate: new Date("2026-03-08T15:30:00.000Z"),
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian2.id,
      buyOrder: "OC-26041002",
      amount: 125000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-445566",
      edupayPayload: [202],
      transactionDate: new Date("2026-04-07T15:30:00.000Z"),
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian2.id,
      buyOrder: "OC-26050903",
      amount: 125000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-778899",
      edupayPayload: [203],
      transactionDate: new Date("2026-05-08T15:30:00.000Z"),
      edupaySynced: true,
    },
    {
      tenantId: tenant.id,
      guardianId: guardian2.id,
      buyOrder: "OC-26060804",
      amount: 125000,
      status: "AUTHORIZED",
      authorizationCode: "AUTH-332211",
      edupayPayload: { installmentIds: ["val-jun"] },
      edupaySynced: true,
    },
  ];

  for (const tx of transactions) {
    await prisma.transaction.upsert({
      where: { buyOrder: tx.buyOrder },
      update: { edupayPayload: tx.edupayPayload },
      create: tx,
    });
  }

  console.log(`✅ ${transactions.length} transacciones de ejemplo creadas`);
  console.log("\n─────────────────────────────────────────────");
  console.log("  CREDENCIALES DE PRUEBA");
  console.log("─────────────────────────────────────────────");
  console.log("  Super Admin: admin@baselogic.cl / Contraseña: base2026");
  console.log("  Usuario 1: RUT 12.345.678-9 / Contraseña: demo123");
  console.log("    └─ Alumnos: Martina Fuentes (3°Medio) y Tomás Fuentes (5°Básico)");
  console.log("  Usuario 2: RUT 11.111.111-1 / Contraseña: test456");
  console.log("    └─ Alumno:  Valentina Sánchez (1°Básico) — al día en pagos");
  console.log("  Usuario 3: RUT 22.222.222-2 / Contraseña: demo123");
  console.log("    └─ Alumnos: Sofía Rojas (4°Básico A) y Diego Rojas (2°Básico A) — con descuentos 2027");
  console.log("─────────────────────────────────────────────\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
