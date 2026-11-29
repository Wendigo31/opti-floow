// Compte unique (étape 1) : échange un code à usage unique (60 s, émis par la fonction
// central_handoff à la demande d'OptiCentral) contre une session pour le même compte.
// Réponse : token_hash d'un lien de connexion, que l'appli valide avec auth.verifyOtp.
// Aucun mot de passe ne circule ; le code est stocké en empreinte et ne sert qu'une fois.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);
  try {
    const { code } = (await req.json().catch(() => ({}))) as { code?: unknown };
    if (typeof code !== 'string' || !/^[0-9a-f]{64}$/.test(code)) return json({ error: 'Lien invalide ou expiré' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const now = new Date().toISOString();
    // Consommation atomique : seul le premier appel trouve la ligne non utilisée.
    const { data: rows, error } = await admin
      .from('auth_handoffs')
      .update({ used_at: now })
      .eq('code_hash', await sha256(code))
      .is('used_at', null)
      .gt('expires_at', now)
      .select('email');
    if (error) throw error;
    const email = rows?.[0]?.email as string | undefined;
    if (!email) return json({ error: 'Lien invalide ou expiré' }, 400);

    const { data, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (linkError || !data?.properties?.hashed_token) throw linkError ?? new Error('Lien de connexion non créé');
    return json({ token_hash: data.properties.hashed_token, email });
  } catch (e) {
    console.error('handoff', e);
    return json({ error: 'Passage impossible pour le moment' }, 500);
  }
});
