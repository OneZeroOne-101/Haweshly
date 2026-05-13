import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { localDateYmd, localMonthYm } from "../lib/dateYmd";
import type { CustomReminder } from "../lib/customReminders";
import { recordDailySavingDelta } from "../lib/dailySavingsSync";
import { roundMoney2 } from "../lib/spendMath";

/** Row shape mirrors Supabase `profiles` (subset for Phase 1 shell). */
export type Profile = {
  id: string;
  user_id: string;
  display_name: string | null;
  current_balance: number | null;
  updated_at?: string;
};

export type Goal = {
  id: string;
  user_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  icon?: string | null;
  updated_at?: string;
};

export type Transaction = {
  id: string;
  user_id: string;
  amount: number;
  category: string;
  occurred_at: string;
  raw_text?: string | null;
};

export type MonthlyReview = {
  id: string;
  user_id: string;
  month: string;
  summary: string | null;
  insights?: string | null;
  created_at?: string;
};

export type SpendCategory = {
  label: string;
  amount: number;
};

const emptyWeeks = (): [number, number, number, number] => [0, 0, 0, 0];

const newGoalId = () => `goal_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

type AppState = {
  profiles: Profile[];
  goals: Goal[];
  transactions: Transaction[];
  monthly_reviews: MonthlyReview[];
  hasOnboarded: boolean;
  isDarkMode: boolean;
  username: string;
  monthly_salary: number;
  spent_this_month: number;
  spent_today: number;
  /** Local calendar day (`YYYY-MM-DD`) that `spent_today` is counted for; used to zero at midnight. */
  spent_today_as_of_ymd: string;
  /** JOD moved from liquid balance into goals (this month). */
  goal_contributions_from_balance: number;
  spend_by_week_this_month: number[];
  /** Day-of-month (1..31) savings increments toward goals; index 0 = day 1. */
  saving_per_day_current_month: number[];
  spend_categories: SpendCategory[];
  spendDiaryPromptOpen: boolean;
  /** Extra JOD beyond monthly salary (bonuses) — increases spendable balance. */
  salary_bonus_extra: number;
  /** Local calendar month (`YYYY-MM`) for which monthly spend / balance deductions apply. */
  monthly_budget_as_of_ym: string;
  custom_reminders: CustomReminder[];
  reminder_spend_capture_open: boolean;
  setProfiles: (rows: Profile[]) => void;
  setGoals: (rows: Goal[]) => void;
  setTransactions: (rows: Transaction[]) => void;
  setMonthlyReviews: (rows: MonthlyReview[]) => void;
  setUsername: (username: string) => void;
  setMonthlySalary: (monthly_salary: number) => void;
  setSpentThisMonth: (spent_this_month: number) => void;
  setSpentToday: (spent_today: number) => void;
  resetSpendToday: () => void;
  /** Zeros `spent_today` when the calendar day changes (e.g. after midnight). */
  touchSpendTodayCalendar: () => void;
  /** New calendar month: reset spend/bonus/goal-withdrawal counters so home balance starts at salary. */
  touchMonthlyBudgetCycle: () => void;
  /** Merges line items into `spend_categories` (used when Supabase insert fails). */
  appendSpendCategoryAmounts: (rows: SpendCategory[]) => void;
  registerPurchase: (amountJod: number) => void;
  setSpendByWeekThisMonth: (buckets: number[]) => void;
  setSpendCategories: (rows: SpendCategory[]) => void;
  openSpendDiaryPrompt: () => void;
  closeSpendDiaryPrompt: () => void;
  setCustomReminders: (rows: CustomReminder[]) => void;
  addSalaryBonus: (amountJod: number) => void;
  openReminderSpendCapture: () => void;
  closeReminderSpendCapture: () => void;
  completeOnboarding: (name: string, monthlySalary: number) => void;
  logoutToLogin: () => void;
  setDarkMode: (isDark: boolean) => void;
  addGoal: (title: string, target_amount: number) => void;
  removeGoal: (id: string) => void;
  addFundsToGoal: (goalId: string, amount: number) => { ok: true } | { ok: false; reason: string };
};

const initialPersisted = {
  profiles: [] as Profile[],
  goals: [] as Goal[],
  transactions: [] as Transaction[],
  monthly_reviews: [] as MonthlyReview[],
  hasOnboarded: false,
  isDarkMode: false,
  username: "",
  monthly_salary: 0,
  spent_this_month: 0,
  spent_today: 0,
  spent_today_as_of_ymd: "",
  goal_contributions_from_balance: 0,
  spend_by_week_this_month: emptyWeeks() as unknown as number[],
  saving_per_day_current_month: new Array(31).fill(0) as number[],
  spend_categories: [] as SpendCategory[],
  spendDiaryPromptOpen: false,
  salary_bonus_extra: 0,
  monthly_budget_as_of_ym: "",
  custom_reminders: [] as CustomReminder[],
  reminder_spend_capture_open: false,
};

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...initialPersisted,
      setProfiles: (profiles) => set({ profiles }),
      setGoals: (goals) => set({ goals }),
      setTransactions: (transactions) => set({ transactions }),
      setMonthlyReviews: (monthly_reviews) => set({ monthly_reviews }),
      setUsername: (username) => set({ username }),
      setMonthlySalary: (monthly_salary) => set({ monthly_salary }),
      setSpentThisMonth: (spent_this_month) => set({ spent_this_month }),
      setSpentToday: (spent_today) => set({ spent_today, spent_today_as_of_ymd: localDateYmd() }),
      resetSpendToday: () => set({ spent_today: 0, spent_today_as_of_ymd: localDateYmd() }),
      touchSpendTodayCalendar: () =>
        set((s) => {
          const today = localDateYmd();
          const asOf = s.spent_today_as_of_ymd ?? "";
          if (!asOf) return { spent_today_as_of_ymd: today };
          if (asOf !== today) return { spent_today: 0, spent_today_as_of_ymd: today };
          return s;
        }),
      touchMonthlyBudgetCycle: () =>
        set((s) => {
          const ym = localMonthYm();
          const asOf = s.monthly_budget_as_of_ym ?? "";
          if (!asOf) return { monthly_budget_as_of_ym: ym };
          if (asOf === ym) return s;
          return {
            monthly_budget_as_of_ym: ym,
            spent_this_month: 0,
            salary_bonus_extra: 0,
            goal_contributions_from_balance: 0,
            spend_by_week_this_month: emptyWeeks(),
            saving_per_day_current_month: new Array(31).fill(0),
            spend_categories: [],
          };
        }),
      appendSpendCategoryAmounts: (rows) =>
        set((s) => {
          if (!rows.length) return s;
          const m = new Map<string, number>();
          for (const c of s.spend_categories) m.set(c.label, c.amount);
          for (const r of rows) {
            const k = r.label.trim() || "Other";
            m.set(k, roundMoney2((m.get(k) ?? 0) + r.amount));
          }
          return {
            spend_categories: [...m.entries()]
              .map(([label, amount]) => ({ label, amount }))
              .sort((a, b) => b.amount - a.amount),
          };
        }),
      registerPurchase: (amountJod) => {
        get().touchMonthlyBudgetCycle();
        set((s) => {
          const n = Number(amountJod);
          if (!Number.isFinite(n) || n <= 0) return s;
          const add = roundMoney2(n);
          const today = localDateYmd();
          const asOf = s.spent_today_as_of_ymd ?? "";
          const baseToday = asOf !== "" && asOf !== today ? 0 : s.spent_today;
          return {
            spent_today: roundMoney2(baseToday + add),
            spent_this_month: roundMoney2(s.spent_this_month + add),
            spent_today_as_of_ymd: today,
          };
        });
      },
      setSpendByWeekThisMonth: (buckets) =>
        set({
          spend_by_week_this_month: [0, 1, 2, 3].map((i) => buckets[i] ?? 0),
        }),
      setSpendCategories: (spend_categories) => set({ spend_categories }),
      openSpendDiaryPrompt: () => set({ spendDiaryPromptOpen: true }),
      closeSpendDiaryPrompt: () => set({ spendDiaryPromptOpen: false }),
      setCustomReminders: (custom_reminders) => set({ custom_reminders }),
      addSalaryBonus: (amountJod) => {
        get().touchMonthlyBudgetCycle();
        set((s) => {
          if (!(amountJod > 0)) return s;
          return { salary_bonus_extra: roundMoney2(s.salary_bonus_extra + amountJod) };
        });
      },
      openReminderSpendCapture: () => set({ reminder_spend_capture_open: true }),
      closeReminderSpendCapture: () => set({ reminder_spend_capture_open: false }),
      completeOnboarding: (name, monthlySalary) =>
        set({
          hasOnboarded: true,
          username: name.trim(),
          monthly_salary: monthlySalary,
          monthly_budget_as_of_ym: localMonthYm(),
        }),
      logoutToLogin: () =>
        set({
          hasOnboarded: false,
          isDarkMode: false,
          username: "",
          monthly_salary: 0,
          spent_this_month: 0,
          spent_today: 0,
          spent_today_as_of_ymd: "",
          goal_contributions_from_balance: 0,
          goals: [],
          spend_by_week_this_month: emptyWeeks(),
          saving_per_day_current_month: new Array(31).fill(0),
          spend_categories: [],
          spendDiaryPromptOpen: false,
          salary_bonus_extra: 0,
          monthly_budget_as_of_ym: "",
          custom_reminders: [],
          reminder_spend_capture_open: false,
          transactions: [],
          monthly_reviews: [],
          profiles: [],
        }),
      setDarkMode: (isDark) => set({ isDarkMode: isDark }),
      addGoal: (title, target_amount) =>
        set((s) => ({
          goals: [
            ...s.goals,
            {
              id: newGoalId(),
              user_id: "local",
              title: title.trim() || "Untitled goal",
              target_amount: Math.max(0, target_amount),
              current_amount: 0,
            },
          ],
        })),
      removeGoal: (id) =>
        set((s) => {
          const g = s.goals.find((x) => x.id === id);
          if (!g) return s;
          return {
            goals: s.goals.filter((x) => x.id !== id),
            goal_contributions_from_balance: Math.max(
              0,
              s.goal_contributions_from_balance - g.current_amount,
            ),
          };
        }),
      addFundsToGoal: (goalId, amount) => {
        get().touchMonthlyBudgetCycle();
        const s = get();
        if (!(amount > 0)) return { ok: false, reason: "Enter an amount greater than zero." };
        const liquid =
          s.monthly_salary +
          s.salary_bonus_extra -
          s.spent_this_month -
          s.goal_contributions_from_balance;
        if (amount > liquid + 1e-9) {
          return { ok: false, reason: "Not enough balance for that amount." };
        }
        const goal = s.goals.find((g) => g.id === goalId);
        if (!goal) return { ok: false, reason: "Goal not found." };
        const dayIdx = new Date().getDate() - 1;
        const savings = [...s.saving_per_day_current_month];
        while (savings.length < 31) savings.push(0);
        savings[dayIdx] = (savings[dayIdx] ?? 0) + amount;
        set({
          goal_contributions_from_balance: s.goal_contributions_from_balance + amount,
          goals: s.goals.map((g) =>
            g.id === goalId ? { ...g, current_amount: g.current_amount + amount } : g,
          ),
          saving_per_day_current_month: savings,
        });
        void recordDailySavingDelta(amount);
        return { ok: true };
      },
    }),
    {
      name: "haweshly-app-v2",
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        if (persisted == null || typeof persisted !== "object") {
          return current;
        }
        const p = persisted as Partial<AppState>;
        return {
          ...current,
          ...p,
          hasOnboarded: typeof p.hasOnboarded === "boolean" ? p.hasOnboarded : current.hasOnboarded,
          isDarkMode: typeof p.isDarkMode === "boolean" ? p.isDarkMode : current.isDarkMode,
          goal_contributions_from_balance:
            typeof p.goal_contributions_from_balance === "number"
              ? p.goal_contributions_from_balance
              : current.goal_contributions_from_balance,
          spend_categories: Array.isArray(p.spend_categories) ? p.spend_categories! : current.spend_categories,
          spent_today_as_of_ymd:
            typeof p.spent_today_as_of_ymd === "string" ? p.spent_today_as_of_ymd : current.spent_today_as_of_ymd,
          salary_bonus_extra:
            typeof p.salary_bonus_extra === "number" && !Number.isNaN(p.salary_bonus_extra)
              ? p.salary_bonus_extra
              : current.salary_bonus_extra,
          monthly_budget_as_of_ym:
            typeof p.monthly_budget_as_of_ym === "string"
              ? p.monthly_budget_as_of_ym
              : current.monthly_budget_as_of_ym,
          custom_reminders: Array.isArray(p.custom_reminders) ? p.custom_reminders! : current.custom_reminders,
          saving_per_day_current_month:
            Array.isArray(p.saving_per_day_current_month) && p.saving_per_day_current_month!.length === 31
              ? p.saving_per_day_current_month!
              : current.saving_per_day_current_month,
          spendDiaryPromptOpen: false,
          reminder_spend_capture_open: false,
        };
      },
    },
  ),
);
