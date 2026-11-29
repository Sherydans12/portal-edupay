import { jsPDF } from "jspdf";
import { administrativeGroups, healthDetails, healthQuestions, type FormValues } from "./enrollment-form-2027";
import { addDocumentFooter, addInstitutionalHeader, getInstitutionLogoDataUrl } from "./pdfGenerator";

export async function makeEnrollmentFormPdf(
  student: { name: string; identifier: string; idType: string; course: string; enrollmentId: number },
  values: FormValues,
  health: FormValues,
) {
  const logo = await getInstitutionLogoDataUrl();
  const pdf = new jsPDF({ format: "a4", compress: true, putOnlyUsedFonts: true });
  const margin = 16;
  const width = 178;
  const valueStart = 84;
  let y = 52;
  let currentSection = "";

  pdf.setProperties({ title: "Ficha de matrícula 2027", author: "Colegio Conquistadores Coquimbo" });

  function header() {
    addInstitutionalHeader(pdf, logo, "Ficha de matrícula 2027", "Colegio Conquistadores");
  }

  function drawSection(title: string) {
    pdf.setFillColor(241, 245, 249);
    pdf.roundedRect(margin, y, width, 9, 1.5, 1.5, "F");
    pdf.setTextColor(26, 39, 121);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(title, margin + 3, y + 6);
    y += 10;
  }

  function ensureSpace(height: number, continued = false) {
    if (y + height <= 272) return;
    pdf.addPage();
    y = 52;
    header();
    if (continued && currentSection) drawSection(currentSection + " (continuación)");
  }

  function section(title: string) {
    y += 3;
    ensureSpace(25);
    currentSection = title;
    drawSection(title);
  }

  function row(label: string, value: string | undefined) {
    pdf.setFontSize(10);
    pdf.setFont("helvetica", "bold");
    const labels = pdf.splitTextToSize(label, valueStart - margin - 7) as string[];
    pdf.setFont("helvetica", "normal");
    const content = pdf.splitTextToSize(value?.trim() || "—", margin + width - valueStart - 3) as string[];
    const height = Math.max(labels.length, content.length) * 4.1 + 3.1;
    ensureSpace(height, true);
    pdf.setFontSize(10);
    pdf.setTextColor(51, 65, 85);
    pdf.setFont("helvetica", "bold");
    labels.forEach((line, index) => pdf.text(line, margin + 3, y + 4.6 + 4.1 * index));
    pdf.setTextColor(15, 23, 42);
    pdf.setFont("helvetica", "normal");
    content.forEach((line, index) => pdf.text(line, valueStart, y + 4.6 + 4.1 * index));
    y += height;
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, y, margin + width, y);
  }

  header();
  section("Estudiante");
  row("Nombre completo", student.name);
  row(student.idType, student.identifier);
  row("Curso", student.course);

  for (const group of administrativeGroups) {
    section(group.title);
    for (const field of group.fields) {
      const value = values[field.name];
      row(field.label, field.type === "date" && value ? value.split("-").reverse().join("/") : value);
    }
  }

  section("Antecedentes de salud del estudiante");
  for (const [name, label] of healthQuestions) {
    const answer = health[name];
    row(label, answer === "Sí" && health[name + "Detail"]
      ? `Sí. ${health[name + "Detail"]}` : answer);
  }
  for (const field of healthDetails) row(field.label, health[field.name]);

  ensureSpace(31, true);
  pdf.setDrawColor(51, 65, 85);
  pdf.line(margin, y + 21, margin + 113, y + 21);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text("Nombre, RUN y firma del apoderado titular", margin, y + 27);

  addDocumentFooter(pdf, `MAT-2027-${student.enrollmentId}`);
  return pdf.output("blob");
}
