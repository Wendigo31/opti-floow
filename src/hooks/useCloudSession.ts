import { uniqueChannelName } from '@/lib/realtimeChannel';
import { asJson, asRow } from '@/lib/json';
import { asError } from '@/lib/errors';
import { useState, useEffect, useCallback, useRef } from 'react';
import { setVisibleInterval } from '@/lib/visibleInterval';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { VehicleParams, TripCalculation, AppSettings } from '@/types';
import { t } from '@/lib/i18n';

// Auto-save interval: 60 seconds
const AUTO_SAVE_INTERVAL = 60_000;

interface CloudSession {
  id: string;
  user_id: string;
  license_id: string;
  vehicle_params: VehicleParams;
  trip_params: TripCalculation;
  app_settings: AppSettings;
  selected_driver_ids: string[];
  last_saved_at: string;
  created_at: string;
  updated_at: string;
}

interface UseCloudSessionOptions {
  vehicle: VehicleParams;
  trip: TripCalculation;
  settings: AppSettings;
  selectedDriverIds: string[];
  onSessionLoaded?: (session: {
    vehicle: VehicleParams;
    trip: TripCalculation;
    settings: AppSettings;
    selectedDriverIds: string[];
  }) => void;
}

// Helper to bypass TypeScript until types are regenerated
const getSessionsTable = () => {
  return supabase.from('user_sessions');
};

/**
 * Hook to manage cloud session auto-save every 60 seconds.
 * Each user has a unique session linked to their user_id and license_id.
 */
export function useCloudSession({
  vehicle,
  trip,
  settings,
  selectedDriverIds,
  onSessionLoaded,
}: UseCloudSessionOptions) {
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const userIdRef = useRef<string | null>(null);
  const licenseIdRef = useRef<string | null>(null);
  const autoSaveIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSavedFingerprintRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const hasLoadedRef = useRef(false);
  const onSessionLoadedRef = useRef(onSessionLoaded);

  // Keep callback ref updated
  useEffect(() => {
    onSessionLoadedRef.current = onSessionLoaded;
  }, [onSessionLoaded]);

  // Fetch or create session for current user
  const loadSession = useCallback(async () => {
    if (hasLoadedRef.current) return;

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !isMountedRef.current) {
        setIsLoading(false);
        return;
      }

      userIdRef.current = user.id;

      // Get user's license_id
      const { data: companyUser } = await supabase
        .from('company_users')
        .select('license_id')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (!companyUser?.license_id || !isMountedRef.current) {
        setIsLoading(false);
        return;
      }

      licenseIdRef.current = companyUser.license_id;

      // Try to load existing session
      const { data: existingSession, error: fetchError } = await getSessionsTable()
        .select('*')
        .eq('user_id', user.id)
        .eq('license_id', companyUser.license_id)
        .maybeSingle();

      if (fetchError) {
        console.error('[CloudSession] Fetch error:', fetchError);
        setError(fetchError.message);
        setIsLoading(false);
        return;
      }

      if (existingSession && isMountedRef.current) {
        const session = asRow<CloudSession>(existingSession);
        setSessionId(session.id);
        setLastSavedAt(new Date(session.last_saved_at));
        hasLoadedRef.current = true;

        // Call the callback to restore state
        if (onSessionLoadedRef.current) {
          onSessionLoadedRef.current({
            vehicle: session.vehicle_params as VehicleParams,
            trip: session.trip_params as TripCalculation,
            settings: session.app_settings as AppSettings,
            selectedDriverIds: session.selected_driver_ids || [],
          });
        }

        console.log('[CloudSession] Session loaded from cloud');
      } else {
        console.log('[CloudSession] No existing session, will create on first save');
        hasLoadedRef.current = true;
      }
    } catch (caught) {
      const err = asError(caught);
      console.error('[CloudSession] Load error:', err);
      setError(err.message);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  // Save current state to cloud
  const saveSession = useCallback(async () => {
    if (!userIdRef.current || !licenseIdRef.current || !isMountedRef.current) {
      return false;
    }

    // Rien n'a changé depuis la dernière sauvegarde : pas d'écriture (chaque écriture coûte des crédits).
    const fingerprint = JSON.stringify([vehicle, trip, settings, selectedDriverIds]);
    if (sessionId && fingerprint === lastSavedFingerprintRef.current) return true;

    setIsSaving(true);

    try {
      const sessionData = {
        user_id: userIdRef.current,
        license_id: licenseIdRef.current,
        vehicle_params: asJson(vehicle),
        trip_params: asJson(trip),
        app_settings: asJson(settings),
        selected_driver_ids: selectedDriverIds,
        last_saved_at: new Date().toISOString(),
      };

      let result;

      if (sessionId) {
        // Update existing session
        result = await getSessionsTable()
          .update(sessionData)
          .eq('id', sessionId)
          .select()
          .single();
      } else {
        // Create new session (upsert)
        result = await getSessionsTable()
          .upsert(sessionData, {
            onConflict: 'user_id,license_id',
          })
          .select()
          .single();
      }

      if (result.error) {
        throw result.error;
      }

      if (result.data && isMountedRef.current) {
        const session = result.data as CloudSession;
        setSessionId(session.id);
        setLastSavedAt(new Date(session.last_saved_at));
        lastSavedFingerprintRef.current = fingerprint;
      }

      return true;
    } catch (caught) {
      const err = asError(caught);
      console.error('[CloudSession] Save error:', err);
      if (isMountedRef.current) {
        setError(err.message);
      }
      return false;
    } finally {
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  }, [vehicle, trip, settings, selectedDriverIds, sessionId]);

  // Force save with toast feedback
  const forceSave = useCallback(async () => {
    const success = await saveSession();
    if (success) {
      toast.success(t("Session sauvegardée"));
    } else {
      toast.error(t("Erreur de sauvegarde"));
    }
    return success;
  }, [saveSession]);

  // Initial load
  useEffect(() => {
    isMountedRef.current = true;
    loadSession();

    return () => {
      isMountedRef.current = false;
    };
  }, [loadSession]);

  // Setup auto-save every 60 seconds
  useEffect(() => {
    if (!hasLoadedRef.current) return;

    // Clear existing interval
    if (autoSaveIntervalRef.current) {
      clearInterval(autoSaveIntervalRef.current);
    }

    // Setup new interval
    const stopAutoSave = setVisibleInterval(() => {
      void saveSession();
    }, AUTO_SAVE_INTERVAL);

    return () => {
      stopAutoSave();
    };
  }, [saveSession]);

  // Save on auth state change (before logout)
  // Use a debounce to avoid rapid re-loads during auth state transitions
  useEffect(() => {
    let debounceTimeout: ReturnType<typeof setTimeout> | null = null;
    
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event) => {
      if (event === 'SIGNED_OUT') {
        // Clear refs
        userIdRef.current = null;
        licenseIdRef.current = null;
        hasLoadedRef.current = false;
        setSessionId(null);
        setLastSavedAt(null);
      } else if (event === 'SIGNED_IN') {
        // Always reset and reload for new user
        userIdRef.current = null;
        licenseIdRef.current = null;
        hasLoadedRef.current = false;
        setSessionId(null);
        setLastSavedAt(null);
        
        // Debounce to avoid multiple rapid calls during re-validation cycles
        if (debounceTimeout) {
          clearTimeout(debounceTimeout);
        }
        debounceTimeout = setTimeout(() => {
          loadSession();
        }, 500);
      }
    });

    return () => {
      subscription.unsubscribe();
      if (debounceTimeout) {
        clearTimeout(debounceTimeout);
      }
    };
  }, [loadSession]);

  // Subscribe to realtime updates for cross-device sync
  useEffect(() => {
    if (!userIdRef.current || !licenseIdRef.current) return;

    const channel = supabase
      .channel(uniqueChannelName(`user_session_${userIdRef.current}`))
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_sessions',
          filter: `user_id=eq.${userIdRef.current}`,
        },
        (payload) => {
          // Only sync if update came from another device
          const newSession = payload.new as CloudSession;
          if (newSession && new Date(newSession.last_saved_at) > (lastSavedAt || new Date(0))) {
            console.log('[CloudSession] Received update from another device');
            setLastSavedAt(new Date(newSession.last_saved_at));
            
            if (onSessionLoadedRef.current) {
              onSessionLoadedRef.current({
                vehicle: newSession.vehicle_params as VehicleParams,
                trip: newSession.trip_params as TripCalculation,
                settings: newSession.app_settings as AppSettings,
                selectedDriverIds: newSession.selected_driver_ids || [],
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [lastSavedAt]);

  return {
    isLoading,
    isSaving,
    lastSavedAt,
    error,
    saveSession,
    forceSave,
    refresh: loadSession,
  };
}
