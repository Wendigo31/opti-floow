import { uniqueChannelName } from '@/lib/realtimeChannel';
import { useState, useCallback, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { useLicenseContext } from '@/context/LicenseContext';
import { useCompanySyncRefetch } from '@/hooks/useCompanySyncRefetch';
import { toast } from 'sonner';
import type { LocalTrip } from '@/types/local';
import type { Json } from '@/integrations/supabase/types';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { t } from '@/lib/i18n';

export function useTrips() {
  const { licenseId, authUserId, isLoading: contextLoading } = useLicenseContext();
  const [trips, setTrips] = useState<LocalTrip[]>([]);
  const [loading, setLoading] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const fetchInProgressRef = useRef(false);

  // Keep latest state in ref for realtime handlers
  const tripsRef = useRef<LocalTrip[]>(trips);
  useEffect(() => { tripsRef.current = trips; }, [trips]);

  const fetchTrips = useCallback(async () => {
    if (fetchInProgressRef.current) return;
    
    if (!authUserId) {
      setLoading(false);
      return;
    }

    fetchInProgressRef.current = true;
    setLoading(true);
    
    try {
      // Fetch trips (RLS handles company-level access)
      const { data, error } = await supabase
        .rpc('get_trips_masked')
        .select('*')
        .order('trip_date', { ascending: false });

      if (error) throw error;

      const mappedTrips: LocalTrip[] = (data || []).map(tt => ({
        id: tt.id,
        client_id: tt.client_id,
        origin_address: tt.origin_address,
        destination_address: tt.destination_address,
        origin_lat: tt.origin_lat,
        origin_lng: tt.origin_lng,
        destination_lat: tt.destination_lat,
        destination_lng: tt.destination_lng,
        distance_km: tt.distance_km,
        duration_minutes: tt.duration_minutes,
        fuel_cost: tt.fuel_cost,
        toll_cost: tt.toll_cost,
        driver_cost: tt.driver_cost,
        adblue_cost: tt.adblue_cost,
        structure_cost: tt.structure_cost,
        total_cost: tt.total_cost,
        revenue: tt.revenue,
        profit: tt.profit,
        profit_margin: tt.profit_margin,
        trip_date: tt.trip_date,
        status: tt.status,
        notes: tt.notes,
        stops: tt.stops,
        vehicle_data: tt.vehicle_data,
        driver_ids: tt.driver_ids,
        created_at: tt.created_at,
        updated_at: tt.updated_at,
      }));

      setTrips(mappedTrips);
      tripsRef.current = mappedTrips;
    } catch (error) {
      console.error('Error fetching trips:', error);
      toast.error(t("Erreur lors du chargement des trajets"));
    } finally {
      setLoading(false);
      fetchInProgressRef.current = false;
    }
  }, [authUserId]);

  // Store fetchTrips in ref to avoid subscription churn
  const fetchTripsRef = useRef<() => Promise<void>>();
  useEffect(() => { fetchTripsRef.current = fetchTrips; }, [fetchTrips]);

  const createTrip = useCallback(async (input: Omit<LocalTrip, 'id' | 'created_at' | 'updated_at'>): Promise<LocalTrip | null> => {
    try {
      if (!authUserId || !licenseId) {
        if (!contextLoading) {
          toast.error(t("Session non initialisée. Veuillez recharger la page."));
        }
        return null;
      }

      const { data, error } = await supabase
        .from('trips')
        .insert({
          user_id: authUserId,
          license_id: licenseId,
          client_id: input.client_id,
          origin_address: input.origin_address,
          destination_address: input.destination_address,
          origin_lat: input.origin_lat,
          origin_lng: input.origin_lng,
          destination_lat: input.destination_lat,
          destination_lng: input.destination_lng,
          distance_km: input.distance_km,
          duration_minutes: input.duration_minutes,
          fuel_cost: input.fuel_cost,
          toll_cost: input.toll_cost,
          driver_cost: input.driver_cost,
          adblue_cost: input.adblue_cost,
          structure_cost: input.structure_cost,
          total_cost: input.total_cost,
          revenue: input.revenue,
          profit: input.profit,
          profit_margin: input.profit_margin,
          trip_date: input.trip_date,
          status: input.status,
          notes: input.notes,
          stops: input.stops as Json,
          vehicle_data: input.vehicle_data as Json,
          driver_ids: input.driver_ids,
        })
        .select()
        .single();

      if (error) throw error;

      const newTrip: LocalTrip = {
        id: data.id,
        client_id: data.client_id,
        origin_address: data.origin_address,
        destination_address: data.destination_address,
        origin_lat: data.origin_lat,
        origin_lng: data.origin_lng,
        destination_lat: data.destination_lat,
        destination_lng: data.destination_lng,
        distance_km: data.distance_km,
        duration_minutes: data.duration_minutes,
        fuel_cost: data.fuel_cost,
        toll_cost: data.toll_cost,
        driver_cost: data.driver_cost,
        adblue_cost: data.adblue_cost,
        structure_cost: data.structure_cost,
        total_cost: data.total_cost,
        revenue: data.revenue,
        profit: data.profit,
        profit_margin: data.profit_margin,
        trip_date: data.trip_date,
        status: data.status,
        notes: data.notes,
        stops: data.stops,
        vehicle_data: data.vehicle_data,
        driver_ids: data.driver_ids,
        created_at: data.created_at,
        updated_at: data.updated_at,
      };

      setTrips(prev => [newTrip, ...prev]);
      tripsRef.current = [newTrip, ...tripsRef.current];
      toast.success(t("Trajet enregistré"));
      return newTrip;
    } catch (error) {
      console.error('Error creating trip:', error);
      toast.error(t("Erreur lors de l'enregistrement"));
      return null;
    }
  }, [authUserId, licenseId, contextLoading]);

  const updateTrip = useCallback(async (id: string, updates: Partial<LocalTrip>): Promise<boolean> => {
    try {
      const dbUpdates: TablesUpdate<'trips'> = { ...(updates as TablesUpdate<'trips'>), updated_at: new Date().toISOString() };
      if (updates.stops) dbUpdates.stops = updates.stops as Json;
      if (updates.vehicle_data) dbUpdates.vehicle_data = updates.vehicle_data as Json;

      const { error } = await supabase
        .from('trips')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;

      setTrips(prev => prev.map(tt => 
        tt.id === id ? { ...tt, ...updates, updated_at: new Date().toISOString() } : tt
      ));
      toast.success(t("Trajet mis à jour"));
      return true;
    } catch (error) {
      console.error('Error updating trip:', error);
      toast.error(t("Erreur lors de la mise à jour"));
      return false;
    }
  }, []);

  const deleteTrip = useCallback(async (id: string): Promise<boolean> => {
    try {
      const { error } = await supabase.from('trips').delete().eq('id', id);

      if (error) throw error;

      setTrips(prev => prev.filter(tt => tt.id !== id));
      toast.success(t("Trajet supprimé"));
      return true;
    } catch (error) {
      console.error('Error deleting trip:', error);
      toast.error(t("Erreur lors de la suppression"));
      return false;
    }
  }, []);

  const getTripsByClient = useCallback((clientId: string): LocalTrip[] => {
    return trips.filter(tt => tt.client_id === clientId);
  }, [trips]);

  // Setup realtime subscription for company-level sync
  useEffect(() => {
    if (!licenseId) return;

    channelRef.current = supabase
      .channel(uniqueChannelName(`trips_${licenseId}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'trips',
          filter: `license_id=eq.${licenseId}`,
        },
        (payload) => {
          console.log('[Realtime] trips change:', payload.eventType);
          
          if (payload.eventType === 'INSERT') {
            const tt = payload.new;
            const newTrip: LocalTrip = {
              id: tt.id,
              client_id: tt.client_id,
              origin_address: tt.origin_address,
              destination_address: tt.destination_address,
              origin_lat: tt.origin_lat,
              origin_lng: tt.origin_lng,
              destination_lat: tt.destination_lat,
              destination_lng: tt.destination_lng,
              distance_km: tt.distance_km,
              duration_minutes: tt.duration_minutes,
              fuel_cost: tt.fuel_cost,
              toll_cost: tt.toll_cost,
              driver_cost: tt.driver_cost,
              adblue_cost: tt.adblue_cost,
              structure_cost: tt.structure_cost,
              total_cost: tt.total_cost,
              revenue: tt.revenue,
              profit: tt.profit,
              profit_margin: tt.profit_margin,
              trip_date: tt.trip_date,
              status: tt.status,
              notes: tt.notes,
              stops: tt.stops,
              vehicle_data: tt.vehicle_data,
              driver_ids: tt.driver_ids,
              created_at: tt.created_at,
              updated_at: tt.updated_at,
            };
            setTrips(prev => {
              if (prev.find(trip => trip.id === newTrip.id)) return prev;
              const updated = [newTrip, ...prev];
              tripsRef.current = updated;
              return updated;
            });
          } else if (payload.eventType === 'UPDATE') {
            const tt = payload.new;
            const updatedTrip: LocalTrip = {
              id: tt.id,
              client_id: tt.client_id,
              origin_address: tt.origin_address,
              destination_address: tt.destination_address,
              origin_lat: tt.origin_lat,
              origin_lng: tt.origin_lng,
              destination_lat: tt.destination_lat,
              destination_lng: tt.destination_lng,
              distance_km: tt.distance_km,
              duration_minutes: tt.duration_minutes,
              fuel_cost: tt.fuel_cost,
              toll_cost: tt.toll_cost,
              driver_cost: tt.driver_cost,
              adblue_cost: tt.adblue_cost,
              structure_cost: tt.structure_cost,
              total_cost: tt.total_cost,
              revenue: tt.revenue,
              profit: tt.profit,
              profit_margin: tt.profit_margin,
              trip_date: tt.trip_date,
              status: tt.status,
              notes: tt.notes,
              stops: tt.stops,
              vehicle_data: tt.vehicle_data,
              driver_ids: tt.driver_ids,
              created_at: tt.created_at,
              updated_at: tt.updated_at,
            };
            setTrips(prev => {
              const updated = prev.map(trip => trip.id === updatedTrip.id ? updatedTrip : trip);
              tripsRef.current = updated;
              return updated;
            });
          } else if (payload.eventType === 'DELETE') {
            const deletedId = payload.old.id;
            setTrips(prev => {
              const updated = prev.filter(trip => trip.id !== deletedId);
              tripsRef.current = updated;
              return updated;
            });
          }
        }
      )
      .subscribe((status) => {
        console.log('[Realtime] trips subscription:', status);
        // Reconcile on subscribe
        if (status === 'SUBSCRIBED') {
          void fetchTripsRef.current?.();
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
  useCompanySyncRefetch(licenseId, 'trips', fetchTrips, { skipUserId: authUserId });

  // Initial fetch
  useEffect(() => {
    if (authUserId) {
      fetchTrips();
    }
  }, [authUserId, fetchTrips]);

  return {
    trips,
    loading,
    fetchTrips,
    createTrip,
    updateTrip,
    deleteTrip,
    getTripsByClient,
  };
}
