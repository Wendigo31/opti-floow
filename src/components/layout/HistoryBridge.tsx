import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";

/** Profondeur de navigation dans le logiciel, enregistrée dans l'historique du navigateur. */
export function historyDepth(): number {
  const d = (window.history.state as { optiDepth?: unknown } | null)?.optiDepth;
  return typeof d === "number" && d > 0 ? d : 0;
}

/**
 * Le logiciel navigue en mémoire (l'adresse du navigateur ne change pas) : sans ce pont,
 * le bouton « retour » du navigateur ou du téléphone quittait le logiciel au lieu de revenir
 * à la page précédente. Chaque changement de page ajoute une entrée à l'historique du
 * navigateur (même adresse), et un retour ou une avance du navigateur est rejoué en mémoire.
 */
export function HistoryBridge() {
  const location = useLocation();
  const navType = useNavigationType();
  const navigate = useNavigate();
  const depth = useRef(historyDepth());

  useEffect(() => {
    if (navType !== "PUSH") return;
    depth.current += 1;
    window.history.pushState({ ...(window.history.state ?? {}), optiDepth: depth.current }, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  useEffect(() => {
    const onPop = () => {
      const target = historyDepth();
      const delta = target - depth.current;
      depth.current = target;
      if (delta !== 0) navigate(delta);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [navigate]);

  return null;
}
