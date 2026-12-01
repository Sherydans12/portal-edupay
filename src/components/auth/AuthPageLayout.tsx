import { ArrowLeft, ShieldCheck } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import styles from "@/components/auth/login.module.css";
import campus from "../../../public/login/colegio-fachada.png";
import crest from "../../../public/login/colegio-emblema.png";
import webpay from "../../../public/login/webpay-plus.png";
import baselogic from "../../../public/login/baselogic-insignia.png";

const schoolWebsite = "https://www.colegioconquistadores.com/";

export function AuthPageLayout({ children }: { children: ReactNode }) {
  return (
    <main className={styles.screen}>
      <div className={styles.hero}>
        <div className={styles.heroPhoto} aria-hidden="true">
          <Image
            src={campus}
            alt=""
            fill
            sizes="(min-width: 801px) max(50vw, 240vh), 100vw"
            loading="eager"
            fetchPriority="high"
          />
        </div>
        <div className={styles.story}>
          <div className={styles.brand}>
            <Image src={crest} alt="" sizes="48px" className={styles.crest} />
            <div>
              <span>Colegio</span>
              <strong>Conquistadores</strong>
            </div>
          </div>

          <p className={styles.portalLabel}>Portal de Pagos</p>
          <p className={styles.headline}>
            Una experiencia clara para revisar y pagar mensualidades.
          </p>
          <div className={styles.intro}>
            <p>
              Consulta tu estado de cuenta institucional y paga de forma segura
              con Transbank Webpay Plus.
            </p>
            <span className={styles.webpay}>
              <Image src={webpay} alt="" sizes="84px" />
            </span>
          </div>

          <p className={styles.accessNote}>
            <span><ShieldCheck size={16} aria-hidden="true" /></span>
            Acceso institucional para apoderados y personal autorizado.
          </p>
        </div>
      </div>

      <div className={styles.accessPanel}>
        <div className={styles.accessContent}>
          <div className={styles.backRow}>
            <a className={styles.backLink} href={schoolWebsite}>
              <ArrowLeft size={16} aria-hidden="true" />
              Volver al sitio principal
            </a>
          </div>
          {children}
          <div className={styles.watermarkRow}>
            <a
              href="https://baselogic.cl/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.creditLink}
              aria-label="Desarrollado por BaseLogic (se abre en una pestaña nueva)"
            >
              <Image
                src={baselogic}
                alt=""
                sizes="(max-width: 400px) 65vw, 288px"
                className={styles.watermark}
              />
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
