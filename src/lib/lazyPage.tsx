import { lazy, type ComponentType } from "react";

/**
 * Page chargée à la demande, mais préchargeable : une fois préchargée, elle s'affiche
 * tout de suite (sans passer par l'écran de chargement). Toutes les pages sont préchargées
 * en arrière-plan quelques secondes après l'ouverture du logiciel (preloadAllPages).
 */
type Loader<P> = () => Promise<{ default: ComponentType<P> }>;

const loaders: Array<() => Promise<unknown>> = [];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<P = any>(factory: Loader<P>): ComponentType<P> {
  let Loaded: ComponentType<P> | null = null;
  let pending: Promise<{ default: ComponentType<P> }> | null = null;
  const load = () => {
    pending ??= factory().then((m) => {
      Loaded = m.default;
      return m;
    }).catch((e) => {
      pending = null; // nouvel essai au prochain affichage (réseau coupé, nouvelle version…)
      throw e;
    });
    return pending;
  };
  const Lazy = lazy(load);
  loaders.push(() => load().catch(() => undefined));
  const Page = (props: P) => {
    const C = Loaded ?? Lazy;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return <C {...(props as any)} />;
  };
  return Page as ComponentType<P>;
}

/** Précharge toutes les pages, une par une, quand le navigateur est libre. */
export function preloadAllPages(delayMs = 2500): () => void {
  let stopped = false;
  const t = window.setTimeout(async () => {
    for (const l of loaders) {
      if (stopped) return;
      await l();
    }
  }, delayMs);
  return () => {
    stopped = true;
    window.clearTimeout(t);
  };
}
