/**
 * Bon d'échange de palettes (PDF A4, deux exemplaires : transporteur et client),
 * avec cases de signature à la main. Fichier commun à OptiFret et OptiFlow.
 */
import jsPDF from 'jspdf';

export interface PalletNoteLine {
  type: string;
  given: number;
  returned: number;
}

export interface PalletNote {
  number: string;
  date: string; // AAAA-MM-JJ
  company: { name?: string; address?: string };
  client: string;
  site?: string | null;
  driver?: string | null;
  vehicle?: string | null;
  reference?: string | null;
  lines: PalletNoteLine[];
  note?: string | null;
}

const frDate = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR');
// Polices standard du PDF : on remplace les caractères hors de leur jeu.
const clean = (s: string | null | undefined) =>
  (s ?? '').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/…/g, '...');

function drawCopy(pdf: jsPDF, n: PalletNote, top: number, copy: string) {
  const L = 14;
  const R = 196;
  let y = top;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text(clean(n.company.name) || 'Transporteur', L, y);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(copy, R, y, { align: 'right' });
  if (n.company.address) pdf.text(clean(n.company.address), L, y + 4.5);

  y += 13;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.text("BON D'ÉCHANGE DE PALETTES", L, y);
  pdf.setFontSize(10);
  pdf.text(`N° ${n.number}`, R, y, { align: 'right' });

  y += 8;
  pdf.setFontSize(9);
  const field = (label: string, value: string, x: number, yy: number) => {
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${label} :`, x, yy);
    const w = pdf.getTextWidth(`${label} :`);
    pdf.setFont('helvetica', 'normal');
    pdf.text(clean(value) || '-', x + w + 1.8, yy);
  };
  field('Date', frDate(n.date), L, y);
  field('Référence', n.reference ?? '', 110, y);
  y += 5.5;
  field('Client', n.client, L, y);
  field('Lieu', n.site ?? '', 110, y);
  y += 5.5;
  field('Conducteur', n.driver ?? '', L, y);
  field('Véhicule', n.vehicle ?? '', 110, y);

  // Tableau des palettes
  y += 6;
  const cols = [L, 70, 112, 154, R];
  const head = ['Type de palette', 'Remises au client', 'Reprises au client', 'Solde du passage'];
  pdf.setFillColor(235, 238, 242);
  pdf.rect(L, y, R - L, 7, 'F');
  pdf.setFont('helvetica', 'bold');
  head.forEach((h, i) => pdf.text(h, i === 0 ? cols[i] + 2 : cols[i + 1] - 2, y + 4.8, { align: i === 0 ? 'left' : 'right' }));
  y += 7;
  pdf.setFont('helvetica', 'normal');
  let tg = 0;
  let tr = 0;
  for (const l of n.lines) {
    tg += l.given;
    tr += l.returned;
    pdf.text(clean(l.type), cols[0] + 2, y + 4.8);
    pdf.text(String(l.given), cols[2] - 2, y + 4.8, { align: 'right' });
    pdf.text(String(l.returned), cols[3] - 2, y + 4.8, { align: 'right' });
    pdf.text(String(l.given - l.returned), cols[4] - 2, y + 4.8, { align: 'right' });
    pdf.setDrawColor(220);
    pdf.line(L, y + 7, R, y + 7);
    y += 7;
  }
  pdf.setFont('helvetica', 'bold');
  pdf.text('Total', cols[0] + 2, y + 4.8);
  pdf.text(String(tg), cols[2] - 2, y + 4.8, { align: 'right' });
  pdf.text(String(tr), cols[3] - 2, y + 4.8, { align: 'right' });
  pdf.text(String(tg - tr), cols[4] - 2, y + 4.8, { align: 'right' });
  y += 9;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(90);
  pdf.text('Solde positif : palettes laissées chez le client, à reprendre. Solde négatif : palettes à rendre au client.', L, y);
  pdf.setTextColor(0);

  if (n.note) {
    y += 5;
    pdf.setFontSize(8.5);
    const lines = pdf.splitTextToSize(`Observations : ${clean(n.note)}`, R - L).slice(0, 2);
    pdf.text(lines, L, y);
    y += 4 * lines.length;
  }

  // Signatures à la main
  y += 4;
  const w = (R - L - 8) / 2;
  pdf.setDrawColor(150);
  pdf.setFontSize(8.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Signature du conducteur', L, y);
  pdf.text('Nom, cachet et signature du client', L + w + 8, y);
  pdf.setFont('helvetica', 'normal');
  pdf.rect(L, y + 2, w, 26);
  pdf.rect(L + w + 8, y + 2, w, 26);
}

/** Construit le PDF du bon (deux exemplaires sur une page A4, ligne de découpe au milieu). */
export function buildPalletNotePdf(n: PalletNote): jsPDF {
  const pdf = new jsPDF('portrait', 'mm', 'a4');
  drawCopy(pdf, n, 14, 'Exemplaire transporteur');
  pdf.setDrawColor(170);
  pdf.setLineDashPattern([2, 2], 0);
  pdf.line(8, 148.5, 202, 148.5);
  pdf.setLineDashPattern([], 0);
  pdf.setFontSize(7);
  pdf.setTextColor(140);
  pdf.text('- - découper ici - -', 105, 147, { align: 'center' });
  pdf.setTextColor(0);
  drawCopy(pdf, n, 162, 'Exemplaire client');
  return pdf;
}

/** Ouvre le bon dans un nouvel onglet pour l'imprimer (sinon le télécharge). */
export function openPalletNotePdf(n: PalletNote) {
  const pdf = buildPalletNotePdf(n);
  const url = pdf.output('bloburl');
  const win = window.open(String(url), '_blank');
  if (!win) pdf.save(`bon-palettes-${n.number}.pdf`);
}

/** Numéro suivant de l'année : BP-AAAA-0001, d'après les bons déjà enregistrés (dans les remarques). */
export function nextPalletNoteNumber(notes: (string | null)[], date: string): string {
  const year = date.slice(0, 4);
  let max = 0;
  for (const n of notes) {
    for (const m of (n ?? '').matchAll(/BP-(\d{4})-(\d{4,})/g)) if (m[1] === year) max = Math.max(max, Number(m[2]));
  }
  return `BP-${year}-${String(max + 1).padStart(4, '0')}`;
}

/** Numéro du bon, conducteur et véhicule sont rangés dans la remarque de l'échange : on les relit pour réimprimer. */
export function noteText(number: string, driver?: string | null, vehicle?: string | null, obs?: string | null): string {
  return [`Bon ${number}`, driver ? `Conducteur : ${driver}` : '', vehicle ? `Véhicule : ${vehicle}` : '', obs ?? ''].filter(Boolean).join(' · ');
}

export function parseNoteText(note: string | null): { number: string | null; driver: string | null; vehicle: string | null; obs: string | null } {
  const out = { number: null as string | null, driver: null as string | null, vehicle: null as string | null, obs: [] as string[] };
  for (const p of (note ?? '').split(' · ')) {
    if (/^Bon BP-\d{4}-\d+$/.test(p)) out.number = p.slice(4);
    else if (p.startsWith('Conducteur : ')) out.driver = p.slice(13);
    else if (p.startsWith('Véhicule : ')) out.vehicle = p.slice(11);
    else if (p) out.obs.push(p);
  }
  return { number: out.number, driver: out.driver, vehicle: out.vehicle, obs: out.obs.join(' · ') || null };
}
