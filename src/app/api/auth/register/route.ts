import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import {
  formatGuardianRut,
  getEdupayTenantId,
  getGuardianProfile,
  getGuardianStatement,
} from "@/lib/edupay";
import { sendRegistrationCode } from "@/lib/mailer";
import { validatePortalPassword } from "@/lib/password";
import prisma from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitHeaders,
  hashRateLimitIdentifier,
} from "@/lib/rate-limit";
import {
  createRegistrationCode,
  REGISTER_CODE_COOKIE,
  REGISTER_CODE_TTL_SECONDS,
  verifyRegistrationCode,
} from "@/lib/registration-code";

const EMAIL_PATTERN = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;
const RUT_PATTERN = /^\d{1,2}\.\d{3}\.\d{3}-[0-9K]$/;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const CHALLENGE_COOKIE_OPTIONS = {
  path: "/api/auth/register",
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
} as const;

export async function POST(request: NextRequest) {
  const input = await request.json().catch(() => null);
  const rut = typeof input?.rut === "string" ? formatGuardianRut(input.rut) : "";
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const code = typeof input?.code === "string" ? input.code : "";
  const isConfirmation = input?.code !== undefined;

  if (!RUT_PATTERN.test(rut) || email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json(
      { error: "Ingresa un RUT y un correo electrónico válidos." },
      { status: 400 },
    );
  }

  const password = typeof input?.password === "string" ? input.password : "";
  if (isConfirmation) {
    const passwordError = validatePortalPassword(password);
    if (passwordError || Buffer.byteLength(password) > 72) {
      return NextResponse.json(
        { error: passwordError ?? "La contraseña es demasiado larga." },
        { status: 400 },
      );
    }
  }

  try {
    const tenantId = getEdupayTenantId();
    const registration = { tenantId, rut, email };
    const operation = isConfirmation ? "confirm" : "send";
    const ipLimit = checkRateLimit({
      identifier: hashRateLimitIdentifier(getClientIp(request.headers)),
      namespace: `registration-${operation}-ip`,
      windowMs: RATE_LIMIT_WINDOW_MS,
      limit: isConfirmation ? 50 : 30,
    });
    const rutLimit = ipLimit.allowed
      ? checkRateLimit({
          identifier: hashRateLimitIdentifier(`${tenantId}:${rut}`),
          namespace: `registration-${operation}-rut`,
          windowMs: RATE_LIMIT_WINDOW_MS,
          limit: isConfirmation ? 12 : 4,
        })
      : ipLimit;
    if (!rutLimit.allowed) {
      return NextResponse.json(
        { error: "Alcanzaste el límite de intentos. Vuelve a intentarlo en unos minutos." },
        { status: 429, headers: getRateLimitHeaders(rutLimit) },
      );
    }

    const secret = process.env.NEXTAUTH_SECRET?.trim();
    if (!secret) throw new Error("Falta la configuración de registro");

    if (isConfirmation && !verifyRegistrationCode(
      registration, secret, request.cookies.get(REGISTER_CODE_COOKIE)?.value, code,
    )) {
      return NextResponse.json(
        { error: "El código es incorrecto o venció. Revisa el correo o solicita uno nuevo." },
        { status: 400 },
      );
    }

    const profile = await getGuardianProfile(rut, tenantId);
    if (!profile.exists || !profile.rut || formatGuardianRut(profile.rut) !== rut ||
        profile.email?.trim().toLowerCase() !== email) {
      return NextResponse.json(
        { error: "El RUT y el correo deben coincidir con los datos registrados en el colegio." },
        { status: 400 },
      );
    }
    const tenant = await prisma.tenant.findFirst({
      where: { id: tenantId, isActive: true },
      select: { id: true },
    });
    if (!tenant) {
      return NextResponse.json(
        { error: "No hay una institución activa para este registro." },
        { status: 400 },
      );
    }

    const existingGuardian = await prisma.guardianUser.findUnique({
      where: { tenantId_rut: { tenantId, rut } },
      select: { id: true },
    });
    if (existingGuardian) return existingAccount();

    const statement = await getGuardianStatement(rut);
    if (!statement.students.length) {
      return NextResponse.json(
        { error: "Comunícate con el colegio para revisar la asociación de tu RUT con el estudiante." },
        { status: 400 },
      );
    }

    if (!isConfirmation) {
      const verification = createRegistrationCode(registration, secret);
      await sendRegistrationCode(tenantId, email, verification.code);
      const response = NextResponse.json({ verificationRequired: true }, { status: 202 });
      response.cookies.set(REGISTER_CODE_COOKIE, verification.challenge, {
        ...CHALLENGE_COOKIE_OPTIONS,
        maxAge: REGISTER_CODE_TTL_SECONDS,
      });
      return response;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.guardianUser.create({
      data: { tenantId, rut, email, passwordHash },
    });
    const response = NextResponse.json({ ok: true }, { status: 201 });
    response.cookies.set(REGISTER_CODE_COOKIE, "", { ...CHALLENGE_COOKIE_OPTIONS, maxAge: 0 });
    return response;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return existingAccount();
    }
    return NextResponse.json(
      { error: "No pudimos completar el registro en este momento. Vuelve a intentarlo." },
      { status: 503 },
    );
  }
}

function existingAccount() {
  return NextResponse.json(
    { error: "Ya existe una cuenta para este apoderado." },
    { status: 409 },
  );
}
