/**
 * Compte unique (étape 1) : passer d'un logiciel OptiGroup à l'autre sans retaper son mot de passe.
 * Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (src/lib/handoff.ts).
 *
 * 1. Le logiciel de départ envoie sa session à OptiCentral, qui la vérifie et demande au logiciel
 *    d'arrivée un code à usage unique (60 s) pour le même compte (même email, même SIREN).
 * 2. Le logiciel d'arrivée s'ouvre avec « ?handoff=<code> » ; consumeHandoff() échange le code
 *    contre une session (fonction serveur « handoff »), puis retire le code de l'adresse.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

export type OptiApp = 'optifret' | 'optiflow' | 'optixpress';

export const OPTICENTRAL_URL: string =
  ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_OPTICENTRAL_URL) || 'https://opti-central.lovable.app';

/** Nom affiché du logiciel → identifiant (OptiFret Commissionnaire = serveur d'OptiFret). */
export function appIdFromName(name: string | null | undefined): OptiApp | null {
  const n = (name || '').toLowerCase();
  if (n.includes('fret')) return 'optifret';
  if (n.includes('flow')) return 'optiflow';
  if (n.includes('xpress')) return 'optixpress';
  return null;
}

export interface OtherApp { app: OptiApp; name: string }

async function central<T>(body: Record<string, unknown>, fetcher: typeof fetch = fetch): Promise<T> {
  const res = await fetcher(`${OPTICENTRAL_URL}/api/public/v1/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  return data;
}

/** Autres logiciels où la même personne a un compte pour la même société. */
export async function listOtherApps(app: OptiApp, accessToken: string, fetcher?: typeof fetch): Promise<OtherApp[]> {
  const r = await central<{ apps?: OtherApp[] }>({ action: 'list', app, access_token: accessToken }, fetcher);
  return Array.isArray(r.apps) ? r.apps : [];
}

/** Adresse d'ouverture du logiciel cible (https uniquement, fournie par OptiCentral). */
export async function handoffUrl(app: OptiApp, target: OptiApp, accessToken: string, fetcher?: typeof fetch): Promise<string> {
  const r = await central<{ url?: string }>({ action: 'issue', app, target, access_token: accessToken }, fetcher);
  if (!r.url || !/^https:\/\/[^/]+\//.test(r.url + '/')) throw new Error('Adresse du logiciel invalide');
  return r.url;
}

/**
 * À appeler au démarrage, avant d'afficher l'appli : si l'adresse porte « ?handoff=<code> »,
 * ouvre la session correspondante. Le code est retiré de l'adresse dans tous les cas.
 */
export async function consumeHandoff(supabase: SupabaseClient): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  const code = url.searchParams.get('handoff');
  if (!code) return false;
  url.searchParams.delete('handoff');
  window.history.replaceState(window.history.state, '', url.pathname + (url.search ? url.search : '') + url.hash);
  if (!/^[0-9a-f]{64}$/.test(code)) return false;
  try {
    const { data, error } = await supabase.functions.invoke('handoff', { body: { code } });
    const tokenHash = (data as { token_hash?: string } | null)?.token_hash;
    if (error || !tokenHash) return false;
    const { error: otpError } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
    return !otpError;
  } catch {
    return false;
  }
}
