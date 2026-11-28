# Inscripción y renovación 2027

El apoderado se registra en el Portal con su RUT ya vinculado al alumno en BL-002. **Ingreso a 1.º básico 2027** aparece para matrículas activas en ese nivel sin historial de matrícula 2026. El estado de cuenta sigue mostrando el cargo pendiente de pago. Para renovaciones, BL-002 informa por alumno el saldo de los cargos vigentes asociados a 2026, incluso los que todavía no vencen. Webpay revalida ese dato al crear la orden de matrícula 2027.

## Documentos

| Descarga | Contenido |
|---|---|
| Ficha de matrícula 2027 | Datos del alumno, tutores, apoderados, emergencia y salud. El navegador genera el PDF. El apoderado titular firma la sección de salud en papel. |
| Contrato 2027 | Las seis páginas del original autorizado por el colegio, incluida la modalidad de pago y las firmas. |
| Autorizaciones y acta 2027 | Páginas 4 a 8 de la ficha original. Retiro, Educación Física, salidas pedagógicas, encuesta de Religión, almuerzo y acta de recepción. Se completan y firman en papel. |

El Portal conserva por matrícula, cuenta y versión las marcas de preparación y descarga. La información clínica y la previsión de salud se usan en el navegador para generar el PDF. Los campos administrativos se validan al confirmar y el Portal no guarda sus valores. Los documentos preparados se conservan en el dispositivo del apoderado. Las marcas de descarga permiten pagar. La entrega de firmas se verifica en el colegio.

## Activación

1. Publica el contrato actualizado del estado de cuenta de BL-002. Comprueba que la matrícula 2027 esté activa en la proyección, vinculada al alumno y al apoderado y que su cargo pertenezca al año correcto.
2. Aplica en la base del Portal la migración `20261128170000_enrollment_documents_2027` y monta una carpeta privada de solo lectura. Configura `ENROLLMENT_2027_DOCUMENT_DIR` con la ruta absoluta dentro del contenedor. Coloca ahí `Contrato 2027.pdf` y `Autorizaciones y acta 2027.pdf`.
3. Verifica con cuentas de prueba vinculadas los bloqueos, descargas y actualización del saldo 2026. El estado de pago confirmado sigue registrado en BL-002.

Si se reemplaza el contenido aprobado del contrato o de las autorizaciones, actualiza también `documentsVersion` en el Portal para registrar el nuevo proceso de descarga.
