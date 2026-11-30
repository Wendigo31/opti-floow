import { uniqueChannelName } from '@/lib/realtimeChannel';
import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useLicenseContext } from '@/context/LicenseContext';
import { useCompanySyncRefetch } from '@/hooks/useCompanySyncRefetch';
import { toast } from 'sonner';
import type { LocalQuote } from '@/types/local';
import type { Json } from '@/integrations/supabase/types';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { t } from '@/lib/i18n';

export function useQuotes() {
  const { licenseId, authUserId, isLoading: contextLoading } = useLicenseContext();
  const [quotes, setQuotes] = useState<LocalQuote[]>([]);
  const [loading, setLoading] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const fetchInProgressRef = useRef(false);

  // Keep latest state in ref for realtime handlers
  const quotesRef = useRef<LocalQuote[]>(quotes);
  useEffect(() => { quotesRef.current = quotes; }, [quotes]);

  const fetchQuotes = useCallback(async () => {
    if (fetchInProgressRef.current) return;
    
    if (!authUserId) {
      setLoading(false);
      return;
    }

    fetchInProgressRef.current = true;
    setLoading(true);
    
    try {
      // Fetch quotes (RLS handles company-level access)
      const { data, error } = await supabase
        .rpc('get_quotes_masked')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const mappedQuotes: LocalQuote[] = (data || []).map(q => ({
        id: q.id,
        client_id: q.client_id,
        quote_number: q.quote_number,
        origin_address: q.origin_address,
        destination_address: q.destination_address,
        distance_km: q.distance_km,
        total_cost: q.total_cost,
        margin_percent: q.margin_percent,
        tva_rate: q.tva_rate,
        price_ht: q.price_ht,
        price_ttc: q.price_ttc,
        valid_until: q.valid_until,
        notes: q.notes,
        status: q.status,
        stops: q.stops,
        created_at: q.created_at,
        updated_at: q.updated_at,
      }));

      setQuotes(mappedQuotes);
      quotesRef.current = mappedQuotes;
    } catch (error) {
      console.error('Error fetching quotes:', error);
      toast.error(t("Erreur lors du chargement des devis"));
    } finally {
      setLoading(false);
      fetchInProgressRef.current = false;
    }
  }, [authUserId]);

  // Store fetchQuotes in ref to avoid subscription churn
  const fetchQuotesRef = useRef<() => Promise<void>>();
  useEffect(() => { fetchQuotesRef.current = fetchQuotes; }, [fetchQuotes]);

  // Numéro « DEV-AAMM-NNNN » : le préfixe du mois seul (le suivant est calculé à la
  // création, à partir des devis existants de la société).
  const generateQuoteNumber = (): string => {
    const now = new Date();
    const year = now.getFullYear().toString().slice(-2);
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    return `DEV-${year}${month}-0001`;
  };

  // Audit final (nov. 2026) : numéros suivis (0001, 0002…) au lieu d'un tirage au
  // hasard, qui donnait « DEV-2611-0040 » au premier devis et pouvait se répéter.
  const nextQuoteNumber = async (): Promise<string> => {
    const prefix = generateQuoteNumber().slice(0, -4);
    // Lecture via get_quotes_masked (règle du projet : pas de lecture directe de « quotes »).
    const { data } = await supabase.rpc('get_quotes_masked');
    const max = ((data ?? []) as { quote_number: string | null }[])
      .filter((q) => q.quote_number?.startsWith(prefix))
      .reduce((m, q) => Math.max(m, parseInt(String(q.quote_number).slice(prefix.length), 10) || 0), 0);
    return `${prefix}${String(max + 1).padStart(4, '0')}`;
  };

  const createQuote = useCallback(async (input: Omit<LocalQuote, 'id' | 'quote_number' | 'created_at' | 'updated_at'>): Promise<LocalQuote | null> => {
    try {
      if (!authUserId || !licenseId) {
        if (!contextLoading) {
          toast.error(t("Session non initialisée. Veuillez recharger la page."));
        }
        return null;
      }
      const quoteNumber = await nextQuoteNumber();

      const { data, error } = await supabase
        .from('quotes')
        .insert({
          user_id: authUserId,
          license_id: licenseId,
          quote_number: quoteNumber,
          client_id: input.client_id,
          origin_address: input.origin_address,
          destination_address: input.destination_address,
          distance_km: input.distance_km,
          total_cost: input.total_cost,
          margin_percent: input.margin_percent,
          tva_rate: input.tva_rate,
          price_ht: input.price_ht,
          price_ttc: input.price_ttc,
          valid_until: input.valid_until,
          notes: input.notes,
          status: input.status || 'draft',
          stops: input.stops as Json,
        })
        .select()
        .single();

      if (error) throw error;

      const newQuote: LocalQuote = {
        id: data.id,
        client_id: data.client_id,
        quote_number: data.quote_number,
        origin_address: data.origin_address,
        destination_address: data.destination_address,
        distance_km: data.distance_km,
        total_cost: data.total_cost,
        margin_percent: data.margin_percent,
        tva_rate: data.tva_rate,
        price_ht: data.price_ht,
        price_ttc: data.price_ttc,
        valid_until: data.valid_until,
        notes: data.notes,
        status: data.status,
        stops: data.stops,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      setQuotes(prev => [newQuote, ...prev]);
      quotesRef.current = [newQuote, ...quotesRef.current];
      toast.success(t("Devis créé"));
      return newQuote;
    } catch (error) {
      console.error('Error creating quote:', error);
      toast.error(t("Erreur lors de la création"));
      return null;
    }
  }, [authUserId, licenseId, contextLoading]);

  const updateQuote = useCallback(async (id: string, updates: Partial<LocalQuote>): Promise<boolean> => {
    try {
      const dbUpdates: TablesUpdate<'quotes'> = { ...(updates as TablesUpdate<'quotes'>), updated_at: new Date().toISOString() };
      if (updates.stops) dbUpdates.stops = updates.stops as Json;

      const { error } = await supabase
        .from('quotes')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;

      setQuotes(prev => prev.map(q => 
        q.id === id ? { ...q, ...updates, updated_at: new Date().toISOString() } : q
      ));
      toast.success(t("Devis mis à jour"));
      return true;
    } catch (error) {
      console.error('Error updating quote:', error);
      toast.error(t("Erreur lors de la mise à jour"));
      return false;
    }
  }, []);

  const deleteQuote = useCallback(async (id: string): Promise<boolean> => {
    try {
      const { error } = await supabase.from('quotes').delete().eq('id', id);

      if (error) throw error;

      setQuotes(prev => prev.filter(q => q.id !== id));
      toast.success(t("Devis supprimé"));
      return true;
    } catch (error) {
      console.error('Error deleting quote:', error);
      toast.error(t("Erreur lors de la suppression"));
      return false;
    }
  }, []);

  const getQuotesByClient = useCallback((clientId: string): LocalQuote[] => {
    return quotes.filter(q => q.client_id === clientId);
  }, [quotes]);

  // Setup realtime subscription for company-level sync
  useEffect(() => {
    if (!licenseId) return;

    channelRef.current = supabase
      .channel(uniqueChannelName(`quotes_${licenseId}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'quotes',
          filter: `license_id=eq.${licenseId}`,
        },
        (payload) => {
          console.log('[Realtime] quotes change:', payload.eventType);
          
          if (payload.eventType === 'INSERT') {
            const q = payload.new;
            const newQuote: LocalQuote = {
              id: q.id,
              client_id: q.client_id,
              quote_number: q.quote_number,
              origin_address: q.origin_address,
              destination_address: q.destination_address,
              distance_km: q.distance_km,
              total_cost: q.total_cost,
              margin_percent: q.margin_percent,
              tva_rate: q.tva_rate,
              price_ht: q.price_ht,
              price_ttc: q.price_ttc,
              valid_until: q.valid_until,
              notes: q.notes,
              status: q.status,
              stops: q.stops,
              created_at: q.created_at,
              updated_at: q.updated_at,
            };
            setQuotes(prev => {
              if (prev.find(quote => quote.id === newQuote.id)) return prev;
              const updated = [newQuote, ...prev];
              quotesRef.current = updated;
              return updated;
            });
          } else if (payload.eventType === 'UPDATE') {
            const q = payload.new;
            const updatedQuote: LocalQuote = {
              id: q.id,
              client_id: q.client_id,
              quote_number: q.quote_number,
              origin_address: q.origin_address,
              destination_address: q.destination_address,
              distance_km: q.distance_km,
              total_cost: q.total_cost,
              margin_percent: q.margin_percent,
              tva_rate: q.tva_rate,
              price_ht: q.price_ht,
              price_ttc: q.price_ttc,
              valid_until: q.valid_until,
              notes: q.notes,
              status: q.status,
              stops: q.stops,
              created_at: q.created_at,
              updated_at: q.updated_at,
            };
            setQuotes(prev => {
              const updated = prev.map(quote => quote.id === updatedQuote.id ? updatedQuote : quote);
              quotesRef.current = updated;
              return updated;
            });
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old.id;
            setQuotes(prev => {
              const updated = prev.filter(quote => quote.id !== deletedId);
              quotesRef.current = updated;
              return updated;
            });
          }
        }
      )
      .subscribe((status) => {
        console.log('[Realtime] quotes subscription:', status);
        // Reconcile on subscribe
        if (status === 'SUBSCRIBED') {
          void fetchQuotesRef.current?.();
        }
      });

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [licenseId]); // Only depend on licenseId to prevent subscription churn

  // Fallback sync for non-Direction roles (RLS hides direct postgres_changes payloads)
  useCompanySyncRefetch(licenseId, 'quotes', fetchQuotes, { skipUserId: authUserId });

  // Initial fetch
  useEffect(() => {
    if (authUserId) {
      fetchQuotes();
    }
  }, [authUserId, fetchQuotes]);

  return {
    quotes,
    loading,
    fetchQuotes,
    createQuote,
    updateQuote,
    deleteQuote,
    getQuotesByClient,
    generateQuoteNumber,
  };
}
