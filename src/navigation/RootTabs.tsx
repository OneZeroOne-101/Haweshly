import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { View } from "react-native";
import { useAppPalette } from "../hooks/useAppPalette";
import { AnalyticsScreen } from "../screens/AnalyticsScreen";
import { GoalsScreen } from "../screens/GoalsScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { ProfileStackNavigator } from "./ProfileStack";
import type { RootTabParamList } from "./types";

const Tab = createBottomTabNavigator<RootTabParamList>();

export function RootTabs() {
  const p = useAppPalette();
  const activeLine = p.isDark ? "#FFFFFF" : p.primary;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: p.isDark ? p.accent : p.primary,
        tabBarInactiveTintColor: p.tabInactive,
        tabBarStyle: {
          backgroundColor: p.background,
          borderTopColor: p.tabBorder,
          paddingTop: 4,
          height: 66,
        },
        tabBarIconStyle: { marginBottom: 4 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600", marginTop: 2 },
      }}
    >
        <Tab.Screen
          name="Home"
          component={HomeScreen}
          options={{
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={focused ? "home" : "home-outline"} color={color} focused={focused} activeLine={activeLine} />
            ),
          }}
        />
        <Tab.Screen
          name="Goals"
          component={GoalsScreen}
          options={{
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={focused ? "flag" : "flag-outline"} color={color} focused={focused} activeLine={activeLine} />
            ),
          }}
        />
        <Tab.Screen
          name="Analytics"
          component={AnalyticsScreen}
          options={{
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name={focused ? "bar-chart" : "bar-chart-outline"}
                color={color}
                focused={focused}
                activeLine={activeLine}
              />
            ),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileStackNavigator}
          options={{
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name={focused ? "person" : "person-outline"}
                color={color}
                focused={focused}
                activeLine={activeLine}
              />
            ),
          }}
        />
    </Tab.Navigator>
  );
}

function TabIcon({
  name,
  color,
  focused,
  activeLine,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
  activeLine: string;
}) {
  return (
    <View className="items-center justify-end" style={{ height: 44 }}>
      {focused ? (
        <View
          style={{
            width: 22,
            height: 3,
            borderRadius: 2,
            backgroundColor: activeLine,
            marginBottom: 4,
          }}
        />
      ) : (
        <View style={{ height: 7, marginBottom: 0 }} />
      )}
      <Ionicons name={name} size={22} color={color} />
    </View>
  );
}
