import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AuthStackParamList } from "../navigation/types";
import {
  isSupabaseConfigured,
  saveAuthPersistencePreferenceForLogin,
  supabase,
} from "../lib/supabase";
import { lightPalette } from "../theme/palettes";

type Props = NativeStackScreenProps<AuthStackParamList, "Login">;

export function LoginScreen({ navigation }: Props) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [staySignedIn, setStaySignedIn] = useState(true);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem("@haweshly/auth-persist").then((v) => {
      if (!cancelled && v === "false") setStaySignedIn(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const bg = lightPalette.primary;

  const submit = async () => {
    if (!isSupabaseConfigured()) {
      Alert.alert(
        "Configuration",
        "Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart Expo.",
      );
      return;
    }

    const idTrim = identifier.trim();
    if (!idTrim) {
      Alert.alert("Missing field", "Enter your email or username / ID.");
      return;
    }
    if (!password) {
      Alert.alert("Missing field", "Enter your password.");
      return;
    }

    setLoading(true);
    try {
      // Do not call global `signOut()` here — it can hang on slow/offline networks waiting on
      // the auth server. On this screen the app gate already means there is usually no session.
      await saveAuthPersistencePreferenceForLogin(staySignedIn);

      const looksLikeEmail = /@\S+\.\S+/.test(idTrim);

      const { data: resolvedEmail, error: rpcError } = await supabase.rpc("resolve_login_identifier", {
        identifier: idTrim,
      });

      let email = typeof resolvedEmail === "string" ? resolvedEmail.trim() : "";

      if (!email && looksLikeEmail) {
        email = idTrim.toLowerCase();
      }

      if (!email) {
        if (rpcError) {
          Alert.alert(
            "Cannot look up account",
            "The database function resolve_login_identifier is missing or failed. Apply the migration `20260513140000_profiles_username_member_id_auth_rpcs.sql` in Supabase (SQL Editor or `supabase db push`). If you are signing in with email only, ensure your address is correct.",
          );
        } else {
          Alert.alert("Not found", "No account matches that email or username / ID.");
        }
        return;
      }

      const { data: signData, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        Alert.alert("Sign in failed", error.message);
        return;
      }

      if (!signData?.session) {
        Alert.alert(
          "Confirm your email",
          "Your account exists but there is no active session yet. If Supabase Auth requires email confirmation, use the link in your inbox (check spam), or turn off “Confirm email” under Dashboard → Authentication → Providers → Email for development.",
        );
        return;
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: bg }} edges={["top", "bottom"]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 32, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-center text-[26px] font-bold leading-8 text-white">Welcome to Haweshly</Text>

          <View className="mt-12">
            <Text className="mb-1.5 text-[13px] font-semibold text-white/80">Email or username / ID</Text>
            <TextInput
              className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-[16px] text-white"
              placeholder="Email or your account ID"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Email or username"
            />
          </View>

          <View className="mt-5">
            <Text className="mb-1.5 text-[13px] font-semibold text-white/80">Password</Text>
            <TextInput
              className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-[16px] text-white"
              placeholder="Password"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              accessibilityLabel="Password"
            />
          </View>

          <Pressable
            onPress={() => setStaySignedIn(!staySignedIn)}
            className="mt-6 flex-row items-center active:opacity-90"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: staySignedIn }}
            accessibilityLabel="Stay signed in"
          >
            <View
              className="mr-3 h-5 w-5 items-center justify-center rounded border-2 border-white/80"
              style={{ backgroundColor: staySignedIn ? "#fff" : "transparent" }}
            >
              {staySignedIn ? <Text style={{ color: bg, fontSize: 12, fontWeight: "800" }}>✓</Text> : null}
            </View>
            <Text className="text-[14px] font-medium text-white/90">Stay signed in</Text>
          </Pressable>

          <Text className="mt-5 text-center text-[14px] text-white/80">
            Don&apos;t have an account?{" "}
            <Text
              className="font-bold text-white underline"
              onPress={() => navigation.navigate("SignUp")}
              accessibilityRole="link"
            >
              Sign up
            </Text>
          </Text>

          <Pressable
            onPress={submit}
            disabled={loading}
            className="mt-10 items-center justify-center rounded-2xl py-4 active:opacity-90"
            style={{ backgroundColor: lightPalette.accent, opacity: loading ? 0.7 : 1 }}
            accessibilityRole="button"
            accessibilityLabel="Sign in"
          >
            <Text className="text-[17px] font-bold text-neutral-900">{loading ? "Please wait…" : "Sign in"}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
