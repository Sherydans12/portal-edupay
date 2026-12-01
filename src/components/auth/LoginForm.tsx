"use client";

import { Loader2, LockKeyhole, ShieldCheck, UserRound } from "lucide-react";
import { type FormEvent, useState } from "react";
import Link from "next/link";
import { getSession, signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import styles from "./login.module.css";

type LoginFormProps = {
  onLogin?: () => void;
};

export function LoginForm({ onLogin }: LoginFormProps) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setIsSubmitting(true);
    const res = await signIn("credentials", {
      rut: identifier,
      password,
      redirect: false,
    });

    setIsSubmitting(false);

    if (res?.error) {
      toast.error(
        res.error === "RateLimit" || res.status === 429
          ? "Demasiados intentos. Espera unos minutos antes de volver a intentar."
          : "Credenciales incorrectas",
      );
      return;
    }

    toast.success("Bienvenido");
    if (onLogin) {
      onLogin();
      return;
    }

    const session = await getSession();
    router.push(session?.user?.role === "SUPERADMIN" ? "/admin" : "/");
    router.refresh();
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} aria-labelledby="login-title" aria-busy={isSubmitting}>
      <header className={styles.formHeader}>
        <p className={styles.secureLabel}>Acceso seguro</p>
        <h1 id="login-title">Iniciar sesión</h1>
        <p className={styles.formIntro}>Ingresa como apoderado o miembro autorizado del equipo.</p>
      </header>

      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="login-identifier">RUT o correo electrónico</label>
          <div className={styles.inputFrame}>
            <UserRound size={16} aria-hidden="true" />
            <input
              id="login-identifier"
              name="identifier"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="12.345.678-9 o nombre@empresa.cl"
              autoComplete="username"
              aria-describedby="login-identifier-help"
              required
            />
          </div>
          <p id="login-identifier-help">
            Si el correo es compartido por más de una cuenta, utiliza tu RUT.
          </p>
        </div>

        <div className={styles.field}>
          <label htmlFor="login-password">Contraseña</label>
          <div className={styles.inputFrame}>
            <LockKeyhole size={16} aria-hidden="true" />
            <input
              id="login-password"
              name="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Tu contraseña"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
        </div>
      </div>

      <button type="submit" disabled={isSubmitting} className={styles.submit}>
        {isSubmitting ? (
          <Loader2 size={17} className={styles.spinner} aria-hidden="true" />
        ) : (
          <ShieldCheck size={17} aria-hidden="true" />
        )}
        {isSubmitting ? "Validando acceso" : "Entrar al portal"}
      </button>

      <div className={styles.accountLinks}>
        <p>¿Primer acceso? <Link href="/register">Crea tu contraseña aquí</Link></p>
        <Link href="/forgot-password">¿Olvidaste tu contraseña?</Link>
      </div>
    </form>
  );
}
