import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { AdjustRemindersScreen } from "../screens/AdjustRemindersScreen";
import { EditProfileScreen } from "../screens/EditProfileScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import type { ProfileStackParamList } from "./types";

const Stack = createNativeStackNavigator<ProfileStackParamList>();

export function ProfileStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ProfileHome" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="AdjustReminders" component={AdjustRemindersScreen} />
    </Stack.Navigator>
  );
}
