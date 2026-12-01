"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
  UserPlus,
} from "lucide-react";
import { AuthPageLayout } from "@/components/auth/AuthPageLayout";
import styles from "@/components/auth/login.module.css";

export default function RegisterPage() {
  const router = useRouter();
  const [rut, setRut] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitRegistration(codeSent);
  }

  async function submitRegistration(confirm: boolean) {
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(confirm ? { rut, email, code, password } : { rut, email }),
      });

      const data = await response.json();
      if (!response.ok) {
        toast.error(data.error ?? "No fue posible completar el registro");
        return;
      }
      if (response.status === 202 && data.verificationRequired) {
        setCode("");
        setCodeSent(true);
        if (codeSent) toast.success("Enviamos un nuevo código");
        return;
      }
      if (response.status === 201) {
        toast.success("Cuenta creada. Ya puedes iniciar sesión.");
        router.push("/login");
        return;
      }
      toast.error("No fue posible completar el registro");
    } catch {
      toast.error("No pudimos conectar con el portal. Intenta nuevamente.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPageLayout>
      <form className={styles.form} onSubmit={handleSubmit} aria-labelledby="register-title" aria-busy={isSubmitting}>
        <header className={styles.formHeader}>
          <p className={styles.secureLabel}>Primer acceso</p>
          <h1 id="register-title">{codeSent ? "Confirma tu correo" : "Activa tu cuenta"}</h1>
          <p className={styles.formIntro} role="status">
            {codeSent
              ? "Enviamos un código a tu correo. Revisa también la carpeta de spam. El código vence en 10 minutos."
              : "Ingresa el RUT y el correo que registraste en el colegio."}
          </p>
        </header>

        {!codeSent && (
          <div className={styles.registrationNotice} id="register-eligibility">
            <ShieldCheck size={20} aria-hidden="true" />
            <div>
              <p><strong>Registro para apoderados titulares</strong></p>
              <p>Por seguridad, el registro requiere el RUT del apoderado titular asociado a un estudiante.</p>
              <p>
                Si tienes problemas para registrarte o necesitas actualizar tus datos,{" "}
                <a href="https://www.colegioconquistadores.com/matriculas-2027/#contacto-matriculas">comunícate con el colegio</a>
                {" "}para que revise tu caso.
              </p>
            </div>
          </div>
        )}

        <div className={styles.fields}>
          <div className={styles.field}>
            <label htmlFor="register-rut">RUT del apoderado titular</label>
            <div className={styles.inputFrame}>
              <UserRound size={18} aria-hidden="true" />
              <input id="register-rut" name="rut" value={rut}
                onChange={(event) => setRut(event.target.value)}
                placeholder="12.345.678-9" autoComplete="username" readOnly={codeSent}
                aria-describedby={codeSent ? undefined : "register-eligibility"} required />
            </div>
          </div>

          <div className={styles.field}>
            <label htmlFor="register-email">Correo electrónico</label>
            <div className={styles.inputFrame}>
              <Mail size={18} aria-hidden="true" />
              <input id="register-email" name="email" value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="correo@ejemplo.cl" autoComplete="email" readOnly={codeSent}
                required type="email" />
            </div>
          </div>

          {codeSent && (
            <>
              <div className={styles.field}>
                <label htmlFor="register-code">Código de activación</label>
                <div className={styles.inputFrame}>
                  <KeyRound size={18} aria-hidden="true" />
                  <input id="register-code" name="code" value={code}
                    onChange={(event) => setCode(event.target.value)}
                    autoComplete="one-time-code" autoCapitalize="characters"
                    spellCheck={false} maxLength={32} required />
                </div>
              </div>

              <div className={styles.field}>
                <label htmlFor="register-password">Contraseña</label>
                <div className={styles.inputFrame}>
                  <LockKeyhole size={18} aria-hidden="true" />
                  <input id="register-password" name="password" value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Mínimo 8 caracteres" autoComplete="new-password"
                    aria-describedby="register-password-help" minLength={8} required type="password" />
                </div>
                <p id="register-password-help">Usa al menos 8 caracteres, incluyendo una letra y un número.</p>
              </div>
            </>
          )}
        </div>

        <button type="submit" disabled={isSubmitting} className={styles.submit}>
          {isSubmitting
            ? <Loader2 size={18} className={styles.spinner} aria-hidden="true" />
            : <UserPlus size={18} aria-hidden="true" />}
          {isSubmitting ? "Validando datos…" : codeSent ? "Crear cuenta" : "Enviar código"}
        </button>

        {codeSent && (
          <div className={styles.secondaryActions}>
            <button type="button" disabled={isSubmitting} onClick={() => void submitRegistration(false)}>
              Reenviar código
            </button>
            <button type="button" disabled={isSubmitting} onClick={() => {
              setCodeSent(false);
              setCode("");
              setPassword("");
            }}>
              Corregir mis datos
            </button>
          </div>
        )}

        <div className={styles.accountLinks}>
          <Link href="/login">Ya tengo cuenta</Link>
        </div>
      </form>
    </AuthPageLayout>
  );
}
