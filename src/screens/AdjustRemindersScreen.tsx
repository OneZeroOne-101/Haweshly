import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ProfileStackParamList } from "../navigation/types";
import { useAppPalette } from "../hooks/useAppPalette";
import { SCREEN_BODY_INSET_CLASS, SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import { useAppStore } from "../store/useAppStore";
import type { AppPalette } from "../theme/palettes";
import type { CustomReminder } from "../lib/customReminders";
import { syncCustomReminderNotifications } from "../lib/customReminders";

type Props = NativeStackScreenProps<ProfileStackParamList, "AdjustReminders">;

/** Editable row: time is always plain strings (never round-tripped through numbers while typing). */
type LocalReminderRow = {
  id: string;
  hourStr: string;
  minuteStr: string;
};

function newReminderId() {
  return `r_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function Divider({ p }: { p: AppPalette }) {
  return <View className="h-px" style={{ backgroundColor: p.borderSubtle }} />;
}

function fromSaved(r: CustomReminder): LocalReminderRow {
  return {
    id: r.id,
    hourStr: String(Math.min(23, Math.max(0, r.hour))).padStart(2, "0"),
    minuteStr: String(Math.min(59, Math.max(0, r.minute))).padStart(2, "0"),
  };
}

function toCustomReminder(r: LocalReminderRow): CustomReminder {
  const hourDigits = r.hourStr.replace(/\D/g, "").slice(0, 2);
  const minuteDigits = r.minuteStr.replace(/\D/g, "").slice(0, 2);
  const hour = hourDigits === "" ? 0 : Math.min(23, Math.max(0, parseInt(hourDigits, 10) || 0));
  const minute = minuteDigits === "" ? 0 : Math.min(59, Math.max(0, parseInt(minuteDigits, 10) || 0));
  return { id: r.id, hour, minute };
}

function initialReminderRows(saved: CustomReminder[]): LocalReminderRow[] {
  if (saved.length > 0) return saved.map(fromSaved);
  return [{ id: newReminderId(), hourStr: "17", minuteStr: "00" }];
}

export function AdjustRemindersScreen({ navigation }: Props) {
  const p = useAppPalette();
  const setCustomReminders = useAppStore((s) => s.setCustomReminders);
  const [rows, setRows] = useState<LocalReminderRow[]>(() => initialReminderRows(useAppStore.getState().custom_reminders));
  const [busy, setBusy] = useState(false);

  const addRow = () => {
    setRows((prev) => [...prev, { id: newReminderId(), hourStr: "17", minuteStr: "00" }]);
  };

  const updateRowStr = (id: string, key: "hourStr" | "minuteStr", text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 2);
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [key]: digits } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const submit = useCallback(async () => {
    setBusy(true);
    try {
      const merged = rows.map(toCustomReminder);
      setCustomReminders(merged);
      const sync = await syncCustomReminderNotifications(merged);
      if (!sync.ok) {
        Alert.alert(
          "Reminders",
          sync.reason === "unsafe"
            ? "Android Expo Go cannot schedule local notifications for this app. Use a development build or a standalone install for system alerts. If you stay on Expo Go, keep Haweshly open around your reminder time — you will still get the spending prompt in the app."
            : "Notifications are off for Haweshly. Turn them on in system settings, then open Adjust reminder and tap Submit again.",
          [{ text: "OK" }],
        );
      }
      navigation.goBack();
    } finally {
      setBusy(false);
    }
  }, [navigation, rows, setCustomReminders]);

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: p.background }} edges={["top"]}>
      <StatusBar style="light" />
      <View className={SCREEN_HEADER_CLASS} style={{ backgroundColor: p.primary }}>
        <Pressable onPress={() => navigation.goBack()} className="mb-3 flex-row items-center gap-2 self-start py-1 active:opacity-80">
          <Ionicons name="chevron-back" size={22} color="#fff" />
          <Text className="text-[16px] font-semibold text-white">Back</Text>
        </Pressable>
        <Text className="text-[28px] font-bold text-white">Adjust reminder</Text>
        <Text className="mt-2 text-[14px] leading-[20px] text-white/80">
          Daily at this time on your phone (24h clock — 00:00 is midnight). The next alert is when the clock next
          reaches that time, not right after Submit. Example: if it is afternoon and you chose 00:00, expect the
          reminder around midnight.
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 120, paddingTop: 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <View className={SCREEN_BODY_INSET_CLASS}>
          <View className="overflow-hidden rounded-[22px] px-1" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            {rows.length === 0 ? (
              <Text className="px-4 py-6 text-center text-[14px]" style={{ color: p.textMuted }}>
                Tap + to add a reminder (hour and minutes).
              </Text>
            ) : (
              rows.map((r, i) => (
                <View key={r.id}>
                  {i > 0 ? <Divider p={p} /> : null}
                  <View className={`px-4 py-4 ${i === 0 ? "mt-2" : ""}`}>
                    <Text className="text-[13px] font-semibold" style={{ color: p.textMuted }}>
                      Reminder #{i + 1}
                    </Text>
                    <View className="mt-3 flex-row items-center gap-2">
                      <Text className="text-[13px]" style={{ color: p.textOnCard }}>
                        Time
                      </Text>
                      <TextInput
                        className="min-w-[48px] rounded-lg border px-2 py-2 text-center text-[15px] font-semibold"
                        style={{
                          borderColor: p.borderSubtle,
                          backgroundColor: p.inputBg,
                          color: p.textOnCard,
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                        value={r.hourStr}
                        onChangeText={(t) => updateRowStr(r.id, "hourStr", t)}
                      />
                      <Text className="text-lg font-bold" style={{ color: p.textOnCard }}>
                        :
                      </Text>
                      <TextInput
                        className="min-w-[48px] rounded-lg border px-2 py-2 text-center text-[15px] font-semibold"
                        style={{
                          borderColor: p.borderSubtle,
                          backgroundColor: p.inputBg,
                          color: p.textOnCard,
                        }}
                        keyboardType="number-pad"
                        maxLength={2}
                        value={r.minuteStr}
                        onChangeText={(t) => updateRowStr(r.id, "minuteStr", t)}
                      />
                      <Pressable
                        onPress={() => removeRow(r.id)}
                        className="ml-auto rounded-full p-2 active:opacity-70"
                        hitSlop={8}
                        accessibilityLabel="Remove reminder"
                      >
                        <Ionicons name="trash-outline" size={20} color="#DC2626" />
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))
            )}
            <Divider p={p} />
            <Pressable
              onPress={addRow}
              className="flex-row items-center justify-center gap-2 py-4 active:opacity-80"
              style={{ backgroundColor: p.card }}
            >
              <View
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: p.accent }}
              >
                <Ionicons name="add" size={26} color="#1A1A1A" />
              </View>
              <Text className="text-[15px] font-semibold" style={{ color: p.textOnCard }}>
                Add reminder
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <View
        className="absolute bottom-0 left-0 right-0 border-t px-5 py-4"
        style={{ backgroundColor: p.card, borderColor: p.borderSubtle }}
      >
        <Pressable
          onPress={submit}
          disabled={busy}
          className="self-start rounded-2xl px-8 py-3.5 active:opacity-90"
          style={{ backgroundColor: p.accent, opacity: busy ? 0.7 : 1 }}
        >
          {busy ? (
            <ActivityIndicator color="#1A1A1A" />
          ) : (
            <Text className="text-[16px] font-bold text-neutral-900">Submit</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
