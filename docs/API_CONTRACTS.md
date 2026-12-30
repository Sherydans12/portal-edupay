# Contratos del Portal con BL-002

El BFF del portal consume `EDUPAY_API_URL` desde el servidor. Envía `Authorization: Bearer <EDUPAY_API_TOKEN>` y `x-tenant-id` del colegio. El navegador opera contra el portal con su sesión de apoderado.

## Activación de cuentas de apoderados

El registro compara el RUT y el correo ingresados con `GET /api/v1/portal/guardian/{rut}` del tenant configurado. Envía un código al correo institucionalmente registrado. La cuenta se crea después de confirmar el código en el mismo navegador y comprobar nuevamente la coincidencia con BL-002. El código vence en diez minutos. Si el correo está desactualizado, el colegio debe corregir el registro en BL-002 antes de que el apoderado pueda activar su cuenta.

## Estado de cuenta

`GET /api/v1/portal/guardian/{rut}` valida el apoderado del tenant. `GET /api/v1/portal/guardian/{rut}/statement` devuelve el apoderado y sus alumnos con los cargos vigentes. La respuesta de BL usa el sobre `{ data: ... }`.

| Campo de cada cuota | Uso |
|---|---|
| `id` | ID numérico del cargo en BL-002. |
| `academicYear.id`, `academicYear.label` | Año de la matrícula asociada al cargo. El selector del portal usa este ID. |
| `isEnrollmentFee` | Identifica un cargo emitido como matrícula. |
| `enrollmentCourse` | Nombre del curso correspondiente a esa matrícula. |
| `dueDate`, `month` | Vencimiento calendario ISO y mes de presentación. Una matrícula 2027 puede vencer en 2026. |
| `concept.name` | Nombre que configuró el colegio, por ejemplo «Matrícula». |
| `amount`, `paidAmount`, `outstandingAmount` | Importes en CLP y saldo calculado por BL. |
| `status` | `PAGADO`, `VENCIDO` o `PENDIENTE`. La vista actual muestra `PENDIENTE` como cuota por vencer. |
| `pricing` | Descuento de la cuota: `listAmount` (monto normal), `discountAmount`, `percent`, `name` (motivo) e `isPromotion`. La clave no viene si no hay descuento o si BL BACK es anterior a su ADR-0035; en ese caso la cuota se muestra sin descuento. |
| `payments` | Pagos aplicados a la cuota: `id`, `amount`, `method` (`CASH`, `DEBIT`, `CREDIT`, `CHECK`, `TRANSFER` o `WEBPAY`) y `paymentDate`. Una cuota puede tener varios. |

### Descuentos

BL-002 calcula los descuentos y el portal los muestra. `amount` es lo que se debe. `listAmount` es informativo y no entra en ningún total por pagar ni en el cobro de Webpay, que usa `outstandingAmount`.

- Con descuento se muestran el monto normal tachado, el monto a pagar y el motivo con su porcentaje.
- Si la cuota tiene un abono recibido en el colegio, con o sin descuento, se muestra cuánto se ha abonado y del total de la cuota. El portal cobra siempre el saldo completo: no ofrece pagar una parte.
- Una cuota `PAGADO` en $0 con `pricing` está cubierta por la promoción o por una beca. Cuenta como al día para el certificado y la matrícula. No es un pago: no tiene casilla ni comprobante y no suma en el historial.
- El resumen de cada alumno y año cumple: valor normal − descuentos − pagado = total a pagar.

### Historial y respaldos

El historial se arma con `payments`, no con el estado de la cuota.

| Pago | Qué se muestra | Documento |
|---|---|---|
| `WEBPAY` con transacción en el portal | «Pagado en el Portal», con orden, código de autorización, últimos 4 dígitos, cuotas de la tarjeta y fecha de `Transaction` | Comprobante de pago |
| `WEBPAY` sin transacción en el portal | «Webpay» y la fecha | Constancia de pago |
| Otro medio | «Pagado en el colegio», el medio y la fecha | Constancia de pago |

La constancia aclara que no reemplaza la boleta. El servidor busca la transacción con el `tenantId` y el `guardianId` de la sesión, `status: "AUTHORIZED"` y el ID de la cuota en `edupayPayload`; el navegador no envía esos identificadores. Si más de una transacción calza y la fecha no distingue una sola, no se muestra ninguna.

Un `paymentDate` a las 00:00 UTC es un día registrado por el colegio y se lee en UTC. Con hora, se lee en `America/Santiago`.

El selector muestra los años presentes en los cargos del apoderado. Las cuotas sin datos de año, procedentes de una versión anterior de BL BACK, permanecen visibles en **Todos los años**. El año de los cargos se toma de la matrícula; el vencimiento permanece como dato independiente.

BL-002 administra el concepto, monto, vencimiento y emisión de cargos. Al seleccionar **Emitir matrícula por año** en BL quedan disponibles los cargos de alumnos con apoderado y matrícula vigente para ese año. El portal muestra lo emitido, incluso si el año sigue en borrador académico. Para la operación del colegio, consulta [Matrícula 2027 y portal en BL-002](https://github.com/Sherydans12/BL-002-EduPay/blob/main/docs/operations/MATRICULA-2027-PORTAL.md).

## Inicio y confirmación del pago

1. `POST /api/webpay/init` recibe los identificadores seleccionados y el total visto en pantalla. Vuelve a consultar el estado de cuenta del apoderado autenticado. Si los cargos o el saldo cambiaron, responde `409` antes de iniciar Webpay. Para matrícula 2027 también evalúa `student.enrollment2027` y los documentos de ingreso de 1.º básico. El comprobante se arma con los conceptos e importes que devuelve BL.
2. Tras confirmar un pago en Webpay, el portal envía `POST /api/v1/portal/payments/sync` a BL. Envía `buyOrder`, `amount`, `paymentMethod: "WEBPAY"`, los `chargeIds`, la fecha efectiva de la transacción (`paymentDate`, ISO 8601) y los datos opcionales de confirmación. Publica primero el backend de BL-002 que acepta ese campo. BL valida el monto contra el saldo y aplica la orden de forma idempotente por tenant y orden.

3. La respuesta incluye `synced`, `alreadyProcessed`, `buyOrder`, `paymentGroupId`, `amount` y `chargeIds`. El portal conserva los intentos fallidos para reintento.

`student.enrollment2027` aparece cuando existe una matrícula activa para ese alumno y año. Incluye `id`, `course`, `returning`, `priorBalance` en pesos y `nationalIdType`. `priorBalance` suma el saldo positivo de los cargos vigentes asociados a matrícula 2026. Si se inactiva una matrícula de ingreso, `student.historicalEnrollment2027` mantiene la referencia de sus documentos mientras el alumno siga vinculado al apoderado. El Portal usa `enrollment2027` para decidir si se puede pagar. [Flujo de inscripción](INSCRIPCION-2027.md)
