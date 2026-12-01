# Inscripción y renovación 2027

El apoderado se registra en el Portal con su RUT ya vinculado al alumno en BL-002. **Ingreso al colegio en 2027** aparece para matrículas activas de cualquier curso si BL-002 informa que el alumno es nuevo. BL-002 determina la renovación a partir del historial de matrícula o el saldo de 2026. El estado de cuenta sigue mostrando el cargo pendiente de pago. Para renovaciones, BL-002 informa por alumno el saldo de los cargos vigentes asociados a 2026, incluso los que todavía no vencen. Webpay revalida ese dato al crear la orden de matrícula 2027.

## Paso a paso para los apoderados

1. En el estado de cuenta, abre **Continuar inscripción** en la tarjeta del estudiante, incluso si el colegio todavía no ha publicado el cargo.
2. Completa los datos del estudiante y sus contactos. Usa **Guardar borrador** si necesitas salir antes. El Portal también guarda los datos administrativos al continuar a Salud. Marca las respuestas de salud y toca **Preparar y descargar ficha** para obtener el PDF con espacio de firma.
3. En **Documentos**, descarga el contrato y las autorizaciones. Usa la lista para verificar que empezaste las tres descargas y guarda los archivos en el dispositivo.
4. Cuando hayas descargado los tres PDF, el Portal te recuerda que debes entregarlos impresos en el colegio. Firma la sección de salud de la ficha, el contrato y las secciones correspondientes de las autorizaciones y el acta.
5. Si tienes un saldo pendiente, toca **Continuar al pago** y selecciona la matrícula 2027 para pagar con Webpay cuando el cargo esté disponible. Puedes pagar antes de llevar los documentos al colegio. Si ya pagaste en el colegio, la entrega de los tres documentos sigue pendiente hasta que los lleves.
6. Más adelante, abre **Certificados y documentos** para volver a los archivos de matrícula de cada hijo, incluso después del pago o al consultar otro año. Cada hijo tiene su propio borrador y registro de descargas.

## Documentos

| Descarga | Contenido |
|---|---|
| Ficha de matrícula 2027 | Datos del alumno, tutores, apoderados, emergencia y salud. El navegador genera el PDF. El apoderado titular firma la sección de salud en papel. |
| Contrato 2027 | Las seis páginas del original autorizado por el colegio, incluida la modalidad de pago y las firmas. |
| Autorizaciones y acta 2027 | Páginas 4 a 8 de la ficha original. Retiro, Educación Física, salidas pedagógicas, encuesta de Religión, almuerzo y acta de recepción. Se completan y firman en papel. |

El Portal conserva el borrador administrativo, la ficha administrativa completa y las marcas de descarga por colegio, cuenta, matrícula y versión. Al volver, el apoderado puede continuar el borrador o descargar una copia con los datos guardados. La información clínica y la previsión de salud se usan en el navegador para generar el PDF. La copia descargada en otra sesión deja esos campos disponibles para completar en papel o en el navegador. La entrega de firmas se verifica en el colegio.

## Pagos presenciales

En BL-002, usa **Registrar pago** y selecciona el cargo **Matrícula** del alumno en el año 2027. El Portal consulta a BL-002 al cargar el estado de cuenta y vuelve a consultar al iniciar un pago en línea. Cuando el cargo está totalmente pagado, queda en el historial y deja de estar disponible para pagar. Si el pago es parcial, el Portal muestra el saldo restante. Los documentos de ingreso siguen disponibles.

## Confirmación en Académico

Académico consulta a BL-002 cada 30 segundos para los colegios y años configurados en `ACADEMIC_ENROLLMENT_PAYMENT_SCOPES`. Un pago total aplicado al cargo identificado de una matrícula vinculada por su ID canónico confirma la matrícula. Un abono la mantiene pendiente. Si se anula el pago luego de la confirmación, Académico marca **Pago para revisión** y el alumno mantiene el acceso mientras Administración lo revisa.

## Activación

1. Publica el contrato actualizado del estado de cuenta de BL-002. Comprueba que la matrícula 2027 esté activa en la proyección, vinculada al alumno y al apoderado y que su cargo pertenezca al año correcto.
2. Antes de desplegar, coloca `Contrato 2027.pdf` y `Autorizaciones y acta 2027.pdf` en `/var/lib/edupay/portal/matricula-2027` en el servidor del Portal. Da acceso de lectura al usuario del contenedor, UID y GID `1001`. `docker-compose.prod.yml` monta esa carpeta en solo lectura y define `ENROLLMENT_2027_DOCUMENT_DIR=/app/enrollment-documents/2027`. Al arrancar, el servicio web aplica las migraciones del Portal, incluida `20261201120000_enrollment_administrative_draft`, que agrega las columnas del borrador y la ficha. Las marcas de descarga previas se conservan. Si una ficha se completó antes de la migración, el apoderado puede volver a prepararla para guardar sus datos administrativos.
3. Verifica con cuentas de prueba vinculadas los bloqueos, el regreso al borrador, las descargas y la actualización del saldo 2026. Comprueba que una orden autorizada produzca un solo registro en BL-002 con la fecha efectiva y los cargos de la matrícula correspondiente. El comprobante muestra cuando el registro en BL-002 sigue en proceso. Tanto el retorno de Webpay como la tarea de reintento pueden completar la sincronización.

## Verificación de los PDF en Coolify

El Portal lee ambos PDF de su montaje privado. Los originales aprobados se instalan en el servidor fuera del repositorio. Confirma los archivos antes de redesplegar. Para validar este corte en la VPS, ejecuta:

```bash
cd /var/lib/edupay/portal/matricula-2027
sha256sum 'Contrato 2027.pdf' 'Autorizaciones y acta 2027.pdf'
```

| PDF aprobado | SHA-256 de la copia revisada |
|---|---|
| Contrato 2027.pdf | `13a51b1cce8eb4cdddef9f0526c1f7ee1a3bc756240f3213e6908391a05c9743` |
| Autorizaciones y acta 2027.pdf | `b85a6e56778c3acd87835216491508c496a2fb69a0ca11f431664dce88cff2d4` |

Si los archivos faltan o corresponden a las copias de prueba, instala los PDF revisados con esos nombres. Desde el contenedor web, comprueba que el montaje sea de solo lectura y que su usuario pueda leer ambos archivos. Después del despliegue, abre **Certificados y documentos** desde una sesión de apoderado y prueba las dos descargas.

Si se reemplaza el contenido aprobado del contrato o de las autorizaciones, actualiza también `documentsVersion` en el Portal para registrar el nuevo proceso de descarga.
