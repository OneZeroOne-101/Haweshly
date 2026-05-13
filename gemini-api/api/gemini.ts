/**
 * Vercel Serverless — POST /api/gemini
 *
 * Env (Vercel → Project → Settings → Environment Variables):
 *   GEMINI_API_KEY   — Google AI Studio API key (secret)
 *   SUPABASE_URL     — https://xxxx.supabase.co
 *   SUPABASE_ANON_KEY — publishable anon key (same as Expo EXPO_PUBLIC_SUPABASE_ANON_KEY)
 */
import type { VercelRequest, VercelResponse } from "@vercel/node";

const MODEL_FALLBACK_CHAIN = [
  "gemini-2.0-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-1.5-flash-002",
] as const;

function setCors(res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type, apikey");
}

function uniqueModels(ids: string[]): string[] {
  const seen = new Set<string>();
  return ids.filter((id) => {
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function looksLikeModelNotFound(status: number, data: unknown): boolean {
  if (status !== 404) return false;
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return /NOT_FOUND|not found for API version|is not found/i.test(text);
}

function looksLikeTransientModelOverload(status: number, data: unknown): boolean {
  if (status !== 503) return false;
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return /high demand|UNAVAILABLE|overloaded|try again later/i.test(text);
}

function shouldTryNextModel(status: number, data: unknown): boolean {
  if (status === 429) return true;
  if (looksLikeTransientModelOverload(status, data)) return true;
  return looksLikeModelNotFound(status, data);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  const supabaseUrl = (process.env.SUPABASE_URL ?? "").trim().replace(/\/$/, "");
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY ?? "").trim();

  if (!geminiKey) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY on server" });
  }
  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({
      error: "Missing SUPABASE_URL or SUPABASE_ANON_KEY on server",
    });
  }

  const auth = req.headers.authorization ?? "";
  if (!auth.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Missing Authorization: Bearer <Supabase access_token or anon JWT>",
    });
  }

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: auth,
      apikey: supabaseAnonKey,
    },
  });

  if (!userRes.ok) {
    const errText = await userRes.text();
    return res.status(401).json({
      error: "Invalid Supabase session",
      details: errText.slice(0, 500),
    });
  }

  let body: { prompt?: string; model?: string };
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
  } catch {
    return res.status(400).json({ error: "Invalid JSON body" });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return res.status(400).json({ error: "Missing `prompt` in body" });
  }

  const envModel = process.env.GEMINI_MODEL?.trim() ?? "";
  const bodyModel = typeof body.model === "string" ? body.model.trim() : "";

  const modelsToTry = uniqueModels([
    ...(envModel ? [envModel] : []),
    ...(bodyModel ? [bodyModel] : []),
    ...MODEL_FALLBACK_CHAIN,
  ]);

  let lastStatus = 502;
  let lastData: unknown = null;

  for (const model of modelsToTry) {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    const geminiRes = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      }),
    });

    const rawText = await geminiRes.text();
    let data: unknown;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { raw: rawText };
    }

    if (geminiRes.ok) {
      return res.status(200).json(data);
    }

    lastStatus = geminiRes.status;
    lastData = data;

    if (!shouldTryNextModel(geminiRes.status, data)) {
      break;
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  const responseStatus =
    lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502;

  return res.status(responseStatus).json({
    error: "Gemini API error",
    status: lastStatus,
    details: lastData,
    modelsAttempted: modelsToTry,
  });
}
