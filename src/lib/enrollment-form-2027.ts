type Field = {
  name: string;
  label: string;
  type?: "date" | "email" | "tel" | "number" | "yes-no";
  required?: boolean;
};

type Group = { title: string; fields: Field[] };

const person = (prefix: string, tutor: boolean, required = false): Field[] => [
  { name: prefix + "Name", label: "Nombre completo", required },
  { name: prefix + "Rut", label: "RUN", required },
  { name: prefix + "Relation", label: "Parentesco", required },
  { name: prefix + "Address", label: "Dirección", required },
  { name: prefix + "Phone", label: "Teléfono", type: "tel", required },
  { name: prefix + "Email", label: "Correo electrónico", type: "email", required },
  ...(tutor ? [
    { name: prefix + "Occupation", label: "Actividad" },
    { name: prefix + "Workplace", label: "Lugar de trabajo" },
  ] : []),
];

const emergency = (prefix: string, required: boolean): Field[] => [
  { name: prefix + "Name", label: "Nombre", required },
  { name: prefix + "Relation", label: "Parentesco", required },
  { name: prefix + "Phone", label: "Teléfono principal", type: "tel", required },
  { name: prefix + "Alternate", label: "Teléfono alternativo", type: "tel" },
];

export const administrativeGroups: Group[] = [
  { title: "Antecedentes del estudiante", fields: [
    { name: "birth", label: "Fecha de nacimiento", type: "date", required: true },
    { name: "address", label: "Dirección", required: true },
    { name: "insurance", label: "Previsión de salud", required: true },
    { name: "household", label: "Vive con", required: true },
    { name: "previousSchool", label: "Colegio de procedencia", required: true },
    { name: "sameSchool", label: "¿Proviene del mismo colegio?", type: "yes-no", required: true },
    { name: "siblings", label: "Hermanos en otros cursos", type: "number", required: true },
    { name: "siblingCourses", label: "Cursos de los hermanos" },
  ] },
  { title: "Tutor responsable 1", fields: person("tutor1", true, true) },
  { title: "Tutor responsable 2", fields: person("tutor2", true) },
  { title: "Apoderado titular", fields: person("primary", false, true) },
  { title: "Apoderado suplente", fields: person("backup", false) },
  { title: "Contacto de emergencia 1", fields: emergency("contact1", true) },
  { title: "Contacto de emergencia 2", fields: emergency("contact2", false) },
];

export const healthQuestions = [
  ["chronic", "¿Tiene una enfermedad crónica?"],
  ["allergy", "¿Presenta alguna alergia?"],
  ["medication", "¿Toma medicamentos de forma periódica?"],
  ["exercise", "¿Tiene impedimentos para realizar Educación Física?"],
  ["previousTreatment", "¿Ha tenido algún tratamiento médico relevante?"],
  ["specialNeeds", "¿Presenta alguna necesidad educativa especial?"],
  ["stress", "¿Hay situaciones que le generan estrés o ansiedad?"],
  ["pain", "¿Presenta dolor de cabeza, estomacal u otro dolor de forma habitual?"],
] as const;

export const healthDetails: Field[] = [
  { name: "contraindication", label: "Medicamento contraindicado" },
  { name: "treatment", label: "Tratamiento" },
  { name: "bloodType", label: "Grupo sanguíneo, si lo conoces" },
];

export type FormValues = Record<string, string>;

const submissionFields = administrativeGroups.flatMap(({ fields }) => fields)
  .filter(({ name }) => name !== "insurance");

export function administrativeSubmission(values: FormValues): FormValues {
  return Object.fromEntries(submissionFields.flatMap(({ name }) =>
    typeof values[name] === "string" ? [[name, values[name]]] : []));
}

export function validateAdministrativeDraft(input: unknown): input is FormValues {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  return Object.entries(input).every(([name, value]) =>
    submissionFields.some((field) => field.name === name) && typeof value === "string" && value.length <= 160,
  );
}

export function validateAdministrativeForm(
  input: unknown,
  destination: "browser" | "submission" = "browser",
): input is FormValues {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const fields = administrativeGroups.flatMap(({ fields }) => fields)
    .filter(({ name }) => destination === "browser" || name !== "insurance");
  const values = input as FormValues;
  if (Object.keys(values).some((name) => !fields.some((field) => field.name === name))) return false;
  for (const { name, required, type } of fields) {
    const value = values[name];
    if (value === undefined && !required) continue;
    if (typeof value !== "string" || value.length > 160 || (required && !value.trim())) return false;
    if (value && type === "yes-no" && value !== "Sí" && value !== "No") return false;
    if (value && type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)))) return false;
    if (value && type === "number" && !/^\d{1,2}$/.test(value)) return false;
  }
  return Number(values.siblings) === 0 || Boolean(values.siblingCourses?.trim());
}
