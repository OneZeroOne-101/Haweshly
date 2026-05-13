import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useState } from "react";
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
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { lightPalette } from "../theme/palettes";

type Props = NativeStackScreenProps<AuthStackParamList, "SignUp">;

/** ID / login handle: letters, digits, hyphen (stored as member_id; username = lower(id) for lookup). */
const MEMBER_ID_RE = /^[a-zA-Z0-9\-]{3,64}$/;

export function SignUpScreen({ navigation }: Props) {
  const [name, setName] = useState("");
  const [monthlySalaryRaw, setMonthlySalaryRaw] = useState("");
  const [memberId, setMemberId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const bg = lightPalette.primary;

  const submit = async () => {
    if (!isSupabaseConfigured()) {
      Alert.alert(
        "Configuration",
        "Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then restart Expo.",
      );
      return;
    }

    const nameTrim = name.trim();
    const memberTrim = memberId.trim();
    const emailTrim = email.trim().toLowerCase();

    if (!nameTrim) {
      Alert.alert("Missing name", "Please enter your name.");
      return;
    }

    const salary = parseFloat(monthlySalaryRaw.replace(/,/g, ""));
    if (monthlySalaryRaw.trim() === "" || Number.isNaN(salary) || salary <= 0) {
      Alert.alert("Salary", "Enter a valid monthly salary greater than zero.");
      return;
    }

    if (!MEMBER_ID_RE.test(memberTrim)) {
      Alert.alert(
        "ID",
        "Use 3–64 characters: letters, numbers, and hyphens only. This ID must be unique and is also used to sign in (with your password).",
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      Alert.alert("Email", "Enter a valid email address.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Password", "Password must be at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert("Password", "Password and confirmation do not match.");
      return;
    }

    const usernameForDb = memberTrim.toLowerCase();

    setLoading(true);
    try {
      const { data: available, error: rpcError } = await supabase.rpc("signup_identifiers_available", {
        p_username: usernameForDb,
        p_member_id: memberTrim,
      });

      if (rpcError) {
        Alert.alert(
          "Database",
          "Could not verify ID availability. Apply the latest Supabase migration (profiles username/member_id + RPCs), then try again.",
        );
        return;
      }

      if (available === false) {
        Alert.alert("ID in use", "That ID (or matching username) is already registered. Choose another.");
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: emailTrim,
        password,
        options: {
          data: {
            name: nameTrim,
            monthly_salary: salary.toFixed(2),
            username: usernameForDb,
            member_id: memberTrim,
          },
        },
      });

      if (error) {
        Alert.alert("Sign up failed", error.message);
        return;
      }

      if (data.session) {
        Alert.alert("Welcome", "Your account is ready.");
      } else {
        Alert.alert(
          "Check your email",
          "Confirm your address if your project requires email verification, then sign in.",
        );
        navigation.navigate("Login");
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
          contentContainerStyle={{ paddingHorizontal: 32, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable onPress={() => navigation.goBack()} className="mb-4 self-start py-2 active:opacity-80">
            <Text className="text-[15px] font-semibold text-white/90">← Back</Text>
          </Pressable>

          <Text className="text-center text-[24px] font-bold leading-8 text-white">Create account</Text>
          <Text className="mt-2 text-center text-[14px] text-white/75">
            Your ID is unique and can be used to sign in together with your password.
          </Text>

          <View className="mt-8">
            <Field label="Name" value={name} onChangeText={setName} placeholder="Full name" autoCapitalize="words" />
            <Field
              label="Monthly salary"
              value={monthlySalaryRaw}
              onChangeText={setMonthlySalaryRaw}
              placeholder="e.g. 1500"
              keyboardType="decimal-pad"
            />
            <Field
              label="ID (unique)"
              value={memberId}
              onChangeText={setMemberId}
              placeholder="Letters, numbers, hyphens"
              autoCapitalize="none"
            />
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Field
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="At least 6 characters"
              secureTextEntry
              autoCapitalize="none"
            />
            <Field
              label="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Repeat password"
              secureTextEntry
              autoCapitalize="none"
            />
          </View>

          <Pressable
            onPress={submit}
            disabled={loading}
            className="mt-8 items-center justify-center rounded-2xl py-4 active:opacity-90"
            style={{ backgroundColor: lightPalette.accent, opacity: loading ? 0.7 : 1 }}
            accessibilityRole="button"
            accessibilityLabel="Create account"
          >
            <Text className="text-[17px] font-bold text-neutral-900">
              {loading ? "Please wait…" : "Sign up"}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  keyboardType?: "default" | "email-address" | "decimal-pad";
  secureTextEntry?: boolean;
  autoCapitalize?: "none" | "words";
}) {
  return (
    <View className="mb-4">
      <Text className="mb-1.5 text-[13px] font-semibold text-white/80">{label}</Text>
      <TextInput
        className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-[16px] text-white"
        placeholder={placeholder}
        placeholderTextColor="rgba(255,255,255,0.5)"
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType ?? "default"}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize ?? "sentences"}
      />
    </View>
  );
}
