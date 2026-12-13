import { clientLabel } from '@/lib/clientLabel';
import { useMemo, useState } from 'react';
import { FileText, Plus, Trash2, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useQuotes } from '@/hooks/useQuotes';
import { useClients } from '@/hooks/useClients';
import { useSavedTours } from '@/hooks/useSavedTours';
import { useTourRealCosts } from '@/hooks/useTourRealCosts';
import { computeQuotePrices } from '@/domain/quotes/quotePricing';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { QuoteCalculator } from '@/components/quotes/QuoteCalculator';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { t } from '@/lib/i18n';

const STATUSES: Record<string, string> = {
  draft: 'Brouillon',
  sent: 'Envoyé',
  accepted: 'Gagné',
  rejected: 'Perdu',
};

const eur = (n: number | null | undefined) => (n == null || Number.isNaN(Number(n)) ? '—' : Number(n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }));

const emptyForm = {
  client_id: '', tour_id: '', origin_address: '', destination_address: '',
  distance_km: 0, total_cost: 0, margin_percent: 15, tva_rate: 20, valid_until: '', notes: '',
};

export default function Tenders() {
  const { quotes, loading, createQuote, updateQuote, deleteQuote } = useQuotes();
  const { clients } = useClients();
  const { tours } = useSavedTours();
  const realCosts = useTourRealCosts(tours);
  const [clientFilter, setClientFilter] = useState('all');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [tab, setTab] = useState('list');
  const [calcKey, setCalcKey] = useState(0);
  const [sendingLinkId, setSendingLinkId] = useState<string | null>(null);

  const clientName = (id: string | null) => clientLabel(clients.find((c) => c.id === id)) || t("Sans client");
  const clientEmail = (id: string | null) => clients.find((c) => c.id === id)?.email ?? null;

  // Lien public d'acceptation de devis (remplace le changement de statut
  // manuel ci-dessous comme chemin principal, sans le retirer) : envoie un
  // email au client avec un lien non authentifié où il peut accepter ou
  // refuser en signant d'un nom tapé. Edge function quote-public-link,
  // action "generate" — voir supabase/functions/quote-public-link/index.ts.
  const sendQuoteLink = async (quoteId: string) => {
    setSendingLinkId(quoteId);
    try {
      const { data, error } = await supabase.functions.invoke('quote-public-link', {
        body: { action: 'generate', quoteId, origin: window.location.origin },
      });
      if (error || !data?.success) {
        toast.error(data?.error || t("Erreur lors de l'envoi du lien"));
        return;
      }
      if (data.warning) {
        // Email non parti : on copie le lien pour que l'utilisateur l'envoie lui-même.
        if (data.acceptUrl) await navigator.clipboard?.writeText(data.acceptUrl).catch(() => {});
        toast.warning(data.warning, data.acceptUrl ? { description: data.acceptUrl, duration: 15000 } : undefined);
      } else {
        toast.success(t("Lien envoyé au client par email"));
      }
    } catch (e) {
      console.error('Error sending quote link:', e);
      toast.error(t("Erreur lors de l'envoi du lien"));
    } finally {
      setSendingLinkId(null);
    }
  };

  const filtered = useMemo(
    () => quotes.filter((q) => clientFilter === 'all' || q.client_id === clientFilter),
    [quotes, clientFilter]
  );
  const clientTours = tours.filter((tt) => !form.client_id || tt.client_id === form.client_id);
  const prices = computeQuotePrices(form.total_cost, form.margin_percent, form.tva_rate);

  const pickTour = (id: string) => {
    const tour = tours.find((tt) => tt.id === id);
    if (!tour) return;
    const cost = realCosts.get(id)?.totalCost ?? Number(tour.total_cost);
    setForm((f) => ({
      ...f, tour_id: id, origin_address: tour.origin_address, destination_address: tour.destination_address,
      distance_km: Number(tour.distance_km), total_cost: Math.round(cost * 100) / 100,
    }));
  };

  const save = async () => {
    const created = await createQuote({
      client_id: form.client_id || null,
      origin_address: form.origin_address,
      destination_address: form.destination_address,
      distance_km: form.distance_km,
      total_cost: form.total_cost,
      margin_percent: form.margin_percent,
      tva_rate: form.tva_rate,
      price_ht: prices.priceHT,
      price_ttc: prices.priceTTC,
      valid_until: form.valid_until || null,
      notes: form.notes || null,
      status: 'draft',
      stops: null,
    });
    if (created) { setOpen(false); setForm(emptyForm); }
  };

  return (
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList>
        <TabsTrigger value="list">{t("Devis")}</TabsTrigger>
        <TabsTrigger value="calc">{t("Calculateur de devis")}</TabsTrigger>
      </TabsList>
      <TabsContent value="calc">
        <Card><CardHeader><CardTitle className="text-base">{t("Calculer un devis sans tournée")}</CardTitle></CardHeader>
          <CardContent><QuoteCalculator key={calcKey} onSaved={() => { setCalcKey((k) => k + 1); setTab('list'); }} /></CardContent>
        </Card>
      </TabsContent>
      <TabsContent value="list" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={clientFilter} onValueChange={setClientFilter}>
          <SelectTrigger className="w-64"><SelectValue placeholder={t("Client")} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Tous les clients")}</SelectItem>
            {clients.map((c) => <SelectItem key={c.id} value={c.id}>{clientLabel(c)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button onClick={() => { setForm({ ...emptyForm, client_id: clientFilter === 'all' ? '' : clientFilter }); setOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" />{t("Nouveau devis")}
        </Button>
      </div>

      {loading ? (
        <p className="text-muted-foreground">{t("Chargement…")}</p>
      ) : filtered.length === 0 ? (
        <Card><CardContent className="flex flex-col items-center gap-2 py-12 text-center text-muted-foreground">
          <FileText className="h-8 w-8" />{t("Aucun devis pour le moment. Créez-en un à partir d'une tournée du client.")}
        </CardContent></Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((q) => (
            <Card key={q.id}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <CardTitle className="text-base">{q.quote_number} · {clientName(q.client_id)}</CardTitle>
                  <p className="text-sm text-muted-foreground">{q.origin_address} → {q.destination_address}</p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("Supprimer")}
                  onClick={() => {
                    // Même garde-fou que pour les clients/conducteurs/véhicules : sans
                    // confirmation, un simple clic supprimait le devis de façon définitive
                    // et instantanée (trouvé en testant en conditions réelles).
                    if (!window.confirm(t("Supprimer ce devis ?"))) return;
                    deleteQuote(q.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="space-x-3">
                  <span>{Math.round(q.distance_km)} km</span>
                  {q.total_cost != null && <span>{t("Coût")} {eur(q.total_cost)}</span>}
                  {q.price_ht != null && <span className="font-semibold text-foreground">{eur(q.price_ht)} HT</span>}
                </div>
                <div className="flex items-center gap-2">
                  {q.status !== 'accepted' && q.status !== 'rejected' && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8"
                      disabled={!clientEmail(q.client_id) || sendingLinkId === q.id}
                      title={clientEmail(q.client_id) ? t("Envoyer le lien d'acceptation par email") : t("Ce client n'a pas d'adresse email")}
                      onClick={() => sendQuoteLink(q.id)}
                    >
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                      {sendingLinkId === q.id ? 'Envoi...' : t("Envoyer le lien")}
                    </Button>
                  )}
                  <Select value={q.status ?? 'draft'} onValueChange={(v) => updateQuote(q.id, { status: v })}>
                    <SelectTrigger className="h-8 w-32"><Badge variant="secondary">{t(STATUSES[q.status ?? 'draft'] ?? q.status ?? '')}</Badge></SelectTrigger>
                    <SelectContent>{Object.entries(STATUSES).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{t("Nouveau devis")}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div><Label>{t("Client")}</Label>
              <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v, tour_id: '' })}>
                <SelectTrigger><SelectValue placeholder={t("Choisir un client")} /></SelectTrigger>
                <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{clientLabel(c)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div><Label>{t("À partir d'une tournée (coût recalculé)")}</Label>
              <Select value={form.tour_id} onValueChange={pickTour}>
                <SelectTrigger><SelectValue placeholder={clientTours.length ? t("Choisir une tournée") : t("Aucune tournée pour ce client")} /></SelectTrigger>
                <SelectContent>{clientTours.map((tt) => <SelectItem key={tt.id} value={tt.id}>{tt.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>{t("Départ")}</Label><Input value={form.origin_address} onChange={(e) => setForm({ ...form, origin_address: e.target.value })} /></div>
              <div><Label>{t("Arrivée")}</Label><Input value={form.destination_address} onChange={(e) => setForm({ ...form, destination_address: e.target.value })} /></div>
              <div><Label>{t("Distance (km)")}</Label><Input type="number" value={form.distance_km} onChange={(e) => setForm({ ...form, distance_km: Number(e.target.value) })} /></div>
              <div><Label>{t("Coût de revient (€)")}</Label><Input type="number" value={form.total_cost} onChange={(e) => setForm({ ...form, total_cost: Number(e.target.value) })} /></div>
              <div><Label>{t("Marge (%)")}</Label><Input type="number" value={form.margin_percent} onChange={(e) => setForm({ ...form, margin_percent: Number(e.target.value) })} /></div>
              <div><Label>{t("TVA (%)")}</Label><Input type="number" value={form.tva_rate} onChange={(e) => setForm({ ...form, tva_rate: Number(e.target.value) })} /></div>
              <div className="col-span-2"><Label>{t("Valable jusqu'au")}</Label><Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
            </div>
            <div><Label>{t("Notes")}</Label><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="rounded-lg bg-muted p-3 text-sm">
              {t("Prix :")} <strong>{eur(prices.priceHT)} HT</strong> · {eur(prices.priceTTC)} TTC
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>{t("Annuler")}</Button>
            <Button onClick={save} disabled={!form.origin_address || !form.destination_address}>{t("Enregistrer")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </TabsContent>
    </Tabs>
  );
}
