# Haweshly Gemini API (Vercel) — **optional**

**The Expo app is wired to Supabase Edge Function `gemini-proxy` by default** (simpler: one place for Auth, DB, secrets, and deploy). Use this Vercel route only if you explicitly want Gemini hosted outside Supabase.

Single serverless route so **Gemini API keys never ship in the Expo app** (you would need to add `EXPO_PUBLIC_GEMINI_API_URL` and a small `fetch` helper in the app yourself — not included in the default flow).

---

## Prereqs

- [Vercel](https://vercel.com) account (free tier is fine).
- Same **`GEMINI_API_KEY`** you would use in Supabase secrets (Google AI Studio).
- Same **`SUPABASE_URL`** and **anon key** as in your Expo `.env` (publishable key is OK here).

## Environment variables (Vercel)

In the Vercel project → **Settings → Environment Variables**, add:

| Name | Value |
|------|--------|
| `GEMINI_API_KEY` | Google AI API key |
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Supabase **anon public** key |
| `GEMINI_MODEL` | *(optional)* override model id |

## Deploy

From this folder (`Haweshly/gemini-api`):

```bash
npm install
npx vercel
```

Follow the prompts (link/create project). Production deploy:

```bash
npx vercel --prod
```

After deploy, your endpoint is:

`https://<deployment>.vercel.app/api/gemini`

## If you use this from the app

The default Haweshly build does **not** read this URL. To use Vercel instead of the Edge Function you would add something like `EXPO_PUBLIC_GEMINI_API_URL` and a `fetch` POST to `/api/gemini` with `Authorization: Bearer <Supabase JWT>` — mirror the old pattern if you need it.

For most hackathon setups, **stay on Edge Function `gemini-proxy`** and skip this folder.

---

*(Legacy section below — only if you wired the app yourself.)*

In **`Haweshly/.env`** (next to `app.config.js`):

```env
EXPO_PUBLIC_GEMINI_API_URL=https://<deployment>.vercel.app/api/gemini
```

Restart Metro with a clean cache:

```bash
npx expo start -c
```

## If you fully migrated to Vercel

You can delete the `gemini-proxy` Edge Function from the Supabase Dashboard.
