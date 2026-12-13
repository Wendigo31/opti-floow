import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { signInWithPassword, myCompanies, type MyCompany } from '@/lib/accounts';
import type { LicenseFeatures } from '@/types/features';
import { setVisibleInterval } from '@/lib/visibleInterval';
import { t } from '@/lib/i18n';

// Flag to prevent re-validation loops
let isRevalidating = false;

/** Single all-inclusive plan. Legacy values (start/pro/enterprise) are normalized to 'optiflow'. */
export type PlanType = 'optiflow';
export const SINGLE_PLAN: PlanType = 'optiflow';
export function normalizePlanType(_value?: unknown): PlanType {
  return SINGLE_PLAN;
}

// User-specific feature override
interface UserFeatureOverride {
  feature_key: string;
  enabled: boolean;
}

interface LicenseData {
  /** Identifiant de la société (company_identifier). L'ancien code de licence est retiré (13/12/2026). */
  code: string;
  email: string;
  activatedAt: string;
  planType: PlanType;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  siren?: string;
  companyStatus?: string;
  employeeCount?: number;
  address?: string;
  city?: string;
  postalCode?: string;
  // Admin-defined limits
  maxDrivers?: number | null;
  maxClients?: number | null;
  maxDailyCharges?: number | null;
  maxMonthlyCharges?: number | null;
  maxYearlyCharges?: number | null;
  // Custom features from admin
  customFeatures?: Partial<LicenseFeatures> | null;
  // User-specific feature overrides
  userFeatureOverrides?: UserFeatureOverride[] | null;
  // Visibility settings
  showUserInfo?: boolean;
  showCompanyInfo?: boolean;
  showAddressInfo?: boolean;
  showLicenseInfo?: boolean;
  // Company user info
  companyUserId?: string | null;
  // User role in the company
  userRole?: string | null;
  /** Connexion par email + mot de passe personnel (et non par identifiant société). */
  authMode?: 'password' | 'code';
  /** Mot de passe provisoire à remplacer avant d'accéder au logiciel. */
  mustChangePassword?: boolean;
  /** Forfait de la société : start (Essentiel), pro, enterprise (Entreprise). */
  planName?: string | null;
  /** Contenu de chaque forfait (OptiCentral) : dit quel forfait inclut une option bloquée. */
  planFeatures?: Record<string, Record<string, unknown>> | null;
}
// Cached license with offline support
interface CachedLicense {
  data: LicenseData;
  lastValidated: string;
  expiresAt: string; // Allow offline usage for 30 days
}

interface UseLicenseReturn {
  isLicensed: boolean;
  isLoading: boolean;
  licenseData: LicenseData | null;
  planType: PlanType;
  validateLicense: (code: string, email: string, slug?: string | null) => Promise<{ success: boolean; error?: string }>;
  /** Connexion email (ou identifiant) + mot de passe, identique dans les 3 logiciels. */
  loginWithPassword: (login: string, password: string) => Promise<{ success: boolean; error?: string }>;
  /** Après le choix du mot de passe personnel. */
  markPasswordChanged: () => void;
  clearLicense: () => void;
  refreshLicense: () => Promise<{ success: boolean; error?: string }>;
  hasFeature: (feature: FeatureKey) => boolean;
  getFeatureValue: <K extends keyof LicenseFeatures>(key: K) => LicenseFeatures[K] | undefined;
  isOffline: boolean;
}

// Define which features are available for each plan
// Synchronized with src/types/pricing.ts PRICING_PLANS
export type FeatureKey = 
  | 'basic_calculator'
  | 'itinerary_planning'
  | 'dashboard_basic'
  | 'dashboard_analytics'
  | 'forecast'
  | 'trip_history'
  | 'multi_drivers'
  | 'cost_analysis'
  | 'cost_analysis_basic'
  | 'margin_alerts'
  | 'dynamic_charts'
  | 'pdf_export_basic'
  | 'pdf_export_pro'
  | 'excel_export'
  | 'monthly_tracking'
  | 'auto_pricing'
  | 'auto_pricing_basic'
  | 'saved_tours'
  | 'ai_optimization'
  | 'ai_pdf_analysis'
  | 'multi_agency'
  | 'tms_erp_integration'
  | 'multi_users'
  | 'unlimited_vehicles'
  | 'client_analysis'
  | 'client_analysis_basic'
  | 'smart_quotes'
  | 'fleet_management'
  | 'fleet_basic'
  // Company/User management features
  | 'company_invite_members'
  | 'company_remove_members'
  | 'company_change_roles'
  | 'company_view_activity'
  | 'company_manage_settings'
  | 'company_data_sharing'
  | 'realtime_notifications'
  // Navigation/Pages features
  | 'page_dashboard'
  | 'page_calculator'
  | 'page_itinerary'
  | 'page_tours'
  | 'page_clients'
  | 'page_vehicles'
  | 'page_drivers'
  | 'page_charges'
  | 'page_forecast'
  | 'page_trip_history'
  | 'page_ai_analysis'
  | 'page_toxic_clients'
  | 'page_vehicle_reports'
  | 'page_team'
  | 'page_settings'
  // UI Component features - Buttons
  | 'btn_export_pdf'
  | 'btn_export_excel'
  | 'btn_save_tour'
  | 'btn_load_tour'
  | 'btn_ai_optimize'
  | 'btn_map_preview'
  | 'btn_contact_support'
  // UI Component features - Add/Create buttons
  | 'btn_add_client'
  | 'btn_add_vehicle'
  | 'btn_add_driver'
  | 'btn_add_charge'
  | 'btn_add_trailer'
  | 'btn_add_trip'
  | 'btn_add_quote'
  // UI Component features - Edit/Delete buttons
  | 'btn_edit_client'
  | 'btn_delete_client'
  | 'btn_edit_vehicle'
  | 'btn_delete_vehicle'
  | 'btn_edit_driver'
  | 'btn_delete_driver'
  | 'btn_edit_charge'
  | 'btn_delete_charge'
  // UI Component features - Sections
  | 'section_cost_breakdown'
  | 'section_margin_alerts'
  | 'section_charts'
  | 'section_client_stats'
  | 'section_vehicle_stats'
  | 'section_driver_stats';

// SYNCHRONIZED WITH: shared.ts PLAN_DEFAULTS, src/types/features.ts PLAN_DEFAULTS,
// src/hooks/usePlanLimits.ts, PricingSection.tsx
// This is the CLIENT-SIDE fallback when customFeatures from server are not available.
const PLAN_FEATURES: Record<PlanType, FeatureKey[]> = {
  optiflow: [
    // All PRO features
    'basic_calculator',
    'dashboard_basic',
    'cost_analysis_basic',
    'fleet_basic',
    'itinerary_planning',
    'saved_tours',
    'auto_pricing_basic',
    'btn_save_tour',
    'btn_load_tour',
    'btn_add_client',
    'btn_add_vehicle',
    'btn_add_driver',
    'btn_add_charge',
    'btn_add_trailer',
    'btn_edit_client',
    'btn_delete_client',
    'btn_edit_vehicle',
    'btn_delete_vehicle',
    'btn_edit_driver',
    'btn_delete_driver',
    'btn_edit_charge',
    'btn_delete_charge',
    'section_client_stats',
    'section_vehicle_stats',
    'section_driver_stats',
    'dashboard_analytics',
    'trip_history',
    'multi_drivers',
    'cost_analysis',
    'margin_alerts',
    'dynamic_charts',
    'pdf_export_pro',
    'excel_export',
    'monthly_tracking',
    'auto_pricing',
    'client_analysis_basic',
    'client_analysis',
    'fleet_management',
    'ai_optimization',
    'ai_pdf_analysis',
    'company_invite_members',
    'company_remove_members',
    'company_view_activity',
    'company_manage_settings',
    'company_data_sharing',
    'realtime_notifications',
    'btn_export_pdf',
    'btn_export_excel',
    'btn_map_preview',
    'btn_contact_support',
    'section_cost_breakdown',
    'section_margin_alerts',
    'section_charts',
    'btn_add_trip',
    'btn_add_quote',
    // ENTERPRISE exclusive features
    'forecast',
    'smart_quotes',
    'multi_agency',
    'tms_erp_integration',
    'multi_users',
    'unlimited_vehicles',
    'company_change_roles',
    // Navigation/Pages - ENTERPRISE (all)
    'page_dashboard',
    'page_calculator',
    'page_itinerary',
    'page_tours',
    'page_clients',
    'page_vehicles',
    'page_drivers',
    'page_charges',
    'page_forecast',
    'page_trip_history',
    'page_ai_analysis',
    'page_toxic_clients',
    'page_vehicle_reports',
    'page_team',
    'page_settings',
    // UI Components - ENTERPRISE (all)
    'btn_ai_optimize',
  ],
};

const LICENSE_STORAGE_KEY = 'optiflow-license';
const LICENSE_CACHE_KEY = 'optiflow-license-cache';
const OFFLINE_VALIDITY_DAYS = 30;
const CHECK_THROTTLE_MS = 2 * 60 * 1000; // Skip server check if validated < 2 minutes ago

// Custom event to keep multiple useLicense() instances in sync (same tab)
const LICENSE_EVENT = 'optiflow:license-updated';

declare global {
  interface WindowEventMap {
    'optiflow:license-updated': CustomEvent<LicenseData | null>;
  }
}

// Check if we're online
const checkOnline = (): boolean => {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
};

const safeReadStoredLicense = (): LicenseData | null => {
  try {
    if (typeof window === 'undefined') return null;
    const stored = localStorage.getItem(LICENSE_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as LicenseData) : null;
  } catch {
    return null;
  }
};

// Synchronisation avec la base (forfait et options décidés dans OptiCentral) : une seule
// à la fois pour toutes les instances du hook, au plus une par minute.
let lastServerSync = 0;
let serverSyncRunning = false;
type FlowPayload = {
  license: Record<string, unknown>;
  features: Partial<LicenseFeatures>;
  plans?: Record<string, Record<string, unknown>>;
  company_user: { id: string; role: string; email: string; must_change_password: boolean };
  overrides: UserFeatureOverride[];
};

async function fetchFlowPayload(licenseId: string): Promise<FlowPayload | null> {
  const { data, error } = await (supabase as unknown as {
    rpc: (f: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
  }).rpc('flow_license_payload', { p_license_id: licenseId });
  return error || !data ? null : (data as FlowPayload);
}

const broadcastLicenseUpdate = (data: LicenseData | null) => {
  try {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent<LicenseData | null>(LICENSE_EVENT, { detail: data }));
  } catch {
    // noop
  }
};

export function useLicense(): UseLicenseReturn {
  // Initialize from localStorage to avoid "Start" flicker and ensure consistency on first render
  const [licenseData, setLicenseData] = useState<LicenseData | null>(() => safeReadStoredLicense());
  const [isLicensed, setIsLicensed] = useState(() => !!safeReadStoredLicense());
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(!checkOnline());

  // Keep all hook instances in sync (same tab)
  useEffect(() => {
    const handler = (evt: CustomEvent<LicenseData | null>) => {
      setLicenseData(evt.detail);
      setIsLicensed(!!evt.detail);
    };

    window.addEventListener(LICENSE_EVENT, handler);
    return () => window.removeEventListener(LICENSE_EVENT, handler);
  }, []);

  // Note: We no longer use a storage event listener here to avoid sync loops.
  // Cross-tab sync is now handled via Supabase Realtime on company_config table.

  // Listen for online/offline events
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Check stored license on mount with offline support
  useEffect(() => {
    const checkStoredLicense = async () => {
      try {
        const stored = localStorage.getItem(LICENSE_STORAGE_KEY);
        const cached = localStorage.getItem(LICENSE_CACHE_KEY);
        
        if (!stored && !cached) {
          setIsLoading(false);
          return;
        }

        const data: LicenseData | null = stored ? JSON.parse(stored) : null;
        const cachedLicense: CachedLicense | null = cached ? JSON.parse(cached) : null;

        // If offline, use cached license if valid
        if (!checkOnline()) {
          console.log('Offline mode detected, checking cached license...');
          if (cachedLicense) {
            const expiresAt = new Date(cachedLicense.expiresAt);
            if (expiresAt > new Date()) {
              console.log('Using cached license (offline mode)');
              setLicenseData(cachedLicense.data);
              setIsLicensed(true);
              broadcastLicenseUpdate(cachedLicense.data);
              setIsLoading(false);
              return;
            } else {
              console.log('Cached license expired');
            }
          }
          // No valid cache, but offline - keep whatever we have
          if (data) {
            setLicenseData(data);
            setIsLicensed(true);
            broadcastLicenseUpdate(data);
          }
          setIsLoading(false);
          return;
        }

        // Online: verify with server
        if (data) {
          try {
            // Ensure the authenticated user (if any) matches the stored license email.
            // This fixes cases where an admin "connexion en tant que" only updates localStorage
            // but the in-memory/auth session still points to a previous user.
            const { data: authData, error: authUserError } = await supabase.auth.getUser();
            if (authUserError) {
              console.warn('[useLicense] Unable to read current auth user:', authUserError);
            }

            const authEmail = authData?.user?.email?.toLowerCase() ?? null;
            const storedEmail = data.email?.toLowerCase() ?? null;

            // Only re-validate when BOTH emails exist but DIFFER (admin "connexion en tant que" scenario).
            // If authEmail is null/undefined it's likely a transient state (token refresh, slow network)
            // — do NOT sign out in that case to avoid disconnecting the user mid-session.
            if (authEmail && storedEmail && authEmail !== storedEmail && !isRevalidating) {
              console.log('[useLicense] Auth user mismatch, re-validating to set correct session', {
                authEmail,
                storedEmail,
              });

              // Set the flag to prevent re-entry
              isRevalidating = true;

              // Make sure we start from a clean auth state
              try {
                await supabase.auth.signOut();
              } catch (e) {
                console.warn('[useLicense] signOut before re-validation failed (continuing):', e);
              }

              try {
                const { data: validateResponse, error: validateError } = await supabase.functions.invoke('validate-license', {
                  body: { companyIdentifier: data.code, email: data.email, action: 'validate' },
                });

                if (validateError) {
                  console.error('[useLicense] Re-validation error:', validateError);
                  // We can't safely continue with a mismatched user; force a fresh login.
                  localStorage.removeItem(LICENSE_STORAGE_KEY);
                  localStorage.removeItem(LICENSE_CACHE_KEY);
                  setIsLicensed(false);
                  setIsLoading(false);
                  isRevalidating = false;
                  return;
                }

                if (!validateResponse?.success) {
                  console.error('[useLicense] Re-validation failed:', validateResponse?.error);
                  localStorage.removeItem(LICENSE_STORAGE_KEY);
                  localStorage.removeItem(LICENSE_CACHE_KEY);
                  setIsLicensed(false);
                  setIsLoading(false);
                  isRevalidating = false;
                  return;
                }

                // If we received an auth session, set it in the client
                if (validateResponse.session) {
                  console.log('[useLicense] Setting Supabase auth session');
                  const { error: sessionError } = await supabase.auth.setSession({
                    access_token: validateResponse.session.access_token,
                    refresh_token: validateResponse.session.refresh_token,
                  });
                  if (sessionError) {
                    console.error('[useLicense] Failed to set auth session after re-validation:', sessionError);
                  } else {
                    console.log('[useLicense] Auth session set successfully');
                  }
                }

                // Persist the fresh license payload (same logic as validateLicense())
                const licenseDataToStore: LicenseData = {
                  code: validateResponse.licenseData.code || data.code,
                  email: validateResponse.licenseData.email || data.email,
                  activatedAt: validateResponse.licenseData.activatedAt,
                  planType: SINGLE_PLAN,
                  firstName: validateResponse.licenseData.firstName || undefined,
                  lastName: validateResponse.licenseData.lastName || undefined,
                  companyName: validateResponse.licenseData.companyName || undefined,
                  planName: validateResponse.licenseData.planName ?? null,
                  siren: validateResponse.licenseData.siren || undefined,
                  companyStatus: validateResponse.licenseData.companyStatus || undefined,
                  employeeCount: validateResponse.licenseData.employeeCount || undefined,
                  address: validateResponse.licenseData.address || undefined,
                  city: validateResponse.licenseData.city || undefined,
                  postalCode: validateResponse.licenseData.postalCode || undefined,
                  maxDrivers: validateResponse.licenseData.maxDrivers ?? null,
                  maxClients: validateResponse.licenseData.maxClients ?? null,
                  maxDailyCharges: validateResponse.licenseData.maxDailyCharges ?? null,
                  maxMonthlyCharges: validateResponse.licenseData.maxMonthlyCharges ?? null,
                  maxYearlyCharges: validateResponse.licenseData.maxYearlyCharges ?? null,
                  customFeatures: validateResponse.customFeatures || null,
                  userFeatureOverrides: validateResponse.userFeatureOverrides || null,
                  showUserInfo: validateResponse.licenseData.showUserInfo ?? true,
                  showCompanyInfo: validateResponse.licenseData.showCompanyInfo ?? true,
                  showAddressInfo: validateResponse.licenseData.showAddressInfo ?? true,
                  showLicenseInfo: validateResponse.licenseData.showLicenseInfo ?? true,
                  companyUserId: validateResponse.companyUserId || null,
                  userRole: validateResponse.userRole || null,
                };

                localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenseDataToStore));

                const now = new Date();
                const expiresAt = new Date(now.getTime() + OFFLINE_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
                const newCache: CachedLicense = {
                  data: licenseDataToStore,
                  lastValidated: now.toISOString(),
                  expiresAt: expiresAt.toISOString(),
                };
                localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(newCache));

                setLicenseData(licenseDataToStore);
                setIsLicensed(true);
                broadcastLicenseUpdate(licenseDataToStore);
                setIsLoading(false);
                
                // Clear the flag after a delay to allow auth state to propagate
                setTimeout(() => {
                  isRevalidating = false;
                }, 2000);
                
                return;
              } catch (err) {
                console.error('[useLicense] Re-validation exception:', err);
                isRevalidating = false;
                setIsLoading(false);
                return;
              }
            } else if (isRevalidating) {
              // Skip re-validation, just use stored data
              console.log('[useLicense] Skipping re-validation (already in progress)');
              setLicenseData(data);
              setIsLicensed(true);
              broadcastLicenseUpdate(data);
            }

            // Only proceed with check if not in re-validation
            if (!isRevalidating) {
              // Skip server check if we validated recently (< 2 minutes ago) — rely on cache
              if (cachedLicense) {
                const lastValidatedDate = new Date(cachedLicense.lastValidated);
                if (Date.now() - lastValidatedDate.getTime() < CHECK_THROTTLE_MS) {
                  console.log('[useLicense] Using cached license (validated recently)');
                  setLicenseData(cachedLicense.data);
                  setIsLicensed(true);
                  broadcastLicenseUpdate(cachedLicense.data);
                  setIsLoading(false);
                  return;
                }
              }

              const { data: checkResponse, error: checkError } = await supabase.functions.invoke('validate-license', {
                body: { companyIdentifier: data.code, email: data.email, action: 'check' },
              });

              if (checkError) {
                console.error('License check error:', checkError);
                // Network error - fall back to cache
                if (cachedLicense) {
                  const expiresAt = new Date(cachedLicense.expiresAt);
                  if (expiresAt > new Date()) {
                    console.log('Server error, using cached license');
                    setLicenseData(cachedLicense.data);
                    setIsLicensed(true);
                    broadcastLicenseUpdate(cachedLicense.data);
                  }
                }
                // Serveur injoignable : on ne garde que la licence déjà vérifiée et encore valide
                // (le cache ci-dessus), jamais la seule valeur stockée sur l'appareil.
                if (!cachedLicense || new Date(cachedLicense.expiresAt) <= new Date()) {
                  setIsLicensed(false);
                }
              } else if (checkResponse?.valid) {
                // Update license data with fresh info from edge function
                // IMPORTANT: Keep existing planType if server doesn't return one
                const updatedData: LicenseData = {
                  ...data,
                  planType: SINGLE_PLAN,
                  firstName: checkResponse.licenseData?.firstName || undefined,
                  lastName: checkResponse.licenseData?.lastName || undefined,
                  companyName: checkResponse.licenseData?.companyName || undefined,
                  planName: checkResponse.licenseData?.planName ?? data.planName ?? null,
                  siren: checkResponse.licenseData?.siren || undefined,
                  companyStatus: checkResponse.licenseData?.companyStatus || undefined,
                  employeeCount: checkResponse.licenseData?.employeeCount || undefined,
                  address: checkResponse.licenseData?.address || undefined,
                  city: checkResponse.licenseData?.city || undefined,
                  postalCode: checkResponse.licenseData?.postalCode || undefined,
                  // Admin-defined limits
                  maxDrivers: checkResponse.licenseData?.maxDrivers ?? null,
                  maxClients: checkResponse.licenseData?.maxClients ?? null,
                  maxDailyCharges: checkResponse.licenseData?.maxDailyCharges ?? null,
                  maxMonthlyCharges: checkResponse.licenseData?.maxMonthlyCharges ?? null,
                  maxYearlyCharges: checkResponse.licenseData?.maxYearlyCharges ?? null,
                  // Custom features from admin
                  customFeatures: checkResponse.customFeatures || null,
                  // User-specific feature overrides
                  userFeatureOverrides: checkResponse.userFeatureOverrides || null,
                  // Visibility settings
                  showUserInfo: checkResponse.licenseData?.showUserInfo ?? true,
                  showCompanyInfo: checkResponse.licenseData?.showCompanyInfo ?? true,
                  showAddressInfo: checkResponse.licenseData?.showAddressInfo ?? true,
                  showLicenseInfo: checkResponse.licenseData?.showLicenseInfo ?? true,
                  companyUserId: checkResponse.companyUserId || data.companyUserId || null,
                  userRole: checkResponse.userRole || data.userRole || null,
                };
                
                // Update storage and cache
                localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(updatedData));
                
                // Update cache with new expiry
                const now = new Date();
                const expiresAt = new Date(now.getTime() + OFFLINE_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
                const newCache: CachedLicense = {
                  data: updatedData,
                  lastValidated: now.toISOString(),
                  expiresAt: expiresAt.toISOString(),
                };
                localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(newCache));
                
                setLicenseData(updatedData);
                setIsLicensed(true);
                broadcastLicenseUpdate(updatedData);
              } else {
                // Server says license is invalid — but if we have a valid cache, don't
                // disconnect immediately. This protects against transient server errors,
                // edge function timeouts, or race conditions during heavy operations.
                const errorMsg = checkResponse?.error || '';
                console.warn('[useLicense] Check returned valid=false', { error: errorMsg });

                if (cachedLicense) {
                  const expiresAt = new Date(cachedLicense.expiresAt);
                  if (expiresAt > new Date()) {
                    console.warn('[useLicense] Keeping cached license despite server check failure');
                    setLicenseData(cachedLicense.data);
                    setIsLicensed(true);
                    broadcastLicenseUpdate(cachedLicense.data);
                  } else {
                    // Cache expired AND server says invalid → really disconnect
                    console.log('[useLicense] Cache expired and server says invalid — disconnecting');
                    localStorage.removeItem(LICENSE_STORAGE_KEY);
                    localStorage.removeItem(LICENSE_CACHE_KEY);
                    setIsLicensed(false);
                    setLicenseData(null);
                    broadcastLicenseUpdate(null);
                  }
                } else {
                  // No cache at all → trust the server
                  localStorage.removeItem(LICENSE_STORAGE_KEY);
                  localStorage.removeItem(LICENSE_CACHE_KEY);
                  setIsLicensed(false);
                  setLicenseData(null);
                  broadcastLicenseUpdate(null);
                }
              }
            } else {
              // isRevalidating path - we already set state above, nothing more to do
              setLicenseData(data);
              setIsLicensed(true);
              broadcastLicenseUpdate(data);
            }
          } catch (networkError) {
            console.error('Network error during license check:', networkError);
            // Fall back to cache on network error
            if (cachedLicense) {
              const expiresAt = new Date(cachedLicense.expiresAt);
              if (expiresAt > new Date()) {
                console.log('Network error, using cached license');
                setLicenseData(cachedLicense.data);
                setIsLicensed(true);
                broadcastLicenseUpdate(cachedLicense.data);
              }
            }
          }
        }
      } catch (e) {
        console.error('Error checking license:', e);
      } finally {
        setIsLoading(false);
      }
    };

    checkStoredLicense();
  }, []);

  const validateLicense = useCallback(async (code: string, email: string, slug?: string | null): Promise<{ success: boolean; error?: string }> => {
    try {
      // Lien de la société : l'identifiant est retrouvé par le serveur.
      const body = !code && slug
        ? { slug, email, action: 'validate' }
        : { companyIdentifier: code, email, action: 'validate' };
      const { data: response, error } = await supabase.functions.invoke('validate-license', { body });

      if (error) {
        console.error('License validation error:', error);
        // Try to extract error message from the response body
        // The edge function returns JSON with error field even on non-2xx responses
        try {
          const errorBody = error.context ? await error.context.json() : null;
          if (errorBody?.error) {
            return { success: false, error: errorBody.error };
          }
        } catch {
          // Ignore parsing errors
        }
        return { success: false, error: t("Erreur de connexion au serveur") };
      }

      if (!response?.success) {
        return { success: false, error: response?.error || t("Erreur de validation") };
      }

      // If we received an auth session, set it in Supabase client
      if (response.session) {
        console.log('[useLicense] Setting Supabase auth session');
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: response.session.access_token,
          refresh_token: response.session.refresh_token,
        });

        if (sessionError) {
          console.error('[useLicense] Failed to set auth session:', sessionError);
          // Continue anyway - license validation succeeded
        } else {
          console.log('[useLicense] Auth session set successfully');
        }
      }

      // Store in localStorage
      // Server MUST return planType - no fallback to 'start' here to avoid overwriting
      const licenseDataToStore: LicenseData = {
        code: response.licenseData.code || code.trim(),
        email: response.licenseData.email || email.trim().toLowerCase(),
        activatedAt: response.licenseData.activatedAt,
        planType: SINGLE_PLAN,
        firstName: response.licenseData.firstName || undefined,
        lastName: response.licenseData.lastName || undefined,
        companyName: response.licenseData.companyName || undefined,
        planName: response.licenseData.planName ?? null,
        siren: response.licenseData.siren || undefined,
        companyStatus: response.licenseData.companyStatus || undefined,
        employeeCount: response.licenseData.employeeCount || undefined,
        address: response.licenseData.address || undefined,
        city: response.licenseData.city || undefined,
        postalCode: response.licenseData.postalCode || undefined,
        // Admin-defined limits
        maxDrivers: response.licenseData.maxDrivers ?? null,
        maxClients: response.licenseData.maxClients ?? null,
        maxDailyCharges: response.licenseData.maxDailyCharges ?? null,
        maxMonthlyCharges: response.licenseData.maxMonthlyCharges ?? null,
        maxYearlyCharges: response.licenseData.maxYearlyCharges ?? null,
        // Custom features from admin
        customFeatures: response.customFeatures || null,
        // User-specific feature overrides
        userFeatureOverrides: response.userFeatureOverrides || null,
        // Visibility settings
        showUserInfo: response.licenseData.showUserInfo ?? true,
        showCompanyInfo: response.licenseData.showCompanyInfo ?? true,
        showAddressInfo: response.licenseData.showAddressInfo ?? true,
        showLicenseInfo: response.licenseData.showLicenseInfo ?? true,
        companyUserId: response.companyUserId || null,
        userRole: response.userRole || null,
      };
      
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenseDataToStore));

      // Cache for offline support
      const now = new Date();
      const expiresAt = new Date(now.getTime() + OFFLINE_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
      const newCache: CachedLicense = {
        data: licenseDataToStore,
        lastValidated: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
      };
      localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(newCache));

      setLicenseData(licenseDataToStore);
      setIsLicensed(true);
      broadcastLicenseUpdate(licenseDataToStore);

      return { success: true };
    } catch (e) {
      console.error('License validation error:', e);
      return { success: false, error: t("Erreur lors de la validation") };
    }
  }, []);

  const loginWithPassword = useCallback(async (login: string, password: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const companies = await signInWithPassword(login, password);
      return await adoptCompanies(companies);
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Connexion impossible' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Charge la licence à partir d'une session déjà ouverte (connexion par mot de passe,
  // ou session support ouverte depuis OptiCentral).
  const adoptCompanies = async (companies: MyCompany[]): Promise<{ success: boolean; error?: string }> => {
    try {
      const target = companies.find((c) => c.license_active) ?? companies[0];
      const { data, error } = await (supabase as unknown as {
        rpc: (f: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
      }).rpc('flow_license_payload', { p_license_id: target.license_id });
      if (error || !data) {
        await supabase.auth.signOut();
        return { success: false, error: error?.message || 'Licence introuvable' };
      }
      const d = data as FlowPayload;
      const lic = d.license;
      const str = (k: string) => (lic[k] == null ? undefined : String(lic[k]));
      const num = (k: string) => (lic[k] == null ? null : Number(lic[k]));
      const licenseDataToStore: LicenseData = {
        code: String(target.company_identifier ?? ''),
        email: d.company_user.email,
        activatedAt: String(lic['activatedAt']),
        planType: SINGLE_PLAN,
        firstName: str('firstName'),
        lastName: str('lastName'),
        companyName: str('companyName'),
        planName: str('planName') ?? null,
        planFeatures: d.plans ?? null,
        siren: str('siren'),
        companyStatus: str('companyStatus'),
        employeeCount: lic['employeeCount'] == null ? undefined : Number(lic['employeeCount']),
        address: str('address'),
        city: str('city'),
        postalCode: str('postalCode'),
        maxDrivers: num('maxDrivers'),
        maxClients: num('maxClients'),
        maxDailyCharges: num('maxDailyCharges'),
        maxMonthlyCharges: num('maxMonthlyCharges'),
        maxYearlyCharges: num('maxYearlyCharges'),
        customFeatures: d.features,
        userFeatureOverrides: d.overrides.length ? d.overrides : null,
        showUserInfo: lic['showUserInfo'] !== false,
        showCompanyInfo: lic['showCompanyInfo'] !== false,
        showAddressInfo: lic['showAddressInfo'] !== false,
        showLicenseInfo: lic['showLicenseInfo'] !== false,
        companyUserId: d.company_user.id,
        userRole: d.company_user.role,
        authMode: 'password',
        mustChangePassword: d.company_user.must_change_password === true,
      };
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenseDataToStore));
      const now = new Date();
      const newCache: CachedLicense = {
        data: licenseDataToStore,
        lastValidated: now.toISOString(),
        expiresAt: new Date(now.getTime() + OFFLINE_VALIDITY_DAYS * 24 * 60 * 60 * 1000).toISOString(),
      };
      localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(newCache));
      setLicenseData(licenseDataToStore);
      setIsLicensed(true);
      broadcastLicenseUpdate(licenseDataToStore);
      return { success: true };
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Connexion impossible' };
    }
  };

  // Audit final (nov. 2026) : « Ouvrir sa session » depuis OptiCentral ouvre une session
  // Supabase mais aucune licence n'était chargée — le support restait sur l'écran de
  // connexion. On adopte la session existante une fois, quand le marqueur support est là.
  const supportAdoptedRef = useRef(false);
  useEffect(() => {
    if (isLicensed || supportAdoptedRef.current) return;
    if (!localStorage.getItem('opti-support-session')) return;
    supportAdoptedRef.current = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const companies = await myCompanies().catch(() => [] as MyCompany[]);
      if (companies.length) await adoptCompanies(companies);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLicensed]);

  // Forfait, options et droits à jour sans se reconnecter : une option activée (ou retirée)
  // dans OptiCentral, ou un droit changé par la Direction, s'applique au démarrage, au
  // retour sur l'application et toutes les 3 minutes.
  useEffect(() => {
    if (!isLicensed) return;
    const sync = async (force = false) => {
      if (serverSyncRunning || (!force && Date.now() - lastServerSync < 60_000) || !checkOnline()) return;
      serverSyncRunning = true;
      try {
        const { data: s } = await supabase.auth.getSession();
        if (!s.session) return;
        const current = safeReadStoredLicense();
        if (!current) return;
        const companies = await myCompanies().catch(() => [] as MyCompany[]);
        const target = companies.find((c) => c.company_identifier === current.code) ?? companies.find((c) => c.license_active) ?? companies[0];
        if (!target) return;
        const d = await fetchFlowPayload(target.license_id);
        if (!d) return;
        lastServerSync = Date.now();
        const lic = d.license;
        const next: LicenseData = {
          ...current,
          code: target.company_identifier ?? current.code,
          planName: lic['planName'] == null ? current.planName ?? null : String(lic['planName']),
          planFeatures: d.plans ?? current.planFeatures ?? null,
          customFeatures: d.features,
          userFeatureOverrides: d.overrides.length ? d.overrides : null,
          userRole: d.company_user.role,
          companyUserId: d.company_user.id,
          maxDrivers: lic['maxDrivers'] == null ? null : Number(lic['maxDrivers']),
          maxClients: lic['maxClients'] == null ? null : Number(lic['maxClients']),
        };
        if (JSON.stringify(next) === JSON.stringify(current)) return;
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(next));
        try {
          const cached = localStorage.getItem(LICENSE_CACHE_KEY);
          if (cached) {
            const c = JSON.parse(cached) as CachedLicense;
            localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify({ ...c, data: next }));
          }
        } catch { /* cache illisible : ignoré */ }
        setLicenseData(next);
        broadcastLicenseUpdate(next);
      } catch (e) {
        console.warn('[useLicense] synchronisation du forfait impossible', e);
      } finally {
        serverSyncRunning = false;
      }
    };
    void sync();
    const onFocus = () => void sync();
    const onVisible = () => { if (document.visibilityState === 'visible') void sync(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    const stopTimer = setVisibleInterval(() => void sync(true), 10 * 60_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
      stopTimer();
    };
  }, [isLicensed]);

  const markPasswordChanged = useCallback(() => {
    setLicenseData((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mustChangePassword: false };
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(next));
      // Le cache (relu à chaque rechargement ou changement de session pendant 2 min)
      // gardait « mot de passe provisoire » : la page de changement revenait en boucle.
      try {
        const cached = localStorage.getItem(LICENSE_CACHE_KEY);
        if (cached) {
          const c = JSON.parse(cached) as CachedLicense;
          localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify({ ...c, data: { ...c.data, mustChangePassword: false } }));
        }
      } catch { /* cache illisible : il sera recréé */ }
      broadcastLicenseUpdate(next);
      return next;
    });
  }, []);

  const clearLicense = useCallback(async () => {
    localStorage.removeItem(LICENSE_STORAGE_KEY);
    localStorage.removeItem(LICENSE_CACHE_KEY);
    
    // Also sign out from Supabase Auth
    try {
      await supabase.auth.signOut();
      console.log('[useLicense] Signed out from Supabase Auth');
    } catch (e) {
      console.error('[useLicense] Error signing out:', e);
    }
    
    setLicenseData(null);
    setIsLicensed(false);
    broadcastLicenseUpdate(null);
  }, []);

  // Force refresh license data from server
  const refreshLicense = useCallback(async (): Promise<{ success: boolean; error?: string }> => {
    const stored = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!stored) {
      return { success: false, error: t("Aucune licence stockée") };
    }

    try {
      const data: LicenseData = JSON.parse(stored);
      
      console.log('[refreshLicense] Calling validate-license with:', { company: data.code, email: data.email });
      
      const { data: checkResponse, error: checkError } = await supabase.functions.invoke('validate-license', {
        body: { companyIdentifier: data.code, email: data.email, action: 'check' },
      });

      if (checkError) {
        console.error('[refreshLicense] License refresh error:', checkError);
        return { success: false, error: checkError.message || t("Erreur de connexion au serveur") };
      }

      console.log('[refreshLicense] Response:', checkResponse);

      if (checkResponse?.valid) {
        // IMPORTANT: Keep existing planType if server doesn't return one
        const updatedData: LicenseData = {
          ...data,
          planType: SINGLE_PLAN,
          firstName: checkResponse.licenseData?.firstName || undefined,
          lastName: checkResponse.licenseData?.lastName || undefined,
          companyName: checkResponse.licenseData?.companyName || undefined,
          planName: checkResponse.licenseData?.planName ?? data.planName ?? null,
          siren: checkResponse.licenseData?.siren || undefined,
          companyStatus: checkResponse.licenseData?.companyStatus || undefined,
          employeeCount: checkResponse.licenseData?.employeeCount || undefined,
          address: checkResponse.licenseData?.address || undefined,
          city: checkResponse.licenseData?.city || undefined,
          postalCode: checkResponse.licenseData?.postalCode || undefined,
          maxDrivers: checkResponse.licenseData?.maxDrivers ?? null,
          maxClients: checkResponse.licenseData?.maxClients ?? null,
          maxDailyCharges: checkResponse.licenseData?.maxDailyCharges ?? null,
          maxMonthlyCharges: checkResponse.licenseData?.maxMonthlyCharges ?? null,
          maxYearlyCharges: checkResponse.licenseData?.maxYearlyCharges ?? null,
          customFeatures: checkResponse.customFeatures || null,
          userFeatureOverrides: checkResponse.userFeatureOverrides || null,
          showUserInfo: checkResponse.licenseData?.showUserInfo ?? true,
          showCompanyInfo: checkResponse.licenseData?.showCompanyInfo ?? true,
          showAddressInfo: checkResponse.licenseData?.showAddressInfo ?? true,
          showLicenseInfo: checkResponse.licenseData?.showLicenseInfo ?? true,
          companyUserId: checkResponse.companyUserId || data.companyUserId || null,
          userRole: checkResponse.userRole || data.userRole || null,
        };
        
        localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(updatedData));
        
        const now = new Date();
        const expiresAt = new Date(now.getTime() + OFFLINE_VALIDITY_DAYS * 24 * 60 * 60 * 1000);
        const newCache: CachedLicense = {
          data: updatedData,
          lastValidated: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
        };
        localStorage.setItem(LICENSE_CACHE_KEY, JSON.stringify(newCache));
        
        setLicenseData(updatedData);
        setIsLicensed(true);
        broadcastLicenseUpdate(updatedData);
        
        console.log('[refreshLicense] License refreshed successfully, planType:', updatedData.planType);
        return { success: true };
      } else {
        // License deactivated
        console.log('[refreshLicense] License invalid or deactivated');
        localStorage.removeItem(LICENSE_STORAGE_KEY);
        localStorage.removeItem(LICENSE_CACHE_KEY);
        setIsLicensed(false);
        setLicenseData(null);
        broadcastLicenseUpdate(null);
        return { success: false, error: t("Licence désactivée ou invalide") };
      }
    } catch (e) {
      console.error('[refreshLicense] Error refreshing license:', e);
      return { success: false, error: t("Erreur lors de la synchronisation") };
    }
  }, []);

  const planType: PlanType =
    SINGLE_PLAN;

  // Check if a feature is enabled (user overrides > custom features > plan defaults)
  const hasFeature = useCallback((feature: FeatureKey): boolean => {
    // Une fonctionnalité bloquée par le forfait de la société l'est pour tout le monde :
    // aucun réglage individuel ne peut la rouvrir.
    const companyValue = (licenseData?.customFeatures as Record<string, unknown> | null | undefined)?.[feature];
    if (companyValue === false) return false;
    // First check user-specific overrides (highest priority)
    const userOverrides = licenseData?.userFeatureOverrides;
    if (userOverrides) {
      const override = userOverrides.find(o => o.feature_key === feature);
      if (override !== undefined) {
        return override.enabled;
      }
    }
    
    // Then check custom features from admin (company-level)
    const customFeatures = licenseData?.customFeatures;
    if (customFeatures) {
      // Map FeatureKey to LicenseFeatures key
      const featureKey = feature as keyof LicenseFeatures;
      if (featureKey in customFeatures && typeof customFeatures[featureKey] === 'boolean') {
        return customFeatures[featureKey] as boolean;
      }
    }
    // Fall back to plan defaults
    return PLAN_FEATURES[planType].includes(feature);
  }, [planType, licenseData?.customFeatures, licenseData?.userFeatureOverrides]);

  // Get a specific feature value (for limits and other non-boolean values)
  const getFeatureValue = useCallback(<K extends keyof LicenseFeatures>(key: K): LicenseFeatures[K] | undefined => {
    const customFeatures = licenseData?.customFeatures;
    if (customFeatures && key in customFeatures) {
      return customFeatures[key] as LicenseFeatures[K];
    }
    return undefined;
  }, [licenseData?.customFeatures]);

  return {
    isLicensed,
    isLoading,
    licenseData,
    planType,
    validateLicense,
    loginWithPassword,
    markPasswordChanged,
    clearLicense,
    refreshLicense,
    hasFeature,
    getFeatureValue,
    isOffline,
  };
}
