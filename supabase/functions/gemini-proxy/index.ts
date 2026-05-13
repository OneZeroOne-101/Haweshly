/**
 * gemini-proxy — Supabase Edge Function
 *
 * Secrets (Dashboard → Edge Functions → Secrets, or `supabase secrets set`):
 *   GEMINI_API_KEY
 * Optional:
 *   GEMINI_MODEL  — tried first; then built-in fallbacks on 404, 429, or 503 overload (try next model).
 *
 * Deploy: `supabase functions deploy gemini-proxy --no-verify-jwt` is NOT recommended;
 * use default verify_jwt=true so only authenticated users hit Gemini.
 */
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/**
 * Default order: cheapest / lightest first (good for one-person apps). AI Studio may only
 * show "Gemini 2 Flash" / "Flash-Lite" — API ids are e.g. gemini-2.0-flash-lite, gemini-2.0-flash.
 * See: https://ai.google.dev/gemini-api/docs/models
 */
const MODEL_FALLBACK_CHAIN = [
  "gemini-2.0-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-1.5-flash-002",
] as const;

type GeminiRequestBody = {
  prompt?: string;
  model?: string;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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

/** Google sometimes returns 503 when a specific model pool is busy; another model id may work. */
function looksLikeTransientModelOverload(status: number, data: unknown): boolean {
  if (status !== 503) return false;
  const text = typeof data === "string" ? data : JSON.stringify(data);
  return /high demand|UNAVAILABLE|overloaded|try again later/i.test(text);
}

/** Try the next model id when this one is unavailable, rate-limited, or temporarily overloaded. */
function shouldTryNextModel(status: number, data: unknown): boolean {
  if (status === 429) return true;
  if (looksLikeTransientModelOverload(status, data)) return true;
  return looksLikeModelNotFound(status, data);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set");
    return jsonResponse({ error: "Server configuration error" }, 500);
  }

  let body: GeminiRequestBody;
  try {
    body = (await req.json()) as GeminiRequestBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return jsonResponse({ error: "Missing `prompt` in request body" }, 400);
  }

  const envModel = Deno.env.get("GEMINI_MODEL")?.trim() ?? "";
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
        "x-goog-api-key": apiKey,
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
      return jsonResponse(data, 200);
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

  return jsonResponse(
    {
      error: "Gemini API error",
      status: lastStatus,
      details: lastData,
      modelsAttempted: modelsToTry,
    },
    responseStatus,
  );
});
