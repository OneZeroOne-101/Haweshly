import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

type Extra = {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
};

function pickExtra(raw: unknown): Extra {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const url = typeof o.supabaseUrl === "string" ? o.supabaseUrl : "";
  const key = typeof o.supabaseAnonKey === "string" ? o.supabaseAnonKey : "";
  return { supabaseUrl: url, supabaseAnonKey: key };
}

/**
 * Read extra from every manifest shape Expo Go / dev client may expose.
 */
function readExtraFromConstants(): Extra {
  const candidates: unknown[] = [
    Constants.expoConfig?.extra,
    (Constants.manifest as Record<string, unknown> | null)?.extra,
    Constants.manifest2?.extra,
  ];

  for (const c of candidates) {
    const e = pickExtra(c);
    if (e.supabaseUrl && e.supabaseAnonKey) return e;
  }

  // Older Expo Go: extra nested on manifest root alongside sdkVersion
  const manifestAny = Constants.manifest as Record<string, unknown> | undefined;
  if (manifestAny?.extra && typeof manifestAny.extra === "object") {
    const e = pickExtra(manifestAny.extra);
    if (e.supabaseUrl && e.supabaseAnonKey) return e;
  }

  return {};
}

/** Anon/publishable keys are JWTs; line breaks or stray spaces in `.env` break Edge Function `verify_jwt`. */
function normalizeAnonKey(key: string): string {
  return key.replace(/\s+/g, "").trim();
}

/**
 * Resolve Supabase credentials: Constants.extra (from app.config.js) then Metro-inlined env.
 */
function readEnv() {
  const fromExtra = readExtraFromConstants();
  if (fromExtra.supabaseUrl && fromExtra.supabaseAnonKey) {
    return {
      supabaseUrl: fromExtra.supabaseUrl.trim(),
      supabaseAnonKey: normalizeAnonKey(fromExtra.supabaseAnonKey),
    };
  }
  return {
    supabaseUrl: (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").trim(),
    supabaseAnonKey: normalizeAnonKey(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? ""),
  };
}

function isLikelyJwt(token: string): boolean {
  const parts = token.split(".");
  return parts.length === 3 && parts.every((p) => p.length > 0);
}

/**
 * Bearer token for APIs that verify a Supabase JWT (Edge Functions, or the Vercel `gemini-api` route):
 * use session access_token if it looks
 * like a JWT; otherwise refresh; otherwise fall back to the publishable key (also a JWT).
 * Avoids `UNAUTHORIZED_INVALID_JWT_FORMAT` from empty or malformed `Authorization` values.
 */
export async function getBearerForSupabaseFunctions(): Promise<string> {
  const client = getClient();
  const { data: sessionData } = await client.auth.getSession();
  let token = sessionData.session?.access_token?.trim() ?? "";
  if (isLikelyJwt(token)) return token;

  const { data: refreshed } = await client.auth.refreshSession();
  token = refreshed.session?.access_token?.trim() ?? "";
  if (isLikelyJwt(token)) return token;

  const anon = readEnv().supabaseAnonKey;
  if (!isLikelyJwt(anon)) {
    throw new Error(
      "Supabase anon key does not look like a JWT (check EXPO_PUBLIC_SUPABASE_ANON_KEY in `.env`: one line, full key from Dashboard → Settings → API).",
    );
  }
  return anon;
}

export function isSupabaseConfigured(): boolean {
  const { supabaseUrl, supabaseAnonKey } = readEnv();
  return Boolean(supabaseUrl && supabaseAnonKey);
}

const AUTH_PERSIST_STORAGE_KEY = "@haweshly/auth-persist";

/** When false, session is not restored after a full app restart (Supabase `persistSession: false`). */
let authPersistSession = true;

let _client: SupabaseClient<Database> | null = null;

const supabaseClientReplacedListeners = new Set<() => void>();

/** When the singleton client is recreated, App must re-attach `onAuthStateChange` to the new instance. */
export function subscribeSupabaseClientReplaced(listener: () => void): () => void {
  supabaseClientReplacedListeners.add(listener);
  return () => {
    supabaseClientReplacedListeners.delete(listener);
  };
}

function notifySupabaseClientReplaced() {
  supabaseClientReplacedListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

/**
 * Call once on app boot (before relying on `getSession`). Reads last "stay signed in" choice.
 */
export async function loadAuthPersistencePreference(): Promise<void> {
  const v = await AsyncStorage.getItem(AUTH_PERSIST_STORAGE_KEY);
  authPersistSession = v !== "false";
  _client = null;
}

/**
 * Persist the user's "stay signed in" choice for the next cold start.
 * Only recreates the Supabase client when `persistSession` must change — otherwise
 * `onAuthStateChange` in App would stay bound to a discarded client and sign-in would look "stuck".
 */
export async function saveAuthPersistencePreferenceForLogin(staySignedIn: boolean): Promise<void> {
  await AsyncStorage.setItem(AUTH_PERSIST_STORAGE_KEY, staySignedIn ? "true" : "false");
  if (authPersistSession === staySignedIn) {
    return;
  }
  authPersistSession = staySignedIn;
  _client = null;
}

function getClient(): SupabaseClient<Database> {
  const { supabaseUrl, supabaseAnonKey } = readEnv();
  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase env is empty. 1) Open Haweshly/.env and press Save (the file must exist on disk with two lines). 2) EXPO_PUBLIC_SUPABASE_URL= and EXPO_PUBLIC_SUPABASE_ANON_KEY= 3) npx expo start -c 4) Force-quit Expo Go and reopen.",
    );
  }
  if (!_client) {
    _client = createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: authPersistSession,
        detectSessionInUrl: false,
      },
      /** Avoid hung "Sign in" if PostgREST never responds (RPC / REST). */
      db: { timeout: 20_000 },
    });
    notifySupabaseClientReplaced();
  }
  return _client;
}

/**
 * Typed Supabase client (lazy). URLs come from app.config.js → expo.extra (preferred on device).
 */
export const supabase = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop, receiver) {
    const client = getClient();
    const value = Reflect.get(client, prop, receiver);
    if (typeof value === "function") {
      return value.bind(client);
    }
    return value;
  },
});
