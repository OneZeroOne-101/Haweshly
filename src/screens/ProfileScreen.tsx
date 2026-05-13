import { FontAwesome5, Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAppPalette } from "../hooks/useAppPalette";
import { SCREEN_BODY_INSET_CLASS, SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import type { ProfileStackParamList } from "../navigation/types";
import { useAppStore } from "../store/useAppStore";
import { supabase } from "../lib/supabase";
import type { AppPalette } from "../theme/palettes";

function SettingsDivider({ p }: { p: AppPalette }) {
  return <View className="h-px" style={{ backgroundColor: p.borderSubtle }} />;
}

type ProfileNav = NativeStackNavigationProp<ProfileStackParamList, "ProfileHome">;

export function ProfileScreen() {
  const p = useAppPalette();
  const navigation = useNavigation<ProfileNav>();
  const username = useAppStore((s) => s.username);
  const isDarkMode = useAppStore((s) => s.isDarkMode);
  const setDarkMode = useAppStore((s) => s.setDarkMode);
  const logoutToLogin = useAppStore((s) => s.logoutToLogin);
  const addSalaryBonus = useAppStore((s) => s.addSalaryBonus);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [bonusDraft, setBonusDraft] = useState("");

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void (async () => {
        const { data: auth } = await supabase.auth.getUser();
        const uid = auth.user?.id;
        if (!uid) return;
        const { data: prof } = await supabase
          .from("profiles")
          .select("avatar_url,display_name")
          .eq("id", uid)
          .maybeSingle();
        if (cancelled) return;
        setAvatarUrl(prof?.avatar_url?.trim() ? prof.avatar_url.trim() : null);
        const dn = prof?.display_name?.trim();
        if (dn) useAppStore.getState().setUsername(dn);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const displayName = username.trim() || "User";

  const dateLine = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const iconMuted = p.isDark ? p.textOnCard : p.primary;

  const applyBonus = () => {
    const n = parseFloat(bonusDraft.replace(/,/g, ""));
    if (Number.isNaN(n) || n <= 0) {
      Alert.alert("Bonus", "Enter a positive number (JOD).");
      return;
    }
    addSalaryBonus(n);
    setBonusDraft("");
    setBonusOpen(false);
    Alert.alert("Bonus", `${n.toFixed(2)} JOD added to your spendable balance.`);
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
          <Text className="text-[13px] font-medium text-white/80">{dateLine}</Text>
          <Text className="mt-3 text-[32px] font-bold text-white">Profile</Text>

          <View className="mt-6 flex-row items-center">
            <View
              className="h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-white/15"
              accessibilityLabel="Profile photo"
            >
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} className="h-full w-full" resizeMode="cover" />
              ) : (
                <Ionicons name="person" size={34} color="#FFFFFF" />
              )}
            </View>
            <View className="ml-4 min-w-0 flex-1">
              <Text className="text-[20px] font-bold text-white" numberOfLines={1}>
                {displayName}
              </Text>
              <View className="mt-2 self-start rounded-full bg-white/25 px-3 py-1">
                <Text className="text-[12px] font-semibold text-white/95">Standard Member</Text>
              </View>
            </View>
          </View>
        </View>

        <View className={SCREEN_BODY_INSET_CLASS}>
          <View className="overflow-hidden rounded-[22px] px-1" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <Pressable
              onPress={() => navigation.navigate("EditProfile")}
              className="flex-row items-center px-4 py-4 active:opacity-80"
              style={{ backgroundColor: p.card }}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
            >
              <Ionicons name="create-outline" size={24} color={iconMuted} />
              <Text className="ml-3 flex-1 text-[15px] font-medium" style={{ color: p.textOnCard }}>
                Edit profile
              </Text>
              <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
            </Pressable>

            <SettingsDivider p={p} />

            <Pressable
              onPress={async () => {
                await supabase.auth.signOut();
                logoutToLogin();
              }}
              className="flex-row items-center px-4 py-4 active:opacity-80"
              style={{ backgroundColor: p.card }}
              accessibilityRole="button"
              accessibilityLabel="Change account"
            >
              <Ionicons name="person-circle-outline" size={24} color={iconMuted} />
              <Text className="ml-3 flex-1 text-[15px] font-medium" style={{ color: p.textOnCard }}>
                Change account
              </Text>
              <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
            </Pressable>

            <SettingsDivider p={p} />

            <Pressable
              onPress={() => navigation.navigate("AdjustReminders")}
              className="flex-row items-center px-4 py-4 active:opacity-80"
              style={{ backgroundColor: p.card }}
              accessibilityRole="button"
              accessibilityLabel="Adjust reminder"
            >
              <Ionicons name="alarm-outline" size={24} color={iconMuted} />
              <Text className="ml-3 flex-1 text-[15px] font-medium" style={{ color: p.textOnCard }}>
                Adjust reminder
              </Text>
              <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
            </Pressable>

            <SettingsDivider p={p} />

            <Pressable
              onPress={() => setBonusOpen(true)}
              className="flex-row items-center px-4 py-4 active:opacity-80"
              style={{ backgroundColor: p.card }}
              accessibilityRole="button"
              accessibilityLabel="Bonus"
            >
              <Ionicons name="gift-outline" size={24} color={iconMuted} />
              <Text className="ml-3 flex-1 text-[15px] font-medium" style={{ color: p.textOnCard }}>
                Bonus
              </Text>
              <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
            </Pressable>

            <SettingsDivider p={p} />

            <View className="flex-row items-center px-4 py-4">
              <FontAwesome5 name="brain" size={18} color={iconMuted} style={{ width: 24 }} />
              <Text className="ml-2 min-w-0 flex-1 pr-2 text-[14px] font-medium leading-[20px]" style={{ color: p.textOnCard }}>
                Reset AI insights (Clear History)
              </Text>
              <Pressable
                onPress={() => {}}
                className="mr-1 rounded-full px-2.5 py-1 active:opacity-80"
                style={{ backgroundColor: p.isDark ? "#2C2C2E" : "#E5E7EB" }}
                hitSlop={4}
              >
                <Text className="text-[11px] font-semibold" style={{ color: p.textMuted }}>
                  Clear History
                </Text>
              </Pressable>
              <Pressable onPress={() => {}} hitSlop={8} accessibilityLabel="Open reset options">
                <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
              </Pressable>
            </View>

            <SettingsDivider p={p} />

            <View className="flex-row items-center px-4 py-4">
              <Ionicons name="moon-outline" size={22} color={iconMuted} />
              <Text className="ml-3 flex-1 text-[15px] font-medium" style={{ color: p.textOnCard }}>
                Dark mode (on/off toggle)
              </Text>
              <Switch
                value={isDarkMode}
                onValueChange={setDarkMode}
                trackColor={{ false: "#D1D5DB", true: p.primary }}
                thumbColor={isDarkMode ? p.accent : "#F9FAFB"}
                ios_backgroundColor="#D1D5DB"
              />
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal visible={bonusOpen} transparent animationType="fade" onRequestClose={() => setBonusOpen(false)}>
        <Pressable className="flex-1 justify-center bg-black/50 px-6" onPress={() => setBonusOpen(false)}>
          <Pressable className="rounded-2xl p-5" style={{ backgroundColor: p.card }} onPress={(e) => e.stopPropagation()}>
            <Text className="text-lg font-bold" style={{ color: p.textOnCard }}>
              Salary bonus (JOD)
            </Text>
            <Text className="mt-1 text-[13px]" style={{ color: p.textMuted }}>
              Extra money on top of your normal salary — increases total current balance.
            </Text>
            <TextInput
              className="mt-4 rounded-xl border px-3 py-3 text-[16px]"
              style={{ borderColor: p.borderSubtle, color: p.textOnCard, backgroundColor: p.inputBg }}
              value={bonusDraft}
              onChangeText={setBonusDraft}
              placeholder="0.00"
              placeholderTextColor={p.textMuted}
              keyboardType="decimal-pad"
            />
            <View className="mt-5 flex-row gap-3">
              <Pressable
                onPress={() => {
                  setBonusOpen(false);
                  setBonusDraft("");
                }}
                className="flex-1 items-center rounded-xl border py-3"
                style={{ borderColor: p.borderSubtle }}
              >
                <Text style={{ color: p.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={applyBonus} className="flex-1 items-center rounded-xl py-3" style={{ backgroundColor: p.accent }}>
                <Text className="font-bold text-neutral-900">Add</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
