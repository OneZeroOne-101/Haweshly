import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { EncodingType, readAsStringAsync } from "expo-file-system/legacy";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { FunctionsHttpError } from "@supabase/supabase-js";
import type { ProfileStackParamList } from "../navigation/types";
import type { ThemedPalette } from "../hooks/useAppPalette";
import { useAppPalette } from "../hooks/useAppPalette";
import { SCREEN_CARD_SHADOW, SCREEN_HEADER_CLASS } from "../theme/screenLayout";
import { useAppStore } from "../store/useAppStore";
import { supabase } from "../lib/supabase";
import type { AppPalette } from "../theme/palettes";

type Props = NativeStackScreenProps<ProfileStackParamList, "EditProfile">;

function Row({
  icon,
  label,
  onPress,
  danger,
  p,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  p: ThemedPalette;
}) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-4 py-4 active:opacity-80"
      style={{ backgroundColor: p.card }}
    >
      <Ionicons name={icon} size={22} color={danger ? "#DC2626" : p.isDark ? p.textOnCard : p.primary} />
      <Text
        className="ml-3 flex-1 text-[15px] font-medium"
        style={{ color: danger ? "#DC2626" : p.textOnCard }}
      >
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={20} color={p.textMuted} />
    </Pressable>
  );
}

function Divider({ p }: { p: AppPalette }) {
  return <View className="h-px" style={{ backgroundColor: p.borderSubtle }} />;
}

export function EditProfileScreen({ navigation }: Props) {
  const p = useAppPalette();
  const setUsername = useAppStore((s) => s.setUsername);
  const logoutToLogin = useAppStore((s) => s.logoutToLogin);
  const [nameModal, setNameModal] = useState(false);
  const [nameDraft, setNameDraft] = useState("");

  const openName = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const { data: prof } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", auth.user?.id ?? "")
      .maybeSingle();
    setNameDraft(prof?.display_name?.trim() ?? "");
    setNameModal(true);
  };

  const saveName = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) return;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      Alert.alert("Name", "Enter a non-empty name.");
      return;
    }
    const { error } = await supabase.from("profiles").update({ display_name: trimmed }).eq("id", uid);
    if (error) {
      Alert.alert("Could not save", error.message);
      return;
    }
    setUsername(trimmed);
    setNameModal(false);
  };

  const pickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Photos", "Allow photo library access to set a profile picture.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return;

    const { data: auth } = await supabase.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) return;

    const asset = res.assets[0];
    const uri = asset.uri;
    const mime = asset.mimeType ?? "image/jpeg";
    const extFromMime =
      mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/heic" ? "heic" : "jpg";
    const ext = uri.split(".").pop()?.split("?")[0]?.toLowerCase();
    const safeExt = ext && ext.length <= 5 && /^[a-z0-9]+$/i.test(ext) ? ext : extFromMime;
    const path = `${uid}/avatar.${safeExt}`;

    try {
      const { error: bucketRpcErr } = await supabase.rpc("ensure_avatars_bucket");
      if (bucketRpcErr) {
        console.warn("[ensure_avatars_bucket]", bucketRpcErr.message);
      }

      const base64 = await readAsStringAsync(uri, { encoding: EncodingType.Base64 });
      const binary = globalThis.atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const { error: upErr } = await supabase.storage.from("avatars").upload(path, bytes, {
        upsert: true,
        contentType: mime,
      });
      if (upErr) {
        const msg = upErr.message ?? "";
        const bucketHint =
          /bucket not found/i.test(msg) || /not found/i.test(msg)
            ? "\n\nIf this persists: in Supabase SQL Editor run the migrations in `supabase/migrations` (including `20260514120000_ensure_avatars_bucket_rpc.sql`), or Dashboard → Storage → New bucket `avatars` (public). You can also run `npx supabase db push` from this project."
            : "";
        Alert.alert("Upload failed", msg + bucketHint);
        return;
      }
      const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
      const publicUrl = pub.publicUrl;
      const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", uid);
      if (dbErr) {
        Alert.alert("Profile", dbErr.message);
        return;
      }
      Alert.alert("Saved", "Profile picture updated.");
    } catch (e) {
      Alert.alert("Upload failed", e instanceof Error ? e.message : String(e));
    }
  };

  const deleteAccount = () => {
    Alert.alert("ARE YOU SURE??", "Your account and data will be permanently deleted.", [
      { text: "NO", style: "cancel" },
      {
        text: "Yes",
        style: "destructive",
        onPress: async () => {
          try {
            const { data: sess } = await supabase.auth.getSession();
            const token = sess.session?.access_token;
            if (!token) {
              Alert.alert("Session", "You are not signed in.");
              return;
            }
            const { error } = await supabase.functions.invoke("delete-account", {
              method: "POST",
              headers: { Authorization: `Bearer ${token}` },
            });
            if (error) {
              let msg =
                error instanceof FunctionsHttpError
                  ? await error.context.clone().text()
                  : error.message;
              let friendly =
                "We could not reach the delete-account service. Deploy the Edge Function or remove the user in the Supabase dashboard (Authentication → Users).";
              try {
                const parsed = JSON.parse(msg) as { code?: string; message?: string };
                if (parsed?.code === "NOT_FOUND" || /not\s*found/i.test(msg)) {
                  friendly =
                    "The delete-account Edge Function is not deployed on your project yet. In a terminal: `supabase functions deploy delete-account`, then set secrets. Until then, delete the user in Supabase Dashboard → Authentication → Users.";
                }
              } catch {
                if (/NOT_FOUND|not\s*found/i.test(msg)) {
                  friendly =
                    "The delete-account Edge Function is not deployed. Run `supabase functions deploy delete-account` (and set `SUPABASE_SERVICE_ROLE_KEY` for the function), or remove the user in Dashboard → Authentication → Users.";
                }
              }
              Alert.alert("Delete account", `${friendly}\n\nTechnical detail: ${msg}`);
              return;
            }
            await supabase.auth.signOut();
            logoutToLogin();
          } catch (e) {
            Alert.alert("Error", e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: p.background }} edges={["top"]}>
      <StatusBar style="light" />
      <View className={SCREEN_HEADER_CLASS} style={{ backgroundColor: p.primary }}>
        <Pressable onPress={() => navigation.goBack()} className="mb-3 flex-row items-center gap-2 self-start py-1 active:opacity-80">
          <Ionicons name="chevron-back" size={22} color="#fff" />
          <Text className="text-[16px] font-semibold text-white">Back</Text>
        </Pressable>
        <Text className="text-[28px] font-bold text-white">Edit profile</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 32, paddingTop: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-4 px-5">
          <View className="overflow-hidden rounded-[22px] px-1" style={[SCREEN_CARD_SHADOW, { backgroundColor: p.card }]}>
            <Row icon="person-outline" label="Change name" onPress={openName} p={p} />
            <Divider p={p} />
            <Row icon="image-outline" label="Change profile picture" onPress={pickAvatar} p={p} />
            <Divider p={p} />
            <Row icon="trash-outline" label="Delete account" onPress={deleteAccount} danger p={p} />
          </View>
        </View>
      </ScrollView>

      <Modal visible={nameModal} transparent animationType="fade" onRequestClose={() => setNameModal(false)}>
        <Pressable className="flex-1 justify-center bg-black/50 px-6" onPress={() => setNameModal(false)}>
          <Pressable className="rounded-2xl p-5" style={{ backgroundColor: p.card }} onPress={(e) => e.stopPropagation()}>
            <Text className="text-lg font-bold" style={{ color: p.textOnCard }}>
              New display name
            </Text>
            <TextInput
              className="mt-4 rounded-xl border px-3 py-3 text-[16px]"
              style={{ borderColor: p.borderSubtle, color: p.textOnCard, backgroundColor: p.inputBg }}
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="Your name"
              placeholderTextColor={p.textMuted}
            />
            <View className="mt-5 flex-row gap-3">
              <Pressable
                onPress={() => setNameModal(false)}
                className="flex-1 items-center rounded-xl border py-3"
                style={{ borderColor: p.borderSubtle }}
              >
                <Text style={{ color: p.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={saveName} className="flex-1 items-center rounded-xl py-3" style={{ backgroundColor: p.accent }}>
                <Text className="font-bold text-neutral-900">Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}
