/** Faux serveur en mémoire, société vide (nouveau client) : simulation navigateur (vite.demo.config.ts). */
const D = { LICENSE_ID: "lic-demo" };

type Row = Record<string, unknown>;
const ROLES = ['direction','exploitation','comptabilite','rh'];
const db: Record<string, Row[]> = {
  company_users: ROLES.map((r, i) => ({ id: `cu-${i}`, license_id: D.LICENSE_ID, email: `${r}@demo.fr`, display_name: r, role: r, is_active: true, auth_user_id: `u-${r}`, user_id: `u-${r}`, created_at: `2026-01-0${i + 1}` })),
  licenses: [{ id: D.LICENSE_ID, company_name: "Nouvelle Société Test", plan: "enterprise", is_active: true }],
};
export const demoLog: string[] = [];
// La base de démonstration survit aux rechargements de page (onglet du navigateur).
try {
  const saved = sessionStorage.getItem("demo_db");
  if (saved) Object.assign(db, JSON.parse(saved));
} catch { /* première ouverture */ }
const persist = () => { try { sessionStorage.setItem("demo_db", JSON.stringify(db)); } catch { /* plein */ } };

function query(table: string) {
  const rows = () => (db[table] ??= []);
  const filters: ((r: Row) => boolean)[] = [];
  let mode: "select" | "single" | "maybe" = "select";
  let write: null | { kind: string; payload: unknown } = null;
  let limitN: number | null = null;
  const api: Record<string, unknown> = {};
  const self = () => api;
  for (const m of ["select", "order", "range", "or", "ilike", "like", "match", "filter", "textSearch", "abortSignal", "returns", "throwOnError"]) api[m] = self;
  api.eq = (c: string, v: unknown) => { filters.push((r) => r[c] === undefined || String(r[c]) === String(v)); return api; };
  api.neq = (c: string, v: unknown) => { filters.push((r) => String(r[c]) !== String(v)); return api; };
  api.in = (c: string, v: unknown[]) => { filters.push((r) => r[c] === undefined || v.map(String).includes(String(r[c]))); return api; };
  api.gte = (c: string, v: unknown) => { filters.push((r) => r[c] == null || String(r[c]) >= String(v)); return api; };
  api.lte = (c: string, v: unknown) => { filters.push((r) => r[c] == null || String(r[c]) <= String(v)); return api; };
  api.gt = api.gte; api.lt = api.lte;
  api.is = (c: string, v: unknown) => { filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return api; };
  api.not = self; api.contains = self; api.overlaps = self;
  api.limit = (n: number) => { limitN = n; return api; };
  api.single = () => { mode = "single"; return api; };
  api.maybeSingle = () => { mode = "maybe"; return api; };
  for (const k of ["insert", "upsert", "update", "delete"]) api[k] = (payload?: unknown) => { write = { kind: k, payload }; return api; };
  api.then = (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => {
    try {
      if (write) {
        demoLog.push(`${write.kind} ${table}`);
        const list = Array.isArray(write.payload) ? write.payload as Row[] : write.payload ? [write.payload as Row] : [];
        if (write.kind === "insert" || write.kind === "upsert") {
          for (const p of list) {
            const row: Row = { id: crypto.randomUUID(), license_id: D.LICENSE_ID, created_at: new Date().toISOString(), ...p };
            const i = rows().findIndex((r) => (r.id && r.id === row.id) || (r.local_id && r.local_id === row.local_id) || (table === "company_shared_data" && r.key === row.key));
            if (i >= 0) rows()[i] = { ...rows()[i], ...row }; else rows().push(row);
          }
        } else if (write.kind === "update") {
          rows().forEach((r, i) => { if (filters.every((f) => f(r))) rows()[i] = { ...r, ...(write!.payload as Row) }; });
        } else {
          db[table] = rows().filter((r) => !filters.every((f) => f(r)));
        }
        persist();
        const data = mode === "select" ? list : list[0] ?? null;
        return Promise.resolve({ data, error: null }).then(ok, ko);
      }
      let out = rows().filter((r) => filters.every((f) => f(r)));
      if (limitN != null) out = out.slice(0, limitN);
      const data = mode === "select" ? out : out[0] ?? null;
      return Promise.resolve({ data, error: null, count: out.length }).then(ok, ko);
    } catch (e) { return Promise.reject(e).then(ok, ko); }
  };
  return api;
}

const rpcAnswers: Record<string, unknown> = {
  company_access: { hidden_pages: [], plan: "enterprise", contact_complete: true, company_name: "Nouvelle Société Test" },
  my_page_overrides: [], my_support_threads: [], active_announcements: [], company_documents_status: null, my_blocked_paths: [],
  company_team: { users: db.company_users, max_users: 99 }, get_trips_masked: [], export_company: { tables: {}, company: {} },
};
const channel = () => {
  const c: Record<string, unknown> = {};
  c.on = () => c; c.subscribe = (cb?: (s: string) => void) => { cb?.("SUBSCRIBED"); return c; };
  c.unsubscribe = async () => "ok"; c.send = async () => "ok"; c.track = async () => "ok"; c.untrack = async () => "ok"; c.presenceState = () => ({});
  return c;
};
const role = () => (typeof localStorage !== "undefined" && localStorage.getItem("demo_role")) || "direction";
const session = () => ({ access_token: "demo", user: { id: `u-${role()}`, email: `${role()}@demo.fr` } });

export const supabase = {
  from: (t: string) => query(t),
  rpc: (name: string) => {
    demoLog.push(`rpc ${name}`);
    const res = { data: rpcAnswers[name] ?? (/^(get_|list_|my_)/.test(name) ? [] : null), error: null };
    const chain: Record<string, unknown> = { then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(res).then(ok, ko) };
    for (const m of ["select", "eq", "neq", "in", "order", "limit", "range", "gte", "lte", "is", "not", "or", "filter"]) chain[m] = () => chain;
    chain.single = chain.maybeSingle = () => Promise.resolve({ data: Array.isArray(res.data) ? res.data[0] ?? null : res.data, error: null });
    return chain;
  },
  channel, removeChannel: async () => "ok", removeAllChannels: async () => "ok", getChannels: () => [],
  functions: { invoke: async (n: string) => { demoLog.push(`fn ${n}`); return { data: null, error: null }; } },
  storage: { from: () => ({ upload: async () => ({ data: { path: "x" }, error: null }), createSignedUrl: async () => ({ data: { signedUrl: "#" }, error: null }), list: async () => ({ data: [], error: null }), remove: async () => ({ data: [], error: null }), getPublicUrl: () => ({ data: { publicUrl: "#" } }) }) },
  auth: {
    getSession: async () => ({ data: { session: session() }, error: null }),
    getUser: async () => ({ data: { user: session().user }, error: null }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({ error: null }), mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { totp: [], all: [] }, error: null }) }, refreshSession: async () => ({ data: { session: session() }, error: null }),
  },
};
(globalThis as { __demoLog?: string[] }).__demoLog = demoLog;
