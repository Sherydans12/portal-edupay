"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ArrowLeft, KeyRound, Loader2, LockKeyhole } from "lucide-react";
import { AuthPageLayout } from "@/components/auth/AuthPageLayout";
import styles from "@/components/auth/login.module.css";

type ResetPasswordFormProps = {
  token: string;
};

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);

    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, newPassword }),
    });

    const data = await response.json();
    setIsSubmitting(false);

    if (!response.ok) {
      toast.error(data.error ?? "No fue posible actualizar la contraseña");
      return;
    }

    toast.success("Contraseña actualizada, inicia sesión");
    router.push("/login");
  }

  return (
    <AuthPageLayout>
      <form className={styles.form} onSubmit={handleSubmit} aria-labelledby="reset-title" aria-busy={isSubmitting}>
        <header className={styles.formHeader}>
          <p className={styles.secureLabel}>Recuperación de acceso</p>
          <h1 id="reset-title">Cambiar contraseña</h1>
          <p className={styles.formIntro}>Ingresa tu nueva contraseña para completar la recuperación.</p>
        </header>

        {!token && (
          <div role="alert" className={styles.registrationNotice}>
            <p>Vuelve a <Link href="/forgot-password">solicitar un enlace de recuperación</Link>.</p>
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor="new-password">Nueva contraseña</label>
          <div className={styles.inputFrame}>
            <LockKeyhole size={18} aria-hidden="true" />
            <input id="new-password" name="new-password" value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              aria-describedby="new-password-help" autoComplete="new-password"
              minLength={8} required type="password" />
          </div>
          <p id="new-password-help">Usa al menos 8 caracteres, incluyendo una letra y un número.</p>
        </div>

        <button type="submit" disabled={isSubmitting || !token} className={styles.submit}>
          {isSubmitting
            ? <Loader2 size={18} className={styles.spinner} aria-hidden="true" />
            : <KeyRound size={18} aria-hidden="true" />}
          {isSubmitting ? "Guardando…" : "Guardar contraseña"}
        </button>

        <div className={styles.accountLinks}>
          <Link href="/login"><ArrowLeft size={16} aria-hidden="true" /> Volver al inicio de sesión</Link>
        </div>
      </form>
    </AuthPageLayout>
  );
}
