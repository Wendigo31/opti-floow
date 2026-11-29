// Lecture d'un bon de commande (PDF ou photo) par l'IA, pour créer un affrètement (OptiFret)
// ou une tournée (OptiFlow) sans tout ressaisir.
// - réservé à la Direction et à l'Exploitation de la société (company_document_can_upload) ;
// - ne crée rien : renvoie les champs lus, que l'utilisateur vérifie dans le formulaire ;
// - rien n'est inventé : un champ absent ou illisible vaut null.
// Fichier IDENTIQUE dans OptiFret et OptiFlow (supabase/functions/read-purchase-order).
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MIMES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const MAX_LEN = 7_500_000; // data URL (≈ 5,5 Mo de fichier)

const place = {
  type: "object",
  additionalProperties: false,
  required: ["company", "address", "postal_code", "city", "country", "date", "time_from", "time_to", "contact_name", "contact_phone"],
  properties: {
    company: { type: ["string", "null"], description: "Société de chargement / de livraison" },
    address: { type: ["string", "null"], description: "Rue et numéro" },
    postal_code: { type: ["string", "null"] },
    city: { type: ["string", "null"] },
    country: { type: ["string", "null"], description: "Code pays ISO à 2 lettres si connu, ex. FR" },
    date: { type: ["string", "null"], description: "AAAA-MM-JJ" },
    time_from: { type: ["string", "null"], description: "HH:MM, début du créneau" },
    time_to: { type: ["string", "null"], description: "HH:MM, fin du créneau" },
    contact_name: { type: ["string", "null"] },
    contact_phone: { type: ["string", "null"] },
  },
};

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["readable", "is_order", "client_name", "client_siret", "order_reference", "pickup", "delivery", "goods", "price_ht", "currency", "vehicle", "notes"],
  properties: {
    readable: { type: "boolean", description: "false si le document est flou, coupé ou illisible" },
    is_order: { type: "boolean", description: "true si c'est un ordre de transport / bon de commande / affrètement" },
    client_name: { type: ["string", "null"], description: "Donneur d'ordre (qui commande et paie le transport)" },
    client_siret: { type: ["string", "null"], description: "SIRET ou SIREN du donneur d'ordre, chiffres seuls" },
    order_reference: { type: ["string", "null"], description: "Numéro de commande / référence client" },
    pickup: place,
    delivery: place,
    goods: {
      type: "object",
      additionalProperties: false,
      required: ["description", "weight_kg", "pallets", "loading_meters", "volume_m3", "packages", "adr"],
      properties: {
        description: { type: ["string", "null"] },
        weight_kg: { type: ["number", "null"] },
        pallets: { type: ["number", "null"] },
        loading_meters: { type: ["number", "null"], description: "Mètres de plancher" },
        volume_m3: { type: ["number", "null"] },
        packages: { type: ["number", "null"], description: "Nombre de colis" },
        adr: { type: ["boolean", "null"], description: "Marchandise dangereuse" },
      },
    },
    price_ht: { type: ["number", "null"], description: "Prix du transport hors taxes convenu" },
    currency: { type: ["string", "null"] },
    vehicle: { type: ["string", "null"], description: "Type de véhicule demandé (semi bâchée, frigo, porteur…)" },
    notes: { type: "string", description: "Instructions utiles (hayon, RDV, références à rappeler), en français court, ou chaîne vide" },
  },
};

async function readAi(dataUrl: string, mime: string, fileName: string) {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) throw new Error("Service IA non configuré");
  const part = mime === "application/pdf"
    ? { type: "input_file", filename: fileName || "commande.pdf", file_data: dataUrl }
    : { type: "input_image", image_url: dataUrl, detail: "high" };
  const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Lovable-API-Key": key, Authorization: `Bearer ${key}`, "X-Lovable-AIG-SDK": "fetch" },
    body: JSON.stringify({
      model: "openai/gpt-6-astra",
      stream: true,
      store: false,
      reasoning: { effort: "low" },
      instructions:
        "Tu lis un ordre de transport / bon de commande reçu par un transporteur routier français. " +
        "Recopie exactement ce qui est écrit, sans rien inventer ni déduire : un champ absent ou illisible vaut null. " +
        "Le donneur d'ordre est la société qui commande le transport (souvent l'en-tête ou l'expéditeur du document), pas le transporteur destinataire. " +
        "Dates au format AAAA-MM-JJ, heures HH:MM, poids en kg, prix hors taxes.",
      input: [{ role: "user", content: [{ type: "input_text", text: "Voici le bon de commande." }, part] }],
      text: { format: { type: "json_schema", name: "purchase_order", strict: true, schema } },
    }),
  });
  if (!res.ok || !res.body) {
    throw new Error(res.status === 429 ? "Trop de demandes, réessayez dans une minute" : res.status === 402 ? "Crédits IA épuisés" : `Lecture impossible (${res.status})`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "", out = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const l of lines) {
      if (!l.startsWith("data:")) continue;
      const d = l.slice(5).trim();
      if (!d || d === "[DONE]") continue;
      try {
        const ev = JSON.parse(d);
        if (ev.type === "response.output_text.delta") out += ev.delta;
      } catch { /* ignore */ }
    }
  }
  if (!out) throw new Error("Document non lu");
  return JSON.parse(out) as Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: u } = await userClient.auth.getUser(auth.replace("Bearer ", ""));
    if (!u?.user) return json({ ok: false, error: "Connectez-vous pour lire un bon de commande." }, 401);

    const { license_id, file_name, data_url } = (await req.json().catch(() => ({}))) as Record<string, string>;
    if (!/^[0-9a-f-]{36}$/i.test(license_id ?? "")) return json({ ok: false, error: "Société inconnue" }, 400);
    const m = /^data:([a-z/+.-]+);base64,/i.exec(data_url ?? "");
    const mime = m?.[1]?.toLowerCase() ?? "";
    if (!MIMES.includes(mime)) return json({ ok: false, error: "Formats acceptés : PDF ou photo (JPG, PNG)." }, 400);
    if (data_url.length > MAX_LEN) return json({ ok: false, error: "Fichier trop lourd (5 Mo maximum)." }, 400);

    const { data: allowed } = await userClient.rpc("company_document_can_upload", { p_license_id: license_id });
    if (allowed !== true) return json({ ok: false, error: "Réservé à la Direction et à l'Exploitation." }, 403);

    const order = await readAi(data_url, mime, String(file_name ?? ""));
    const warnings: string[] = [];
    if (order.readable === false) warnings.push("Document peu lisible : vérifiez bien chaque champ.");
    if (order.is_order === false) warnings.push("Ce document ne ressemble pas à un bon de commande de transport.");
    return json({ ok: true, order, warnings });
  } catch (e) {
    return json({ ok: false, error: (e as Error).message || "Erreur" }, 500);
  }
});
