import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerSpendDiaryReminder(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") {
    return false;
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("haweshly-default", {
      name: "Haweshly",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  await Notifications.cancelScheduledNotificationAsync("haweshly-spend-diary").catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: "haweshly-spend-diary",
    content: {
      title: "Haweshly",
      body: "What did you buy today — and how much (JOD)? Tap to log your top purchases.",
      sound: undefined,
      data: { type: "spend-diary" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 17,
      minute: 0,
      ...(Platform.OS === "android" ? { channelId: "haweshly-default" } : {}),
    },
  });

  return true;
}
