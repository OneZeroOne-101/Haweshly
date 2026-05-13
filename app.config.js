/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Loads Haweshly/.env into process.env before Expo reads config.
 * Manual parse handles UTF-8 BOM (common on Windows) and CRLF when dotenv misses keys.
 */
const fs = require("fs");
const path = require("path");

function stripBom(s) {
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

function loadEnvManually(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = stripBom(fs.readFileSync(filePath, "utf8"));
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) {
      process.env[key] = val;
    }
  }
}

const envPath = path.join(__dirname, ".env");
require("dotenv").config({ path: envPath });
loadEnvManually(envPath);

/** @type {import('expo/config').ExpoConfig} */
const appJson = require("./app.json");

const supabaseUrl = (
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  ""
).trim();
const supabaseAnonKey = (
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  ""
).trim();

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    "\n[Haweshly] Supabase env is empty. Check that `.env` is saved in the Haweshly folder and contains EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY on separate lines. Then: npx expo start -c\n",
  );
}

module.exports = {
  expo: {
    ...appJson.expo,
    plugins: [...(appJson.expo.plugins ?? []), "expo-notifications"],
    extra: {
      supabaseUrl,
      supabaseAnonKey,
    },
  },
};
