import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';

/**
 * Lignes de tableau « virtuelles » (fichier identique dans OptiFret, OptiFlow et OptiXpress).
 *
 * Seules les lignes visibles à l'écran (plus une marge) sont dessinées ; au-dessus et en dessous,
 * une ligne vide garde la hauteur totale, si bien que la barre de défilement de la page reste juste.
 * Le défilement est celui de la page (premier parent qui défile, en général <main>) : pas de
 * boîte qui défile dans une boîte.
 *
 * Sur téléphone (< 640 px), les lignes deviennent des cartes de hauteurs variables : on affiche
 * alors les lignes par paquets, avec un bouton « Afficher plus ».
 *
 * À placer directement dans un <tbody>.
 */
const MOBILE_QUERY = '(max-width: 639px)';
const PAGE = 40;

function scrollParent(el: HTMLElement | null): HTMLElement | Window {
  let node = el?.parentElement ?? null;
  while (node) {
    const oy = getComputedStyle(node).overflowY;
    if (oy === 'auto' || oy === 'scroll') return node;
    node = node.parentElement;
  }
  return window;
}

export function VirtualRows({
  count,
  colSpan,
  renderRow,
  estimate = 64,
  overscan = 12,
  threshold = 60,
}: {
  /** Nombre de lignes. */
  count: number;
  /** Nombre de colonnes du tableau (pour les lignes de remplissage). */
  colSpan: number;
  /** Dessine la ligne n° i (doit renvoyer un <tr> avec une clé). */
  renderRow: (index: number) => ReactNode;
  /** Hauteur estimée d'une ligne en px (corrigée ensuite par la mesure). */
  estimate?: number;
  overscan?: number;
  /** En dessous de ce nombre de lignes, tout est dessiné normalement. */
  threshold?: number;
}) {
  const anchor = useRef<HTMLTableRowElement>(null);
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches);
  const [shown, setShown] = useState(PAGE);
  const [range, setRange] = useState<[number, number]>([0, Math.min(count, 30)]);
  const rowH = useRef(estimate);
  // Hauteur mesurée une seule fois (une mesure à chaque dessin faisait osciller la plage
  // de lignes et React finissait par s'arrêter : « Maximum update depth exceeded »).
  const measured = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const virtual = !mobile && count > threshold;

  const update = useCallback(() => {
    const top = anchor.current;
    if (!top) return;
    const tbody = top.parentElement;
    // Mesure : hauteur moyenne des lignes dessinées (hors lignes de remplissage).
    if (tbody && !measured.current) {
      const rows = Array.from(tbody.children).filter((r) => !(r as HTMLElement).dataset.spacer) as HTMLElement[];
      if (rows.length > 3) {
        const avg = rows.reduce((s, r) => s + r.offsetHeight, 0) / rows.length;
        if (avg > 10) {
          rowH.current = avg;
          measured.current = true;
        }
      }
    }
    const parent = scrollParent(top);
    const viewTop = parent instanceof Window ? 0 : parent.getBoundingClientRect().top;
    const viewH = parent instanceof Window ? window.innerHeight : parent.clientHeight;
    // Position du début des lignes par rapport au haut de la zone visible.
    const startY = top.getBoundingClientRect().top - viewTop;
    const h = rowH.current;
    const first = Math.max(0, Math.floor(-startY / h) - overscan);
    const last = Math.min(count, Math.ceil((viewH - startY) / h) + overscan);
    setRange((r) => (r[0] === first && r[1] === Math.max(first, last) ? r : [first, Math.max(first, last)]));
  }, [count, overscan]);

  useLayoutEffect(() => {
    if (!virtual) return;
    update();
    const parent = scrollParent(anchor.current);
    // Calcul direct (quelques opérations) : pas d'attente d'image, la liste suit le défilement.
    const onScroll = () => update();
    parent.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      parent.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [virtual, update]);

  // Une seule mesure, juste après le premier dessin des vraies lignes.
  const hasRows = range[1] > range[0];
  useLayoutEffect(() => {
    if (virtual && hasRows && !measured.current) update();
  }, [virtual, hasRows, update]);

  if (!virtual) {
    const n = mobile ? Math.min(count, shown) : count;
    return (
      <>
        {Array.from({ length: n }, (_, i) => (
          <Fragment key={i}>{renderRow(i)}</Fragment>
        ))}
        {n < count && (
          <tr data-spacer="1">
            <td colSpan={colSpan} className="p-3 text-center">
              <button
                type="button"
                className="text-sm font-medium text-primary underline underline-offset-2"
                onClick={() => setShown((s) => s + PAGE)}
              >
                {t("Afficher plus ({0} restants)", count - n)}
              </button>
            </td>
          </tr>
        )}
      </>
    );
  }

  // La liste peut raccourcir (recherche, filtre) avant le prochain calcul : jamais de ligne
  // au-delà de la fin.
  const first = Math.min(range[0], count);
  const last = Math.min(range[1], count);
  const h = rowH.current;
  return (
    <>
      <tr ref={anchor} data-spacer="1" aria-hidden="true" style={{ height: first * h }}>
        <td colSpan={colSpan} style={{ padding: 0, border: 0 }} />
      </tr>
      {Array.from({ length: Math.max(0, last - first) }, (_, k) => (
        <Fragment key={first + k}>{renderRow(first + k)}</Fragment>
      ))}
      <tr data-spacer="1" aria-hidden="true" style={{ height: Math.max(0, count - last) * h }}>
        <td colSpan={colSpan} style={{ padding: 0, border: 0 }} />
      </tr>
    </>
  );
}
