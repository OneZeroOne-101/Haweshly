import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Line, Polyline } from "react-native-svg";
import { useFocusEffect } from "@react-navigation/native";
import { useAppPalette } from "../hooks/useAppPalette";
import { useTypewriterText } from "../hooks/useTypewriterText";
import { SCREEN_BODY_INSET_CLASS, SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import { useAppStore } from "../store/useAppStore";
import type { AppPalette } from "../theme/palettes";
import { addDaysYmd, parseYmd } from "../lib/dateYmd";
import { ensureSavingsCycleCurrent, fetchSavingsSeriesForCycle } from "../lib/savingsCycle";
import { fetchTopSpendDescriptions, mergeSpendByLabel } from "../lib/spendAggregates";
import { invokeGeminiProxy } from "../lib/geminiProxy";

function formatTickDate(ymd: string) {
  return parseYmd(ymd).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function SectionCard({ children, p }: { children: ReactNode; p: AppPalette }) {
  return (
    <View className="overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
      {children}
    </View>
  );
}

function SavingsCycleLineChart({
  series,
  cycleStartYmd,
  width,
  p,
  isDark,
}: {
  series: number[];
  cycleStartYmd: string;
  width: number;
  p: AppPalette;
  isDark: boolean;
}) {
  const H = 220;
  const padL = 44;
  const padR = 12;
  const padT = 14;
  const padB = 36;
  const innerW = Math.max(width - padL - padR, 40);
  const innerH = H - padT - padB;
  const maxY = Math.max(...series, 1e-9);
  const hasData = series.some((v) => v > 0);

  const originX = padL;
  const originY = H - padB;
  const topY = padT;
  const rightX = padL + innerW;

  const axisStroke = isDark ? "rgba(243,244,246,0.35)" : "rgba(26,60,52,0.35)";
  const gridStroke = isDark ? "rgba(255,255,255,0.08)" : "rgba(26,60,52,0.08)";

  const pts = series.map((v, i) => {
    const x = originX + (series.length <= 1 ? innerW / 2 : (i / (series.length - 1)) * innerW);
    const y = originY - (v / maxY) * innerH;
    return { x, y };
  });
  const pointsStr = hasData ? pts.map((pt) => `${pt.x},${pt.y}`).join(" ") : "";

  const gridLines = [0.25, 0.5, 0.75].map((t, gi) => {
    const y = originY - t * innerH;
    return <Line key={`savings-grid-${gi}-${t}`} x1={originX} y1={y} x2={rightX} y2={y} stroke={gridStroke} strokeWidth={1} />;
  });

  const tickIdx = [0, 15, 30];
  const tickLabels = tickIdx.map((d) => addDaysYmd(cycleStartYmd, d));

  const yLabelStyle = { color: p.textMuted, fontSize: 10 } as const;
  const yTicks = [
    { label: maxY.toFixed(2), top: topY + 2 },
    { label: (maxY / 2).toFixed(2), top: originY - innerH / 2 - 8 },
    { label: "0", top: originY - 14 },
  ];

  return (
    <View>
      <View style={{ width, height: H, position: "relative" }}>
        {yTicks.map((yt, i) => (
          <Text
            key={`analytics-chart-ylabel-slot-${i}`}
            style={[
              yLabelStyle,
              { position: "absolute", left: 2, top: yt.top, width: padL - 6 },
            ]}
            numberOfLines={1}
          >
            {yt.label}
          </Text>
        ))}
        <Svg width={width} height={H}>
          {gridLines}
          <Line x1={originX} y1={topY} x2={originX} y2={originY} stroke={axisStroke} strokeWidth={2} />
          <Line x1={originX} y1={originY} x2={rightX} y2={originY} stroke={axisStroke} strokeWidth={2} />
          {hasData ? (
            <Polyline
              points={pointsStr}
              fill="none"
              stroke={p.accent}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
        </Svg>
      </View>
      <View className="flex-row justify-between pl-11 pr-2" style={{ marginTop: -26 }}>
        {tickLabels.map((ymd, xi) => (
          <Text key={`analytics-chart-xtick-${xi}-${ymd}`} className="text-[10px] font-medium" style={{ color: p.textMuted }}>
            {formatTickDate(ymd)}
          </Text>
        ))}
      </View>
      <Text className="mt-1 pl-11 text-[10px]" style={{ color: p.textMuted }}>
        X: calendar date (day 0 = first day in this cycle). Y: JOD saved into goals that day. After day 30, the cycle
        restarts.
      </Text>
    </View>
  );
}

function CategorySpendBarsFromRows({ rows, p }: { rows: { label: string; amount: number }[]; p: AppPalette }) {
  if (rows.length === 0) {
    return (
      <Text className="py-6 text-center text-[14px]" style={{ color: p.textMuted }}>
        Log purchases from the reminder spend popup (forest screen) or the spend diary — your top five item names
        (grouped) will appear here.
      </Text>
    );
  }
  const max = Math.max(...rows.map((c) => c.amount), 1);
  return (
    <View className="gap-3">
      {rows.map((row, ri) => {
        const pct = (row.amount / max) * 100;
        return (
          <View key={`analytics-spend-row-${ri}-${row.label}`}>
            <View className="mb-1 flex-row items-center justify-between">
              <Text className="text-[13px] font-semibold" style={{ color: p.textOnCard }}>
                {row.label}
              </Text>
              <Text className="text-[12px] font-medium" style={{ color: p.textMuted }}>
                {row.amount.toFixed(2)} JOD
              </Text>
            </View>
            <View className="h-2.5 overflow-hidden rounded-full" style={{ backgroundColor: p.progressTrack }}>
              <View
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: p.accent, minWidth: pct > 0 ? 4 : 0 }}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function AnalyticsScreen() {
  const p = useAppPalette();
  const { width: screenW } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);

  const goals = useAppStore((s) => s.goals);
  const setSpendCategories = useAppStore((s) => s.setSpendCategories);

  const [chartW, setChartW] = useState(Math.max(screenW - 80, 200));
  const [cycleStart, setCycleStart] = useState<string | null>(null);
  const [series, setSeries] = useState<number[]>(Array(31).fill(0));
  const [topSpend, setTopSpend] = useState<{ label: string; amount: number }[]>([]);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiFull, setAiFull] = useState("");
  const [aiOn, setAiOn] = useState(false);
  const aiShown = useTypewriterText(aiFull, aiOn, 10);

  const onChartLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setChartW(w);
  };

  const loadData = useCallback(async () => {
    const start = await ensureSavingsCycleCurrent();
    setCycleStart(start);
    if (start) {
      const s = await fetchSavingsSeriesForCycle(start);
      setSeries(s);
    }
    const remote = await fetchTopSpendDescriptions(5);
    const localCats = useAppStore.getState().spend_categories;
    if (remote.length > 0) {
      setTopSpend(remote);
      setSpendCategories(remote.map((t) => ({ label: t.label, amount: t.amount })));
    } else if (localCats.length > 0) {
      const merged = mergeSpendByLabel(localCats).slice(0, 5);
      setTopSpend(merged);
    } else {
      setTopSpend([]);
      setSpendCategories([]);
    }
  }, [setSpendCategories]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData]),
  );

  const scrollToAi = () => {
    scrollRef.current?.scrollToEnd({ animated: true });
  };

  const runAiPlan = async () => {
    setAiLoading(true);
    setAiOn(false);
    setAiFull("");
    try {
      const spendSummary =
        topSpend.map((t) => `${t.label}: ${t.amount.toFixed(2)} JOD`).join("; ") || "No spend diary entries yet.";
      const goalsSummary =
        goals
          .map((g) => `${g.title}: saved ${g.current_amount.toFixed(2)} / target ${g.target_amount.toFixed(2)} JOD`)
          .join("; ") || "No goals yet.";
      const prompt = `You are a practical savings coach. The user spends on: ${spendSummary}. Their goals: ${goalsSummary}. Propose a concise, realistic plan (short bullet list) to reduce waste and reach goal targets faster. Plain text only, no JSON.`;
      const text = await invokeGeminiProxy(prompt);
      setAiFull(text);
      setAiOn(true);
    } catch (e) {
      setAiFull(e instanceof Error ? e.message : "AI error");
      setAiOn(true);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: p.background }} edges={["top"]}>
      <StatusBar style="light" />
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}
      >
        <View className={SCREEN_HEADER_CLASS} style={{ backgroundColor: p.primary }}>
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={scrollToAi}
              className="flex-shrink-0 flex-row items-center gap-1.5 rounded-full px-4 py-2.5 active:opacity-85"
              style={{ backgroundColor: p.accent }}
              accessibilityRole="button"
              accessibilityLabel="Jump to AI solution"
            >
              <Ionicons name="sparkles" size={16} color="#1A1A1A" />
              <Text className="text-[14px] font-bold text-neutral-900">Results</Text>
            </Pressable>
            <Text className="min-w-0 flex-1 text-right text-[22px] font-bold leading-[28px] text-white">
              See What AI{"\n"}discovered about you
            </Text>
          </View>
        </View>

        <View className={SCREEN_BODY_INSET_CLASS}>
          <SectionCard p={p}>
            <Text className="text-[17px] font-bold" style={{ color: p.textOnCard }}>
              Your Saving Behaviour
            </Text>
            <View className="mt-4" onLayout={onChartLayout}>
              {cycleStart ? (
                <SavingsCycleLineChart
                  series={series}
                  cycleStartYmd={cycleStart}
                  width={chartW}
                  p={p}
                  isDark={p.isDark}
                />
              ) : (
                <Text style={{ color: p.textMuted }}>Loading cycle…</Text>
              )}
            </View>
          </SectionCard>

          <SectionCard p={p}>
            <Text className="text-[17px] font-bold" style={{ color: p.textOnCard }}>
              What you spend your money on:
            </Text>
            <Text className="mt-1 text-[12px]" style={{ color: p.textMuted }}>
              Top 5 from your spend diary and reminder popup lines (saved per item). Same names are grouped.
            </Text>
            <View className="mt-4">
              <CategorySpendBarsFromRows rows={topSpend} p={p} />
            </View>
          </SectionCard>

          <SectionCard p={p}>
            <Text className="text-[17px] font-bold" style={{ color: p.textOnCard }}>
              AI solution
            </Text>
            <Text className="mt-1 text-[12px]" style={{ color: p.textMuted }}>
              Uses Gemini with your top spend categories and current goals to suggest a savings plan.
            </Text>
            <Pressable
              onPress={runAiPlan}
              disabled={aiLoading}
              className="mt-4 flex-row items-center justify-center gap-2 rounded-2xl py-3.5 active:opacity-90"
              style={{ backgroundColor: p.accent, opacity: aiLoading ? 0.7 : 1 }}
            >
              {aiLoading ? <ActivityIndicator color="#1A1A1A" /> : <Ionicons name="flash" size={20} color="#1A1A1A" />}
              <Text className="text-[15px] font-bold text-neutral-900">
                {aiLoading ? "Generating…" : "Generate savings plan"}
              </Text>
            </Pressable>
            {(aiShown.length > 0 || aiOn) && (
              <View
                className="mt-4 min-h-[140px] rounded-xl border px-3 py-3"
                style={{ borderColor: p.borderSubtle, backgroundColor: p.inputBg }}
              >
                <Text className="text-[14px] leading-[21px]" style={{ color: p.textOnCard }}>
                  {aiShown}
                  {!aiLoading && aiOn && aiShown.length < aiFull.length ? "▍" : ""}
                </Text>
              </View>
            )}
          </SectionCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
