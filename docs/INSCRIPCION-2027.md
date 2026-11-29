# Inscripción y renovación 2027

El apoderado se registra en el Portal con su RUT ya vinculado al alumno en BL-002. **Ingreso a 1.º básico 2027** aparece para matrículas activas en ese nivel sin historial de matrícula 2026. El estado de cuenta sigue mostrando el cargo pendiente de pago. Para renovaciones, BL-002 informa por alumno el saldo de los cargos vigentes asociados a 2026, incluso los que todavía no vencen. Webpay revalida ese dato al crear la orden de matrícula 2027.

## Paso a paso para los apoderados

1. En el estado de cuenta, abre **Continuar inscripción** en la tarjeta del estudiante, incluso si el colegio todavía no ha publicado el cargo.
2. Completa los datos del estudiante y sus contactos. Marca las respuestas de salud y toca **Preparar y descargar ficha**. La ficha se descarga como PDF con un espacio de firma. Los datos siguen disponibles mientras la pestaña esté abierta.
3. En **Documentos**, descarga el contrato y las autorizaciones. Usa la lista para verificar que empezaste las tres descargas y guarda los archivos en el dispositivo.
4. Toca **Continuar al pago**. Si el cargo ya está publicado, vuelve a la matrícula 2027 y selecciónala para pagar con Webpay. Completa y firma en papel los documentos que debes llevar al colegio.

## Documentos

| Descarga | Contenido |
|---|---|
| Ficha de matrícula 2027 | Datos del alumno, tutores, apoderados, emergencia y salud. El navegador genera el PDF. El apoderado titular firma la sección de salud en papel. |
| Contrato 2027 | Las seis páginas del original autorizado por el colegio, incluida la modalidad de pago y las firmas. |
| Autorizaciones y acta 2027 | Páginas 4 a 8 de la ficha original. Retiro, Educación Física, salidas pedagógicas, encuesta de Religión, almuerzo y acta de recepción. Se completan y firman en papel. |

El Portal conserva por matrícula, cuenta y versión las marcas de preparación y descarga. La información clínica y la previsión de salud se usan en el navegador para generar el PDF. Los campos administrativos se validan al confirmar y el Portal no guarda sus valores. Los documentos preparados se conservan en el dispositivo del apoderado. Las marcas de descarga permiten pagar. La entrega de firmas se verifica en el colegio.

## Activación

1. Publica el contrato actualizado del estado de cuenta de BL-002. Comprueba que la matrícula 2027 esté activa en la proyección, vinculada al alumno y al apoderado y que su cargo pertenezca al año correcto.
2. Antes de desplegar, coloca `Contrato 2027.pdf` y `Autorizaciones y acta 2027.pdf` en `/var/lib/edupay/portal/matricula-2027` en el servidor del Portal. Da acceso de lectura al usuario del contenedor, UID y GID `1001`. `docker-compose.prod.yml` monta esa carpeta en solo lectura y define `ENROLLMENT_2027_DOCUMENT_DIR=/app/enrollment-documents/2027`. Al arrancar, el servicio web aplica la migración `20261128170000_enrollment_documents_2027` antes de iniciar el Portal.
3. Verifica con cuentas de prueba vinculadas los bloqueos, descargas y actualización del saldo 2026. El estado de pago confirmado sigue registrado en BL-002.

Si se reemplaza el contenido aprobado del contrato o de las autorizaciones, actualiza también `documentsVersion` en el Portal para registrar el nuevo proceso de descarga.
