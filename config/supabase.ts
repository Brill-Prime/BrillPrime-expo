import { createClient } from '@supabase/supabase-js';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import { SUPABASE_CONFIG } from './environment';

const supabaseUrl = SUPABASE_CONFIG.url.trim();
const supabaseAnonKey = SUPABASE_CONFIG.anonKey.trim();

const validateSupabaseUrl = (url: string): { isValid: boolean; error?: string } => {
  if (!url) {
    return { isValid: false, error: 'Supabase URL is missing' };
  }

  if (url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')) {
    return { isValid: true };
  }

  if (!url.startsWith('https://')) {
    return { isValid: false, error: 'Supabase URL must use HTTPS (except for localhost)' };
  }

  if (!url.includes('.supabase.co') && !url.includes('.supabase.') && !url.includes('localhost')) {
    return { isValid: false, error: 'Invalid Supabase URL format' };
  }

  return { isValid: true };
};

const validateSupabaseKey = (key: string): { isValid: boolean; error?: string } => {
  if (!key) {
    return { isValid: false, error: 'Supabase anon key is missing' };
  }

  if (!key.startsWith('eyJ') && !key.startsWith('sb_')) {
    return { isValid: false, error: 'Supabase anon key does not look valid' };
  }

  return { isValid: true };
};

const urlValidation = validateSupabaseUrl(supabaseUrl);
const keyValidation = validateSupabaseKey(supabaseAnonKey);
export const isSupabaseConfigured = urlValidation.isValid && keyValidation.isValid;

const safeUrl = isSupabaseConfigured ? supabaseUrl : 'https://example.supabase.co';
const safeAnonKey = isSupabaseConfigured ? supabaseAnonKey : 'placeholder-key';

const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - base64.length % 4) % 4), '=');
    const normalized =
      typeof globalThis.atob === 'function'
        ? globalThis.atob(padded)
        : Buffer.from(padded, 'base64').toString('binary');
    const bytes = Uint8Array.from(normalized, character => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
};

const hasSupabaseRealtimeClaims = (token: string): boolean => {
  const payload = decodeJwtPayload(token);
  if (!payload) return false;
  const exp = typeof payload.exp === 'number' ? payload.exp : Number(payload.exp);
  return payload.role === 'authenticated' && Number.isFinite(exp) && exp * 1000 > Date.now();
};

export const supabase = createClient(safeUrl, safeAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
  global: {
    headers: {
      'x-client-info': 'brillprime-app',
      Accept: 'application/json',
      'Content-Type': 'application/json',
      apikey: safeAnonKey,
    },
  },
  accessToken: async () => {
    const firebaseUser = auth?.currentUser;
    if (!firebaseUser) {
      return isSupabaseConfigured ? safeAnonKey : null;
    }

    try {
      const token = await firebaseUser.getIdToken();
      return hasSupabaseRealtimeClaims(token) ? token : safeAnonKey;
    } catch (error) {
      console.warn('Could not refresh Firebase token for Supabase:', error);
      return isSupabaseConfigured ? safeAnonKey : null;
    }
  },
});

export const prepareSupabaseRealtimeAuth = async (
  firebaseUser = auth?.currentUser
): Promise<string | null> => {
  if (!firebaseUser || !isSupabaseConfigured) {
    supabase.realtime.setAuth(safeAnonKey);
    return null;
  }

  try {
    let token = await firebaseUser.getIdToken();
    if (!hasSupabaseRealtimeClaims(token)) {
      const claimsResponse = await fetch(`${safeUrl}/functions/v1/firebase-claims`, {
        method: 'POST',
        headers: {
          apikey: safeAnonKey,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!claimsResponse.ok) {
        const body = await claimsResponse.text();
        console.warn('Could not assign Supabase Firebase claims:', body);
        supabase.realtime.setAuth(safeAnonKey);
        return null;
      }

      token = await firebaseUser.getIdToken(true);
    }

    if (!hasSupabaseRealtimeClaims(token)) {
      console.warn('Firebase token is missing Supabase role or expiration claims');
      supabase.realtime.setAuth(safeAnonKey);
      return null;
    }

    supabase.realtime.setAuth(token);
    return token;
  } catch (error) {
    console.warn('Could not prepare Supabase Realtime auth:', error);
    supabase.realtime.setAuth(safeAnonKey);
    return null;
  }
};

if (!isSupabaseConfigured) {
  console.warn('⚠️ Supabase is not configured. Backend requests and realtime subscriptions are disabled until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set.');
} else {
  console.log('✅ Supabase client initialized successfully');

  if (auth) {
    onAuthStateChanged(auth, (user) => {
      if (!user) {
        supabase.realtime.setAuth(safeAnonKey);
        return;
      }

      void prepareSupabaseRealtimeAuth(user);
    });
  }

  const originalBroadcast = supabase.channel.bind(supabase);
  supabase.channel = function (...args: any[]) {
    const channel = originalBroadcast(...args);
    const originalSubscribe = channel.subscribe;
    channel.subscribe = function (callback?: any) {
      return originalSubscribe.call(this, (status: string, err?: any) => {
        if (err?.message?.includes('no unique or exclusion constraint')) {
          console.debug('Supabase constraint info:', err.message);
        } else if (err || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`Supabase realtime status: ${status}`, err?.message || err || '');
        }
        if (callback) {
          callback(status, err);
        }
      });
    };
    return channel;
  };
}