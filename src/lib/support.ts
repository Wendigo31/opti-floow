/**
 * Support — identique dans OptiFlow, OptiFret et OptiXpress : signaler un bug ou une erreur,
 * poser une question, discuter avec un administrateur OptiGroup. OptiCentral reçoit tout.
 * Fonctions SQL : migration *_support.sql.
 */
import { supabase } from '@/integrations/supabase/client';
import { t } from '@/lib/i18n';

type RpcResult = { data: unknown; error: { message: string } | null };
const rpc = (fn: string, args: Record<string, unknown> = {}) =>
  (supabase as unknown as { rpc: (f: string, a: Record<string, unknown>) => Promise<RpcResult> }).rpc(fn, args);
const unwrap = async <T>(p: Promise<RpcResult>): Promise<T> => {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
};

export type SupportKind = 'bug' | 'question' | 'chat';
export type SupportMessage = { id: string; from_admin: boolean; author: string | null; body: string; created_at: string };
export type SupportThread = {
  id: string;
  kind: SupportKind;
  subject: string;
  status: 'open' | 'answered' | 'closed';
  unread: boolean;
  created_at: string;
  last_message_at: string;
  messages: SupportMessage[];
};

export const KIND_LABELS: Record<SupportKind, string> = {
  bug: t("Signaler un bug ou une erreur"),
  question: t("Poser une question"),
  chat: t("Discuter avec un administrateur"),
};

/** Contexte utile au diagnostic, sans donnée personnelle sensible. */
export function supportContext(app: string): Record<string, unknown> {
  const errors = (() => {
    try {
      return JSON.parse(sessionStorage.getItem('opti-recent-errors') || '[]') as unknown[];
    } catch {
      return [];
    }
  })();
  return {
    app,
    url: window.location.pathname,
    screen: `${window.innerWidth}×${window.innerHeight}`,
    userAgent: navigator.userAgent,
    online: navigator.onLine,
    at: new Date().toISOString(),
    recent_errors: errors.slice(-5),
  };
}

let installed = false;
/** Garde les dernières erreurs de la page, jointes automatiquement à un signalement de bug. */
export function recordRecentErrors(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const push = (message: string) => {
    try {
      const list = JSON.parse(sessionStorage.getItem('opti-recent-errors') || '[]') as unknown[];
      list.push({ message: message.slice(0, 300), at: new Date().toISOString(), page: window.location.pathname });
      sessionStorage.setItem('opti-recent-errors', JSON.stringify(list.slice(-10)));
    } catch {
      /* stockage indisponible */
    }
  };
  window.addEventListener('error', (e) => push(String(e.message || e.error)));
  window.addEventListener('unhandledrejection', (e) => push(String((e.reason as Error)?.message ?? e.reason)));
}

export const createSupportThread = (licenseId: string, kind: SupportKind, subject: string, body: string, context: Record<string, unknown>) =>
  unwrap<string>(rpc('support_create', { p_license_id: licenseId, p_kind: kind, p_subject: subject, p_body: body, p_page: window.location.pathname, p_context: context }));

export const mySupportThreads = (licenseId: string) => unwrap<SupportThread[]>(rpc('support_my_threads', { p_license_id: licenseId }));

export const replySupportThread = (threadId: string, body: string) => unwrap<void>(rpc('support_user_reply', { p_thread_id: threadId, p_body: body }));

export const markSupportRead = (threadId: string) => unwrap<void>(rpc('support_mark_read', { p_thread_id: threadId }));

/* ---------- Sans compte connecté (page de connexion) ---------- */

type GuestRef = { id: string; token: string };
const GUEST_KEY = 'opti-support-guest';
const guestRefs = (): GuestRef[] => {
  try {
    const v = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]');
    return Array.isArray(v) ? (v as GuestRef[]).slice(-20) : [];
  } catch {
    return [];
  }
};
const guestToken = (id: string) => guestRefs().find((r) => r.id === id)?.token ?? '';

/** Demande envoyée depuis la page de connexion : l'appareil garde un jeton pour lire la réponse. */
export async function createGuestSupportThread(
  email: string,
  name: string,
  kind: SupportKind,
  subject: string,
  body: string,
  context: Record<string, unknown>,
): Promise<string> {
  const ref = await unwrap<GuestRef>(
    rpc('support_guest_create', {
      p_email: email,
      p_name: name,
      p_kind: kind,
      p_subject: subject,
      p_body: body,
      p_page: window.location.pathname,
      p_context: context,
    }),
  );
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify([...guestRefs(), ref].slice(-20)));
  } catch {
    /* stockage indisponible : la réponse arrivera par email */
  }
  return ref.id;
}

export const guestSupportThreads = async (): Promise<SupportThread[]> => {
  const refs = guestRefs();
  return refs.length ? unwrap<SupportThread[]>(rpc('support_guest_threads', { p_items: refs })) : [];
};

export const replyGuestSupportThread = (threadId: string, body: string) =>
  unwrap<void>(rpc('support_guest_reply', { p_thread_id: threadId, p_token: guestToken(threadId), p_body: body }));

export const markGuestSupportRead = (threadId: string) =>
  unwrap<void>(rpc('support_guest_mark_read', { p_thread_id: threadId, p_token: guestToken(threadId) }));

/** Gravité d'un bug, affichée dans OptiCentral pour trier les demandes. */
export const SEVERITY = {
  bloquant: 'Bloquant — je ne peux plus travailler',
  genant: 'Gênant — je contourne, mais ça me ralentit',
  mineur: 'Mineur — détail ou affichage',
} as const;
export type Severity = keyof typeof SEVERITY;

export const FREQUENCY = {
  toujours: 'À chaque fois',
  parfois: 'De temps en temps',
  une_fois: 'Une seule fois',
} as const;

export const QUESTION_TOPICS = [
  'Utilisation du logiciel',
  'Compte et accès',
  'Abonnement et facturation',
  'Import ou export de données',
  'Suggestion d’amélioration',
  'Autre',
] as const;

/**
 * Capture d'écran jointe : réduite (1400 px max) et compressée en JPEG pour rester légère.
 * Renvoie une image data: URL.
 */
export async function compressImage(file: Blob, max = 1400, quality = 0.72): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Seules les images sont acceptées');
  if (file.size > 15 * 1024 * 1024) throw new Error('Image trop lourde (15 Mo max)');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image illisible'));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image illisible');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
