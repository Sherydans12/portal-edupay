"use client";

import { type FormEvent, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { ArrowLeft, KeyRound, Loader2, Search } from "lucide-react";
import { AuthPageLayout } from "@/components/auth/AuthPageLayout";
import styles from "@/components/auth/login.module.css";

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier }),
      });
      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error ?? "No fue posible iniciar la recuperación");
        return;
      }
      toast.success("Revisa las instrucciones de recuperación");
    } catch {
      toast.error("No pudimos conectar con el portal. Intenta nuevamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPageLayout>
      <form className={styles.form} onSubmit={handleSubmit} aria-labelledby="recovery-title" aria-busy={isSubmitting}>
        <header className={styles.formHeader}>
          <p className={styles.secureLabel}>Recuperación de acceso</p>
          <h1 id="recovery-title">Olvidé mi contraseña</h1>
          <p className={styles.formIntro}>
            Ingresa tu RUT o correo electrónico para solicitar un enlace de recuperación.
          </p>
        </header>

        <div className={styles.field}>
          <label htmlFor="recovery-identifier">RUT o correo electrónico</label>
          <div className={styles.inputFrame}>
            <Search size={18} aria-hidden="true" />
            <input id="recovery-identifier" name="identifier" value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="12.345.678-9 o correo@ejemplo.cl" autoComplete="username"
              aria-describedby="recovery-help" required />
          </div>
          <p id="recovery-help">Usa preferentemente tu RUT para consultar el correo vigente registrado en el colegio.</p>
        </div>

        <button type="submit" disabled={isSubmitting} className={styles.submit}>
          {isSubmitting
            ? <Loader2 size={18} className={styles.spinner} aria-hidden="true" />
            : <KeyRound size={18} aria-hidden="true" />}
          {isSubmitting ? "Solicitando enlace…" : "Recuperar contraseña"}
        </button>

        <div className={styles.accountLinks}>
          <Link href="/login"><ArrowLeft size={16} aria-hidden="true" /> Volver al inicio de sesión</Link>
        </div>
      </form>
    </AuthPageLayout>
  );
}
