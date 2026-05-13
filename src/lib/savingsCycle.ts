import { addDaysYmd, daysBetweenYmd, localDateYmd, parseYmd } from "./dateYmd";
import { supabase } from "./supabase";

/** If the 31-day window (day 0..30) has passed, roll `savings_cycle_start` forward to today. */
export async function ensureSavingsCycleCurrent(): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const { data: prof, error: pErr } = await supabase
    .from("profiles")
    .select("savings_cycle_start")
    .eq("id", user.id)
    .maybeSingle();

  if (pErr || !prof?.savings_cycle_start) {
    const today = localDateYmd();
    await supabase.from("profiles").update({ savings_cycle_start: today }).eq("id", user.id);
    return today;
  }

  let start = prof.savings_cycle_start;
  const today = localDateYmd();
  if (daysBetweenYmd(start, today) > 30) {
    await supabase.from("profiles").update({ savings_cycle_start: today }).eq("id", user.id);
    start = today;
  }
  return start;
}

/** 31 values (index 0 = cycle day 0) of JOD saved that day. */
export async function fetchSavingsSeriesForCycle(cycleStartYmd: string): Promise<number[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return Array(31).fill(0);

  const endYmd = addDaysYmd(cycleStartYmd, 30);
  const { data: rows } = await supabase
    .from("daily_savings")
    .select("saved_on,amount_jod")
    .eq("user_id", user.id)
    .gte("saved_on", cycleStartYmd)
    .lte("saved_on", endYmd);

  const series = Array(31).fill(0);
  for (const r of rows ?? []) {
    const idx = daysBetweenYmd(cycleStartYmd, r.saved_on);
    if (idx >= 0 && idx <= 30) {
      series[idx] += parseFloat(String(r.amount_jod)) || 0;
    }
  }
  return series;
}

/** Four buckets for current calendar month: average JOD saved per day in each quarter-month span. */
export async function fetchWeeklyAverageBarsForMonth(): Promise<number[]> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return [0, 0, 0, 0];

  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  const startYmd = localDateYmd(first);
  const endYmd = localDateYmd(last);

  const { data: rows } = await supabase
    .from("daily_savings")
    .select("saved_on,amount_jod")
    .eq("user_id", user.id)
    .gte("saved_on", startYmd)
    .lte("saved_on", endYmd);

  const dim = last.getDate();
  const q = Math.ceil(dim / 4);
  const sums = [0, 0, 0, 0];
  const daysCount = [0, 0, 0, 0];

  for (let dom = 1; dom <= dim; dom++) {
    const d = new Date(y, m, dom);
    const bucket = Math.min(3, Math.floor((dom - 1) / q));
    daysCount[bucket] += 1;
  }

  for (const r of rows ?? []) {
    const d = parseYmd(r.saved_on);
    if (d.getMonth() !== m || d.getFullYear() !== y) continue;
    const dom = d.getDate();
    const bucket = Math.min(3, Math.floor((dom - 1) / q));
    sums[bucket] += parseFloat(String(r.amount_jod)) || 0;
  }

  return sums.map((sum, i) => (daysCount[i] > 0 ? sum / daysCount[i] : 0));
}
