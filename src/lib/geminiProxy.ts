import { FunctionsHttpError } from "@supabase/supabase-js";
import { getBearerForSupabaseFunctions, supabase } from "./supabase";

export function extractGeminiText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const root = data as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const t = root.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof t === "string" ? t : "";
}

async function formatFunctionsInvokeError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    const res = error.context as Response;
    try {
      const text = await res.clone().text();
      try {
        return JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        return text || error.message;
      }
    } catch {
      return error.message;
    }
  }
  if (error instanceof Error) return error.message;
  return String(error);
}

export async function invokeGeminiProxy(prompt: string): Promise<string> {
  const bearer = await getBearerForSupabaseFunctions();
  const { data, error } = await supabase.functions.invoke("gemini-proxy", {
    body: { prompt },
    headers: { Authorization: `Bearer ${bearer}` },
  });
  if (error) {
    throw new Error(await formatFunctionsInvokeError(error));
  }
  const text = extractGeminiText(data);
  if (!text.trim()) {
    throw new Error("Empty response from Gemini.");
  }
  return text.trim();
}
