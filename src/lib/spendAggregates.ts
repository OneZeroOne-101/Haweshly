import { localDateYmd } from "./dateYmd";
import { roundMoney2 } from "./spendMath";
import { supabase } from "./supabase";

export type SpendRow = { label: string; amount: number };

export type DailySpendLogLine = { itemDescription: string; lineTotalJod: number };

/** Inserts one `daily_spend_logs` row per line (reminder forest popup or similar). */
export async function insertDailySpendLogLines(
  lines: DailySpendLogLine[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!lines.length) return { ok: true };
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) return { ok: false, message: "Not signed in." };

  const logged_on = localDateYmd();
  const payload = lines.map((l) => ({
    user_id: user.id,
    logged_on,
    item_description: l.itemDescription.trim(),
    amount_jod: roundMoney2(l.lineTotalJod).toFixed(2),
  }));

  const { error } = await supabase.from("daily_spend_logs").insert(payload);
  if (error) {
    console.warn("[daily_spend_logs insert]", error.message, error);
    return { ok: false, message: error.message };
  }
  return { ok: true };
}

/** Merge rows with the same label by summing amounts (JOD). */
export function mergeSpendByLabel(rows: SpendRow[]): SpendRow[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = r.label.trim() || "Other";
    map.set(key, roundMoney2((map.get(key) ?? 0) + r.amount));
  }
  return [...map.entries()]
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** Top N spend descriptions by total JOD (from daily_spend_logs). */
export async function fetchTopSpendDescriptions(limit = 5): Promise<SpendRow[]> {
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) {
    console.warn("[fetchTopSpendDescriptions] no session");
    return [];
  }

  const map = new Map<string, number>();
  const pageSize = 1000;
  let from = 0;
  for (;;) {
    const { data: rows, error } = await supabase
      .from("daily_spend_logs")
      .select("item_description,amount_jod")
      .eq("user_id", user.id)
      .order("logged_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, from + pageSize - 1);

    if (error) {
      console.warn("[fetchTopSpendDescriptions]", error.message, error);
      break;
    }
    if (!rows?.length) break;

    for (const r of rows) {
      const key = (r.item_description ?? "").trim() || "Other";
      const amt = parseFloat(String(r.amount_jod)) || 0;
      map.set(key, roundMoney2((map.get(key) ?? 0) + amt));
    }

    if (rows.length < pageSize) break;
    from += pageSize;
    if (from > 20000) break;
  }

  return [...map.entries()]
    .map(([label, amount]) => ({ label, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}
