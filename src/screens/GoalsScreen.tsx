import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  LayoutAnimation,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppPalette } from "../hooks/useAppPalette";
import { SCREEN_BODY_INSET_CLASS, SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import { useAppStore } from "../store/useAppStore";

function formatJodAmount(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

type GoalRowProps = {
  goal: {
    id: string;
    title: string;
    target_amount: number;
    current_amount: number;
  };
  armedDeleteId: string | null;
  setArmedDeleteId: (id: string | null) => void;
  expandedFundsId: string | null;
  setExpandedFundsId: (id: string | null) => void;
  fundsDraft: string;
  setFundsDraft: (s: string) => void;
};

function GoalRow({
  goal,
  armedDeleteId,
  setArmedDeleteId,
  expandedFundsId,
  setExpandedFundsId,
  fundsDraft,
  setFundsDraft,
}: GoalRowProps) {
  const p = useAppPalette();
  const removeGoal = useAppStore((s) => s.removeGoal);
  const addFundsToGoal = useAppStore((s) => s.addFundsToGoal);
  const fundsOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (expandedFundsId !== goal.id) {
      fundsOpacity.setValue(0);
    }
  }, [expandedFundsId, goal.id, fundsOpacity]);

  const pct =
    goal.target_amount > 0 ? Math.min(100, Math.round((goal.current_amount / goal.target_amount) * 100)) : 0;
  const expanded = expandedFundsId === goal.id;

  const toggleFunds = () => {
    if (expanded) {
      Animated.timing(fundsOpacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(() =>
        setExpandedFundsId(null),
      );
      setFundsDraft("");
    } else {
      setExpandedFundsId(goal.id);
      setFundsDraft("");
      Animated.timing(fundsOpacity, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
  };

  const applyFunds = () => {
    const n = parseFloat(fundsDraft.replace(/,/g, ""));
    if (Number.isNaN(n) || n <= 0) {
      Alert.alert("Invalid amount", "Enter a positive number.");
      return;
    }
    const res = addFundsToGoal(goal.id, n);
    if (!res.ok) {
      Alert.alert("Cannot add funds", res.reason);
      return;
    }
    Animated.timing(fundsOpacity, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => {
      setExpandedFundsId(null);
      setFundsDraft("");
    });
  };

  const onPressClose = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (armedDeleteId === goal.id) {
      removeGoal(goal.id);
      setArmedDeleteId(null);
    } else {
      setArmedDeleteId(goal.id);
    }
  };

  const closeBg = armedDeleteId === goal.id ? "#FCA5A5" : p.isDark ? "#2C2C2E" : "#F3F4F6";
  const closeIcon = armedDeleteId === goal.id ? "#991B1B" : "#444";

  return (
    <View className="relative overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
      <Pressable
        onPress={onPressClose}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={armedDeleteId === goal.id ? "Confirm delete goal" : "Mark goal for deletion"}
        className="absolute left-3 top-3 z-10 rounded-full p-1.5"
        style={{ backgroundColor: closeBg }}
      >
        <Ionicons name="close" size={18} color={closeIcon} />
      </Pressable>

      <View className="flex-row items-center gap-3 pl-2 pr-8">
        <View className="h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: p.accent }}>
          <Ionicons name="flag" size={26} color="#1A1A1A" />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-[18px] font-bold" style={{ color: p.textOnCard }} numberOfLines={1}>
            {goal.title}
          </Text>
          <Text className="mt-1 text-[14px] leading-[20px]" style={{ color: p.textMuted }}>
            {formatJodAmount(goal.target_amount)} JOD target
          </Text>
        </View>
      </View>

      <View className="relative mt-5 h-10 overflow-hidden rounded-full" style={{ backgroundColor: p.primary }}>
        <View
          className="h-full justify-center overflow-hidden rounded-l-full"
          style={{
            width: `${pct}%`,
            backgroundColor: p.accent,
            minWidth: 0,
          }}
        />
        <View className="pointer-events-none absolute inset-0 items-center justify-center">
          <Text className="text-[13px] font-bold text-white">{pct}%</Text>
        </View>
      </View>

      <Text className="mt-3 text-[15px] font-bold" style={{ color: p.textOnCard }}>
        {formatJodAmount(goal.current_amount)} JOD / {formatJodAmount(goal.target_amount)} JOD saved.
      </Text>

      <View className="mt-6">
        <Pressable
          onPress={toggleFunds}
          className="self-stretch flex-row items-center justify-center gap-1.5 rounded-full py-3.5 active:opacity-85"
          style={{ backgroundColor: p.accent }}
        >
          <Text className="text-[14px] font-semibold text-neutral-900">Add Funds</Text>
          <Ionicons name="cash-outline" size={18} color="#1A1A1A" />
        </Pressable>
        <Animated.View style={{ opacity: fundsOpacity, overflow: "hidden" }} pointerEvents={expanded ? "auto" : "none"}>
          <View className="mt-3">
            <TextInput
              className="rounded-xl border px-3 py-2.5 text-[15px]"
              style={{
                borderColor: p.borderSubtle,
                backgroundColor: p.inputBg,
                color: p.textOnCard,
              }}
              placeholder="Amount (JOD)"
              placeholderTextColor={p.textMuted}
              keyboardType="decimal-pad"
              value={fundsDraft}
              onChangeText={setFundsDraft}
            />
            <Pressable
              onPress={applyFunds}
              className="mt-2 items-center rounded-xl py-2.5 active:opacity-85"
              style={{ backgroundColor: p.primary }}
            >
              <Text className="text-[14px] font-semibold text-white">Apply</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

export function GoalsScreen() {
  const p = useAppPalette();
  const goals = useAppStore((s) => s.goals);
  const addGoal = useAppStore((s) => s.addGoal);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newBudget, setNewBudget] = useState("");
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [expandedFundsId, setExpandedFundsId] = useState<string | null>(null);
  const [fundsDraft, setFundsDraft] = useState("");

  const saveNewGoal = () => {
    const t = newTitle.trim();
    const b = parseFloat(newBudget.replace(/,/g, ""));
    if (!t) {
      Alert.alert("Missing name", "Enter a goal name.");
      return;
    }
    if (Number.isNaN(b) || b <= 0) {
      Alert.alert("Invalid budget", "Enter a target budget greater than zero.");
      return;
    }
    addGoal(t, b);
    setNewTitle("");
    setNewBudget("");
    setShowAddModal(false);
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: p.background }} edges={["top"]}>
      <StatusBar style="light" />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View className={SCREEN_HEADER_CLASS} style={{ backgroundColor: p.primary }}>
          <Text className="text-[30px] font-bold leading-[36px] text-white">
            My{"\n"}Financial Goals
          </Text>
          <Text className="mt-3 max-w-[92%] text-[15px] leading-[22px]" style={{ color: p.mutedOnPrimary }}>
            Track and manage your savings targets.
          </Text>
        </View>

        <View className={SCREEN_BODY_INSET_CLASS}>
          <View className="overflow-hidden rounded-[22px] px-5 py-5" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <Pressable
              onPress={() => setShowAddModal(true)}
              className="flex-row items-center gap-3 active:opacity-80"
              accessibilityRole="button"
              accessibilityLabel="Add new goal"
            >
              <View className="h-14 w-14 items-center justify-center rounded-full" style={{ backgroundColor: p.accent }}>
                <Ionicons name="add" size={30} color="#1A1A1A" />
              </View>
              <Text className="flex-1 text-[18px] font-bold" style={{ color: p.textOnCard }}>
                Add New Goal
              </Text>
            </Pressable>
            <Text className="mt-4 pl-[68px] text-[14px] leading-[20px]" style={{ color: p.textMuted }}>
              Define a new purchasing target.
            </Text>
          </View>

          {goals.map((g, gi) => (
            <GoalRow
              key={`goal-${gi}-${g.id}`}
              goal={g}
              armedDeleteId={armedDeleteId}
              setArmedDeleteId={setArmedDeleteId}
              expandedFundsId={expandedFundsId}
              setExpandedFundsId={setExpandedFundsId}
              fundsDraft={fundsDraft}
              setFundsDraft={setFundsDraft}
            />
          ))}
        </View>
      </ScrollView>

      <Modal visible={showAddModal} animationType="slide" transparent>
        <View className="flex-1 justify-end bg-black/50">
          <View className="rounded-t-3xl px-5 pb-10 pt-6" style={{ backgroundColor: p.card }}>
            <Text className="text-[18px] font-bold" style={{ color: p.textOnCard }}>
              New goal
            </Text>
            <Text className="mt-1 text-[14px]" style={{ color: p.textMuted }}>
              Name and target budget
            </Text>
            <Text className="mt-5 text-[13px] font-semibold" style={{ color: p.textMuted }}>
              Name
            </Text>
            <TextInput
              className="mt-1 rounded-xl border px-3 py-3 text-[16px]"
              style={{
                borderColor: p.borderSubtle,
                backgroundColor: p.inputBg,
                color: p.textOnCard,
              }}
              placeholder="Goal name"
              placeholderTextColor={p.textMuted}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <Text className="mt-4 text-[13px] font-semibold" style={{ color: p.textMuted }}>
              Goal budget (JOD)
            </Text>
            <TextInput
              className="mt-1 rounded-xl border px-3 py-3 text-[16px]"
              style={{
                borderColor: p.borderSubtle,
                backgroundColor: p.inputBg,
                color: p.textOnCard,
              }}
              placeholder="0.00"
              placeholderTextColor={p.textMuted}
              keyboardType="decimal-pad"
              value={newBudget}
              onChangeText={setNewBudget}
            />
            <View className="mt-8 flex-row gap-3">
              <Pressable
                onPress={() => {
                  setShowAddModal(false);
                  setNewTitle("");
                  setNewBudget("");
                }}
                className="flex-1 items-center rounded-2xl border py-3.5 active:opacity-80"
                style={{ borderColor: p.borderSubtle }}
              >
                <Text className="font-semibold" style={{ color: p.textOnCard }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                onPress={saveNewGoal}
                className="flex-1 items-center rounded-2xl py-3.5 active:opacity-90"
                style={{ backgroundColor: p.accent }}
              >
                <Text className="font-bold text-neutral-900">Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
