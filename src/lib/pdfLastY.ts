import type jsPDF from 'jspdf';

/** Position (en mm) du bas du dernier tableau dessiné par jspdf-autotable. */
export function lastTableY(pdf: jsPDF): number {
  return (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 0;
}
