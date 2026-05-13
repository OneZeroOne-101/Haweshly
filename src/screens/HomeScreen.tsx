import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import type { RootTabParamList } from "../navigation/types";
import { useAppPalette } from "../hooks/useAppPalette";
import { useTypewriterText } from "../hooks/useTypewriterText";
import { SCREEN_BODY_INSET_CLASS, SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import { useAppStore } from "../store/useAppStore";
import type { AppPalette } from "../theme/palettes";
import { fetchWeeklyAverageBarsForMonth } from "../lib/savingsCycle";
import { invokeGeminiProxy } from "../lib/geminiProxy";

type HomeNav = BottomTabNavigationProp<RootTabParamList, "Home">;

function formatJod(value: number) {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = value < 0 ? "-" : "";
  return `${sign}${formatted} JOD`;
}

const CHART_H = 148;
const PAD_L = 44;

/** Weekly average savings (JOD / day) per quarter-month slice, with Y-axis + bar columns. */
function WeeklySavingsAnalytics({ values, p }: { values: number[]; p: AppPalette }) {
  const buckets = [0, 1, 2, 3].map((i) => values[i] ?? 0);
  const maxY = Math.max(...buckets, 1e-6);
  const ticks = [maxY, maxY / 2, 0].map((t) => t.toFixed(2));

  return (
    <View>
      <Text className="text-base font-bold" style={{ color: p.textOnCard }}>
        Savings pace (this month)
      </Text>
      <Text className="mt-1 text-[12px] leading-[16px]" style={{ color: p.textMuted }}>
        Average JOD moved into goals per day, grouped by week slice of the calendar month (bars). Higher means you
        saved more steadily that week.
      </Text>
      <View className="mt-4 flex-row" style={{ height: CHART_H }}>
        <View style={{ width: PAD_L, justifyContent: "space-between", paddingVertical: 4 }}>
          {ticks.map((t, i) => (
            <Text key={`home-chart-ytick-slot-${i}`} className="text-[10px] font-medium" style={{ color: p.textMuted, textAlign: "right" }}>
              {t}
            </Text>
          ))}
        </View>
        <View className="flex-1 justify-end border-b border-l" style={{ borderColor: p.borderSubtle }}>
          <View className="flex-1 flex-row items-end justify-between gap-1 px-1 pb-0">
            {buckets.map((v, index) => {
              const h = Math.max((v / maxY) * (CHART_H - 36), v > 0 ? 8 : 3);
              return (
                <View key={`home-chart-bar-${index}`} className="flex-1 items-center justify-end">
                  <View
                    style={{
                      width: "78%",
                      height: h,
                      borderRadius: 8,
                      backgroundColor: v > 0 ? p.accent : p.progressTrack,
                    }}
                  />
                </View>
              );
            })}
          </View>
          <View className="flex-row justify-between px-0.5 pt-1">
            {["W1", "W2", "W3", "W4"].map((lab, wi) => (
              <View key={`home-chart-wlabel-${wi}-${lab}`} className="flex-1 items-center">
                <Text className="text-[11px] font-semibold" style={{ color: p.textMuted }}>
                  {lab}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      <Text className="mt-2 text-[10px]" style={{ color: p.textMuted }}>
        Y: JOD / day (average). X: week slice of current month. Data from your goal contributions (Supabase).
      </Text>
    </View>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<HomeNav>();
  const p = useAppPalette();
  const [askAiText, setAskAiText] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiFullReply, setAiFullReply] = useState("");
  const [aiStreamOn, setAiStreamOn] = useState(false);
  const streamed = useTypewriterText(aiFullReply, aiStreamOn, 12);

  const username = useAppStore((s) => s.username);
  const profiles = useAppStore((s) => s.profiles);
  const monthly_salary = useAppStore((s) => s.monthly_salary);
  const spent_this_month = useAppStore((s) => s.spent_this_month);
  const spent_today = useAppStore((s) => s.spent_today);
  const goals = useAppStore((s) => s.goals);
  const salary_bonus_extra = useAppStore((s) => s.salary_bonus_extra);
  const goal_contributions_from_balance = useAppStore((s) => s.goal_contributions_from_balance);
  const touchMonthlyBudgetCycle = useAppStore((s) => s.touchMonthlyBudgetCycle);
  const touchSpendTodayCalendar = useAppStore((s) => s.touchSpendTodayCalendar);

  const [weekBars, setWeekBars] = useState<number[]>([0, 0, 0, 0]);

  useFocusEffect(
    useCallback(() => {
      touchMonthlyBudgetCycle();
      touchSpendTodayCalendar();
    }, [touchMonthlyBudgetCycle, touchSpendTodayCalendar]),
  );

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      void (async () => {
        const v = await fetchWeeklyAverageBarsForMonth();
        if (alive) setWeekBars(v);
      })();
      return () => {
        alive = false;
      };
    }, []),
  );

  const displayName = username.trim() || profiles[0]?.display_name?.trim() || "";

  const totalCurrentBalance =
    monthly_salary + salary_bonus_extra - spent_this_month - goal_contributions_from_balance;
  const featuredGoal = goals[0];
  const goalProgress =
    featuredGoal && featuredGoal.target_amount > 0
      ? Math.min(1, featuredGoal.current_amount / featuredGoal.target_amount)
      : 0;

  const goalTitle = featuredGoal?.title?.trim() || "No Goal yet 😔";

  const submitAskAi = async () => {
    const q = askAiText.trim();
    if (!q) return;
    setAiLoading(true);
    setAiStreamOn(false);
    setAiFullReply("");
    try {
      const prompt = `You are a concise financial coach for a user in Jordan (JOD). Answer in plain text (no JSON). Question: ${q}`;
      const text = await invokeGeminiProxy(prompt);
      setAiFullReply(text);
      setAiStreamOn(true);
    } catch (e) {
      setAiFullReply(e instanceof Error ? e.message : "Could not reach AI.");
      setAiStreamOn(true);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: p.background }} edges={["top"]}>
      <StatusBar style="light" />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      >
        <View className={SCREEN_HEADER_CLASS} style={{ backgroundColor: p.primary }}>
          <Text className="text-[28px] font-bold leading-tight text-white">
            Marhaba{displayName ? ` ${displayName}` : ""} 👋
          </Text>

          <View className="mt-6 flex-row">
            <View className="min-w-0 flex-1 pr-3">
              <Text className="text-sm font-medium text-white/75">Total Current Balance</Text>
              <Text className="mt-0.5 text-[28px] font-bold text-white" numberOfLines={2}>
                {formatJod(totalCurrentBalance)}
              </Text>
            </View>
            <View className="flex-1 items-center pl-3">
              <Text className="text-center text-sm font-medium text-white/75">Spent Today</Text>
              <Text className="mt-0.5 text-center text-[28px] font-bold text-white">{formatJod(spent_today)}</Text>
            </View>
          </View>
        </View>

        <View className={SCREEN_BODY_INSET_CLASS}>
          <View className="overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <Text className="text-base font-semibold" style={{ color: p.textOnCard }}>
              {goalTitle}
            </Text>
            <View className="mt-3 h-2.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: p.progressTrack }}>
              <View
                className="h-full rounded-full"
                style={{
                  width: `${goalProgress * 100}%`,
                  backgroundColor: p.accent,
                  minWidth: goalProgress > 0 ? 4 : 0,
                }}
              />
            </View>
            <Pressable
              onPress={() => navigation.navigate("Goals")}
              className="mt-4 self-end active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel="Open goals"
            >
              <Text className="text-sm font-semibold" style={{ color: p.accent }}>
                Check Your Goals🎯
              </Text>
            </Pressable>
          </View>

          <View className="overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <WeeklySavingsAnalytics values={weekBars} p={p} />
            <Pressable
              onPress={() => navigation.navigate("Analytics")}
              accessibilityRole="button"
              accessibilityLabel="Open analytics"
              className="mt-4 self-start active:opacity-70"
            >
              <Text className="text-sm font-semibold" style={{ color: p.accent }}>
                See Analytics →
              </Text>
            </Pressable>
          </View>

          <View className="overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <Text className="text-base font-bold" style={{ color: p.textOnCard }}>
              Ask AI
            </Text>
            <View className="mt-3 flex-row items-end gap-2">
              <TextInput
                className="min-h-[48px] flex-1 rounded-xl border px-3 py-2.5 text-[14px]"
                style={{
                  textAlignVertical: "top",
                  borderColor: p.borderSubtle,
                  backgroundColor: p.inputBg,
                  color: p.textOnCard,
                }}
                placeholder="Ask anything about your spending or goals…"
                placeholderTextColor={p.textMuted}
                value={askAiText}
                onChangeText={setAskAiText}
                multiline
                accessibilityLabel="Ask AI"
              />
              <Pressable
                onPress={submitAskAi}
                disabled={aiLoading}
                accessibilityRole="button"
                accessibilityLabel="Submit question"
                className="mb-0.5 h-11 w-11 items-center justify-center rounded-full active:opacity-85"
                style={{ backgroundColor: p.accent, opacity: aiLoading ? 0.65 : 1 }}
              >
                {aiLoading ? (
                  <ActivityIndicator color="#1A1A1A" size="small" />
                ) : (
                  <Ionicons name="arrow-forward" size={22} color="#1A1A1A" />
                )}
              </Pressable>
            </View>

            {(streamed.length > 0 || aiStreamOn) && (
              <View
                className="mt-4 min-h-[120px] rounded-xl border px-3 py-3"
                style={{ borderColor: p.borderSubtle, backgroundColor: p.inputBg }}
              >
                <Text className="text-[13px] leading-[20px]" style={{ color: p.textOnCard }}>
                  {streamed}
                  {aiLoading ? "" : aiStreamOn && streamed.length < aiFullReply.length ? "▍" : ""}
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
