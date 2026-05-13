import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

/**
 * On Android Expo Go (SDK 53+), importing `expo-notifications` triggers push token registration and throws
 * ("remote notifications … removed from Expo Go"). Use a development build for scheduled reminders there.
 */
export function expoNotificationsSafeToImport(): boolean {
  if (Platform.OS !== "android") return true;
  return Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}
