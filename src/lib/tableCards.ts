/**
 * Tableaux en cartes sur téléphone (même fichier dans OptiFret, OptiFlow et OptiXpress).
 *
 * Sous 640 px, chaque ligne d'un tableau de liste devient une carte : chaque cellule
 * affiche le nom de sa colonne (repris de l'en-tête) à gauche et sa valeur à droite.
 * Le style est dans index.css (classe `table-cards`). Restent en défilement horizontal :
 * les grilles de type calendrier (largeur minimale imposée, ex. Planning) et les
 * tableaux marqués `no-cards`.
 */
const FLAG = 'table-cards';

function headersOf(table: HTMLTableElement): string[] | null {
  const row = table.tHead?.rows[table.tHead.rows.length - 1];
  if (!row) return null;
  const labels: string[] = [];
  for (const cell of Array.from(row.cells)) {
    const text = (cell.textContent ?? '').trim();
    for (let i = 0; i < (cell.colSpan || 1); i++) labels.push(text);
  }
  return labels;
}

function label(table: HTMLTableElement) {
  if (table.classList.contains('no-cards') || /(^|\s)min-w-\[/.test(table.className)) return;
  const headers = headersOf(table);
  if (!headers || headers.length < 2) return;
  table.classList.add(FLAG);
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      let col = 0;
      for (const cell of Array.from(row.cells)) {
        // Ligne qui couvre tout le tableau (message vide, total) : pas d'étiquette.
        const wide = (cell.colSpan || 1) >= headers.length;
        const text = wide ? '' : headers[col] ?? '';
        if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text);
        col += cell.colSpan || 1;
      }
    }
  }
}

export function installTableCards() {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return;
  // Les étiquettes ne servent que sur téléphone : sur ordinateur on ne fait rien (parcourir
  // toutes les cellules à chaque changement de la page ralentissait les grandes listes).
  const mq = window.matchMedia('(max-width: 639px)');
  let queued = false;
  const run = () => {
    queued = false;
    if (!mq.matches) return;
    document.querySelectorAll('table').forEach((t) => label(t as HTMLTableElement));
  };
  const schedule = () => {
    if (queued || !mq.matches) return;
    queued = true;
    requestAnimationFrame(run);
  };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  mq.addEventListener('change', schedule);
  schedule();
}
