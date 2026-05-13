import { localDateYmd } from "./dateYmd";
import { supabase } from "./supabase";

/** After user moves cash into a goal, add that amount to today's savings bucket (Supabase). */
export async function recordDailySavingDelta(amountAdded: number): Promise<void> {
  if (!(amountAdded > 0)) return;
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return;

  const saved_on = localDateYmd();
  const { data: row } = await supabase
    .from("daily_savings")
    .select("amount_jod")
    .eq("user_id", user.id)
    .eq("saved_on", saved_on)
    .maybeSingle();

  const prev = row?.amount_jod != null ? parseFloat(String(row.amount_jod)) : 0;
  const next = prev + amountAdded;

  const { error } = await supabase.from("daily_savings").upsert(
    { user_id: user.id, saved_on, amount_jod: next.toFixed(2) },
    { onConflict: "user_id,saved_on" },
  );
  if (error) {
    console.warn("[daily_savings]", error.message);
  }
}
