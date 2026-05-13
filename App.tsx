import "./global.css";

import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { NavigationContainer, DarkTheme, DefaultTheme } from "@react-navigation/native";
import type { Session } from "@supabase/supabase-js";
import { SpendDiaryModal } from "./src/components/SpendDiaryModal";
import { ReminderSpendCaptureModal } from "./src/components/ReminderSpendCaptureModal";
import { AuthStack } from "./src/navigation/AuthStack";
import { RootTabs } from "./src/navigation/RootTabs";
import { expoNotificationsSafeToImport } from "./src/lib/notificationsEnvironment";
import { loadAuthPersistencePreference, subscribeSupabaseClientReplaced, supabase } from "./src/lib/supabase";
import { useAppStore } from "./src/store/useAppStore";
import { useAppPalette } from "./src/hooks/useAppPalette";

export default function App() {
  const hydrated = useHydrated();
  const [authBoot, setAuthBoot] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseClientEpoch, setSupabaseClientEpoch] = useState(0);
  const p = useAppPalette();
  const spendDiaryPromptOpen = useAppStore((s) => s.spendDiaryPromptOpen);
  const closeSpendDiaryPrompt = useAppStore((s) => s.closeSpendDiaryPrompt);
  const reminderSpendOpen = useAppStore((s) => s.reminder_spend_capture_open);
  const closeReminderSpendCapture = useAppStore((s) => s.closeReminderSpendCapture);
  const notificationResponseSubRef = useRef<{ remove: () => void } | undefined>(undefined);
  const notificationReceivedSubRef = useRef<{ remove: () => void } | undefined>(undefined);

  useEffect(() => subscribeSupabaseClientReplaced(() => setSupabaseClientEpoch((n) => n + 1)), []);

  useEffect(() => {
    if (!expoNotificationsSafeToImport()) {
      return;
    }
    let cancelled = false;
    notificationResponseSubRef.current?.remove();
    notificationResponseSubRef.current = undefined;
    notificationReceivedSubRef.current?.remove();
    notificationReceivedSubRef.current = undefined;

    void (async () => {
      const Notifications = await import("expo-notifications");
      if (cancelled) return;
      notificationResponseSubRef.current = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as { type?: string } | undefined;
        if (data?.type === "spend-diary") {
          useAppStore.getState().openSpendDiaryPrompt();
        } else if (data?.type === "reminder-spend") {
          useAppStore.getState().openReminderSpendCapture();
        }
      });

      notificationReceivedSubRef.current = Notifications.addNotificationReceivedListener((notification) => {
        const data = notification.request.content.data as { type?: string } | undefined;
        if (data?.type === "reminder-spend") {
          useAppStore.getState().openReminderSpendCapture();
        }
      });

      const uid = session?.user?.id;
      if (uid) {
        const { registerSpendDiaryReminder } = await import("./src/lib/spendDiaryNotifications");
        if (!cancelled) await registerSpendDiaryReminder();
      }

      if (uid && !cancelled) {
        const last = await Notifications.getLastNotificationResponseAsync();
        if (!last || cancelled) return;
        const data = last.notification.request.content.data as { type?: string } | undefined;
        if (data?.type === "spend-diary") {
          useAppStore.getState().openSpendDiaryPrompt();
          await Notifications.clearLastNotificationResponseAsync().catch(() => {});
        } else if (data?.type === "reminder-spend") {
          useAppStore.getState().openReminderSpendCapture();
          await Notifications.clearLastNotificationResponseAsync().catch(() => {});
        }
      }
    })();

    return () => {
      cancelled = true;
      notificationResponseSubRef.current?.remove();
      notificationResponseSubRef.current = undefined;
      notificationReceivedSubRef.current?.remove();
      notificationReceivedSubRef.current = undefined;
    };
  }, [session?.user?.id]);

  const navTheme = useMemo(
    () =>
      p.isDark
        ? {
            ...DarkTheme,
            colors: {
              ...DarkTheme.colors,
              background: p.background,
              card: p.background,
              text: p.textOnCard,
              border: "transparent",
              primary: p.accent,
            },
          }
        : {
            ...DefaultTheme,
            colors: {
              ...DefaultTheme.colors,
              background: p.background,
              card: p.background,
              text: p.primary,
              border: "transparent",
              primary: p.primary,
            },
          },
    [p],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await loadAuthPersistencePreference();
      if (cancelled) return;
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      setSession(data.session ?? null);
      setAuthBoot(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authBoot) return;
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setSession(data.session ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [authBoot, supabaseClientEpoch]);

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    void (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("display_name,username,monthly_salary")
        .eq("id", uid)
        .maybeSingle();
      if (error || !data) return;
      const name = (data.display_name?.trim() || data.username?.trim() || "User").trim();
      const salary =
        data.monthly_salary != null && data.monthly_salary !== ""
          ? parseFloat(String(data.monthly_salary))
          : 0;
      useAppStore.getState().setUsername(name);
      if (!Number.isNaN(salary) && salary > 0) {
        useAppStore.getState().setMonthlySalary(salary);
      }
    })();
  }, [session?.user?.id]);

  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) {
      void import("./src/lib/customReminders").then((m) => m.cancelAllCustomReminders());
      return;
    }
    if (!expoNotificationsSafeToImport()) return;
    let cancelled = false;
    void import("./src/lib/customReminders").then(async (m) => {
      if (cancelled) return;
      await m.syncCustomReminderNotifications(useAppStore.getState().custom_reminders);
    });
    return () => {
      cancelled = true;
    };
  }, [session?.user?.id]);

  /** Android Expo Go: native scheduling is disabled; poll clock so the spend modal can open while the app is open. */
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    if (expoNotificationsSafeToImport()) return;

    const fired = new Set<string>();
    const tick = () => {
      const reminders = useAppStore.getState().custom_reminders;
      if (!reminders.length) return;
      const now = new Date();
      const h = now.getHours();
      const mi = now.getMinutes();
      const y = now.getFullYear();
      const mo = now.getMonth();
      const d = now.getDate();
      for (const r of reminders) {
        if (r.hour !== h || r.minute !== mi) continue;
        const key = `${r.id}-${y}-${mo}-${d}-${h}-${mi}`;
        if (fired.has(key)) continue;
        fired.add(key);
        useAppStore.getState().openReminderSpendCapture();
        break;
      }
    };
    const id = setInterval(tick, 12_000);
    tick();
    return () => clearInterval(id);
  }, [session?.user?.id]);

  /** After midnight (local date change), zero `spent_today` without waiting for a new purchase. */
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) return;
    const touch = () => {
      useAppStore.getState().touchMonthlyBudgetCycle();
      useAppStore.getState().touchSpendTodayCalendar();
    };
    touch();
    const id = setInterval(touch, 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") touch();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [session?.user?.id]);

  if (!hydrated || !authBoot) {
    return (
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <View className="flex-1 items-center justify-center bg-background">
            <ActivityIndicator size="large" />
          </View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationContainer theme={navTheme}>{session ? <RootTabs /> : <AuthStack />}</NavigationContainer>
        {session ? (
          <>
            <SpendDiaryModal visible={spendDiaryPromptOpen} onClose={closeSpendDiaryPrompt} />
            <ReminderSpendCaptureModal visible={reminderSpendOpen} onClose={closeReminderSpendCapture} />
          </>
        ) : null}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function useHydrated() {
  const [hydrated, setHydrated] = useState(() => useAppStore.persist.hasHydrated());

  useEffect(() => {
    let cancelled = false;
    if (useAppStore.persist.hasHydrated()) {
      setHydrated(true);
      return () => {
        cancelled = true;
      };
    }
    const unsub = useAppStore.persist.onFinishHydration(() => {
      if (!cancelled) setHydrated(true);
    });
    const fallback = setTimeout(() => {
      if (!cancelled && !useAppStore.persist.hasHydrated()) {
        setHydrated(true);
      }
    }, 2000);
    return () => {
      cancelled = true;
      unsub();
      clearTimeout(fallback);
    };
  }, []);

  return hydrated;
}
