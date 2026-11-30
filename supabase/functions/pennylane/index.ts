// Connexion Pennylane : envoi des factures et avoirs (Factur-X) dans le Pennylane de la société,
// et des factures d'achat dont le PDF d'origine est joint (transporteurs sous-traitants).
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
  if (res.status === 403) return "Clé Pennylane sans les droits nécessaires (factures clients, factures fournisseurs, fournisseurs).";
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

    if (action === "send-supplier") {
      // Facture d'achat (transporteur sous-traitant) avec son PDF d'origine :
      // fournisseur retrouvé ou créé, fichier envoyé, puis facture importée.
      const name = String(body.name || "").slice(0, 200);
      const b64 = String(body.pdf_base64 || "");
      const supplier = String(body.supplier_name || "").trim().slice(0, 200);
      const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : NaN);
      const ht = num(body.amount_ht), tax = num(body.tax), ttc = num(body.total);
      const date = String(body.date || ""), deadline = String(body.deadline || body.date || "");
      if (!name || !supplier || !/^[A-Za-z0-9+/=]+$/.test(b64) || b64.length > 14_000_000) return json({ ok: false, error: "Document invalide" }, 400);
      if (![ht, tax, ttc].every(Number.isFinite) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return json({ ok: false, error: "Montants ou dates manquants" }, 400);
      const { data: conn } = await admin.from("pennylane_connections").select("api_token").eq("license_id", licenseId).maybeSingle();
      if (!conn?.api_token) return json({ ok: false, error: "Pennylane n'est pas connecté." }, 400);
      const { data: done } = await admin.from("pennylane_sent").select("pennylane_id").eq("license_id", licenseId).eq("doc_name", name).maybeSingle();
      if (done) return json({ ok: true, already: true, id: done.pennylane_id });
      const H = { Authorization: `Bearer ${conn.api_token}`, Accept: "application/json" };
      const fail = async (res: Response) => {
        const msg = await plError(res);
        await admin.from("pennylane_connections").update({ last_error: `${name} : ${msg}` }).eq("license_id", licenseId);
        return json({ ok: false, error: msg }, 200);
      };

      // 1. Fournisseur
      const filter = encodeURIComponent(JSON.stringify([{ field: "name", operator: "eq", value: supplier }]));
      const found = await fetch(`${API}/suppliers?filter=${filter}&limit=1`, { headers: H });
      if (!found.ok) return fail(found);
      const list = await found.json().catch(() => ({})) as { items?: { id: number }[] };
      let supplierId = list.items?.[0]?.id;
      if (!supplierId) {
        const created = await fetch(`${API}/suppliers`, {
          method: "POST", headers: { ...H, "Content-Type": "application/json" },
          body: JSON.stringify({ name: supplier, ...(body.supplier_siren ? { reg_no: String(body.supplier_siren).replace(/\D/g, "").slice(0, 14) } : {}) }),
        });
        if (!created.ok) return fail(created);
        supplierId = ((await created.json().catch(() => ({}))) as { id?: number }).id;
      }
      if (!supplierId) return json({ ok: false, error: "Fournisseur Pennylane introuvable" }, 200);

      // 2. Fichier
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: "application/pdf" }), name.split("/").pop() || "facture.pdf");
      const up = await fetch(`${API}/file_attachments`, { method: "POST", headers: H, body: form });
      if (!up.ok) return fail(up);
      const fileId = ((await up.json().catch(() => ({}))) as { id?: number }).id;
      if (!fileId) return json({ ok: false, error: "Envoi du fichier refusé par Pennylane" }, 200);

      // 3. Facture d'achat (le fichier peut demander quelques secondes : nouvel essai sur 409)
      const rate = ht > 0 ? Math.round((tax / ht) * 1000) / 10 : 0;
      const vat = rate >= 19.5 ? "FR_200" : rate >= 9.5 ? "FR_100" : rate >= 5 ? "FR_55" : rate >= 2 ? "FR_21" : "exempt";
      const payload = JSON.stringify({
        file_attachment_id: fileId, supplier_id: supplierId, date, deadline,
        invoice_number: String(body.invoice_number || "").slice(0, 100) || undefined,
        currency_amount_before_tax: ht.toFixed(2), currency_amount: ttc.toFixed(2), currency_tax: tax.toFixed(2),
        invoice_lines: [{ currency_amount: ttc.toFixed(2), currency_tax: tax.toFixed(2), vat_rate: vat }],
      });
      let res = await fetch(`${API}/supplier_invoices/import`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: payload });
      for (let k = 0; k < 2 && res.status === 409; k++) {
        await new Promise((r) => setTimeout(r, 3000));
        res = await fetch(`${API}/supplier_invoices/import`, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: payload });
      }
      if (!res.ok) return fail(res);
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
