import { Platform } from "react-native";
import { expoNotificationsSafeToImport } from "./notificationsEnvironment";

const PREFIX = "haweshly-custom-";

export type CustomReminder = { id: string; hour: number; minute: number };

function clampHour(n: number) {
  if (Number.isNaN(n)) return 0;
  return Math.min(23, Math.max(0, Math.floor(n)));
}

function clampMinute(n: number) {
  if (Number.isNaN(n)) return 0;
  return Math.min(59, Math.max(0, Math.floor(n)));
}

export async function cancelAllCustomReminders(): Promise<void> {
  if (!expoNotificationsSafeToImport()) return;
  const Notifications = await import("expo-notifications");
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of scheduled) {
    const id = n.identifier;
    if (typeof id === "string" && id.startsWith(PREFIX)) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
  }
}

export type SyncCustomReminderResult =
  | { ok: true }
  | { ok: false; reason: "unsafe" | "permission" };

/** Schedules one daily notification per reminder (local time). */
export async function syncCustomReminderNotifications(reminders: CustomReminder[]): Promise<SyncCustomReminderResult> {
  if (!expoNotificationsSafeToImport()) return { ok: false, reason: "unsafe" };
  const Notifications = await import("expo-notifications");
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return { ok: false, reason: "permission" };

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("haweshly-reminders", {
      name: "Haweshly reminders",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  await cancelAllCustomReminders();

  for (const r of reminders) {
    const hour = clampHour(r.hour);
    const minute = clampMinute(r.minute);
    const identifier = `${PREFIX}${r.id}`;
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title: "Haweshly",
        body: "Log today’s spending from your reminder — tap to open.",
        sound: undefined,
        data: { type: "reminder-spend" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(Platform.OS === "android" ? { channelId: "haweshly-reminders" } : {}),
      },
    });
  }

  return { ok: true };
}
