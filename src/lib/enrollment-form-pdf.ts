import { jsPDF } from "jspdf";
import { administrativeGroups, healthDetails, healthQuestions, type FormValues } from "./enrollment-form-2027";

export function makeEnrollmentFormPdf(
  student: { name: string; identifier: string; idType: string; course: string },
  values: FormValues,
  health: FormValues,
) {
  const pdf = new jsPDF();
  const margin = 20;
  const width = 170;
  let y = 22;
  function header() {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.text("Ficha de matrícula 2027", margin, y);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text("Colegio Conquistadores Coquimbo", margin, y + 7);
    y += 17;
  }
  function ensureSpace(height: number) {
    if (y + height <= 275) return;
    pdf.addPage();
    y = 22;
    header();
  }
  function section(title: string) {
    ensureSpace(24);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.text(title, margin, y);
    y += 7;
  }
  function row(label: string, value: string | undefined) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    const lines = pdf.splitTextToSize(label + ": " + (value?.trim() || "—"), width) as string[];
    for (const line of lines) {
      ensureSpace(5);
      pdf.text(line, margin, y);
      y += 5;
    }
  }
  header();
  row("Estudiante", student.name);
  row(student.idType, student.identifier);
  row("Curso", student.course);
  for (const group of administrativeGroups) {
    y += 5;
    section(group.title);
    for (const field of group.fields) row(field.label, values[field.name]);
  }
  y += 7;
  section("Antecedentes de salud del estudiante");
  for (const [name, label] of healthQuestions) {
    row(label, health[name]);
    if (health[name] === "Sí") row("Detalle", health[name + "Detail"]);
  }
  for (const field of healthDetails) row(field.label, health[field.name]);
  y += 8;
  ensureSpace(17);
  pdf.line(margin, y, margin + 100, y);
  pdf.setFontSize(10);
  pdf.text("Nombre, RUN y firma del apoderado titular", margin, y + 6);
  return pdf.output("blob");
}
