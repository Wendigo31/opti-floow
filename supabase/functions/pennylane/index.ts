// Connexion Pennylane : envoi des factures et avoirs (Factur-X) dans le Pennylane de la société.
// - Réservé à la Direction et à la Comptabilité (fonction pennylane_can_manage de chaque base).
// - La clé d'API Pennylane est gardée côté serveur (table pennylane_connections, sans accès
//   depuis le navigateur) ; le navigateur ne la revoit jamais.
// - Chaque document n'est envoyé qu'une fois (table pennylane_sent).
// Fichier IDENTIQUE dans OptiFret, OptiFlow et OptiXpress (supabase/functions/pennylane).
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://app.pennylane.com/api/external/v2";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const plError = async (res: Response) => {
  const t = await res.text().catch(() => "");
  if (res.status === 401) return "Clé Pennylane refusée : vérifiez-la ou générez-en une nouvelle.";
  if (res.status === 403) return "Clé Pennylane sans le droit « Factures clients » (customer_invoices:all).";
  if (res.status === 429) return "Pennylane limite le nombre d'envois : réessayez dans une minute.";
  try {
    const j = JSON.parse(t);
    return String(j.message || j.error || j.errors?.[0]?.message || t).slice(0, 300);
  } catch {
    return (t || `Erreur Pennylane ${res.status}`).slice(0, 300);
  }
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: u } = await user.auth.getUser(auth.replace("Bearer ", ""));
    if (!u?.user) return json({ ok: false, error: "Connectez-vous." }, 401);

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action || "");
    const licenseId = String(body.license_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(licenseId)) return json({ ok: false, error: "Société inconnue" }, 400);
    const { data: allowed } = await user.rpc("pennylane_can_manage", { p_license_id: licenseId });
    if (allowed !== true) return json({ ok: false, error: "Réservé à la Direction et à la Comptabilité." }, 403);

    if (action === "connect") {
      const token = String(body.token || "").trim();
      if (token.length < 20 || token.length > 400 || /\s/.test(token)) return json({ ok: false, error: "Clé Pennylane invalide." }, 400);
      const me = await fetch(`${API}/me`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
      if (!me.ok) return json({ ok: false, error: await plError(me) }, 400);
      const info = await me.json().catch(() => ({})) as { company?: { name?: string }; user?: { email?: string } };
      const label = info.company?.name || info.user?.email || "Pennylane";
      const { error } = await admin.from("pennylane_connections").upsert({
        license_id: licenseId, api_token: token, company_label: label, connected_at: new Date().toISOString(), connected_by: u.user.id, last_error: null,
      });
      if (error) throw error;
      return json({ ok: true, label });
    }

    if (action === "disconnect") {
      await admin.from("pennylane_connections").delete().eq("license_id", licenseId);
      return json({ ok: true });
    }

    if (action === "send") {
      const name = String(body.name || "").slice(0, 200);
      const b64 = String(body.pdf_base64 || "");
      if (!name || !/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 14_000_000) return json({ ok: false, error: "Document invalide" }, 400);
      const { data: conn } = await admin.from("pennylane_connections").select("api_token").eq("license_id", licenseId).maybeSingle();
      if (!conn?.api_token) return json({ ok: false, error: "Pennylane n'est pas connecté." }, 400);
      const { data: done } = await admin.from("pennylane_sent").select("pennylane_id").eq("license_id", licenseId).eq("doc_name", name).maybeSingle();
      if (done) return json({ ok: true, already: true, id: done.pennylane_id });

      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: "application/pdf" }), name.split("/").pop() || "facture.pdf");
      const res = await fetch(`${API}/customer_invoices/e_invoices/imports`, {
        method: "POST",
        headers: { Authorization: `Bearer ${conn.api_token}`, Accept: "application/json" },
        body: form,
      });
      if (!res.ok) {
        const msg = await plError(res);
        await admin.from("pennylane_connections").update({ last_error: `${name} : ${msg}` }).eq("license_id", licenseId);
        return json({ ok: false, error: msg }, 200);
      }
      const out = await res.json().catch(() => ({})) as { id?: number | string };
      const now = new Date().toISOString();
      await admin.from("pennylane_sent").insert({ license_id: licenseId, doc_name: name, pennylane_id: out.id != null ? String(out.id) : null, sent_at: now });
      await admin.from("pennylane_connections").update({ last_sent_at: now, last_error: null }).eq("license_id", licenseId);
      return json({ ok: true, id: out.id ?? null });
    }

    return json({ ok: false, error: "Action inconnue" }, 400);
  } catch (e) {
    return json({ ok: false, error: (e as Error).message || "Erreur" }, 500);
  }
});
