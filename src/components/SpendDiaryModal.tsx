import { useState } from "react";
import { Modal, Pressable, Text, TextInput, View } from "react-native";
import { useAppPalette } from "../hooks/useAppPalette";
import { localDateYmd } from "../lib/dateYmd";
import { supabase } from "../lib/supabase";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export function SpendDiaryModal({ visible, onClose }: Props) {
  const p = useAppPalette();
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const label = item.trim();
    const n = parseFloat(amount.replace(/,/g, ""));
    if (!label) {
      return;
    }
    if (Number.isNaN(n) || n < 0) {
      return;
    }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) return;
      const logged_on = localDateYmd();
      const { error } = await supabase.from("daily_spend_logs").insert({
        user_id: user.id,
        logged_on,
        item_description: label,
        amount_jod: n.toFixed(2),
      });
      if (error) {
        console.warn("[daily_spend_logs]", error.message);
      }
      setItem("");
      setAmount("");
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/45">
        <View className="rounded-t-3xl px-5 pb-8 pt-4" style={{ backgroundColor: p.card }}>
          <Text className="text-lg font-bold" style={{ color: p.textOnCard }}>
            {"Today's purchases"}
          </Text>
          <Text className="mt-1 text-sm" style={{ color: p.textMuted }}>
            What did you buy today and how much (JOD)?
          </Text>
          <TextInput
            className="mt-4 rounded-xl border px-3 py-3 text-[15px]"
            style={{ borderColor: p.borderSubtle, backgroundColor: p.inputBg, color: p.textOnCard }}
            placeholder="e.g. Groceries at Carrefour"
            placeholderTextColor={p.textMuted}
            value={item}
            onChangeText={setItem}
          />
          <TextInput
            className="mt-3 rounded-xl border px-3 py-3 text-[15px]"
            style={{ borderColor: p.borderSubtle, backgroundColor: p.inputBg, color: p.textOnCard }}
            placeholder="Amount in JOD"
            placeholderTextColor={p.textMuted}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
          />
          <View className="mt-5 flex-row gap-3">
            <Pressable
              onPress={onClose}
              className="flex-1 items-center rounded-2xl border py-3.5 active:opacity-80"
              style={{ borderColor: p.borderSubtle }}
            >
              <Text className="font-semibold" style={{ color: p.textMuted }}>
                Later
              </Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={busy}
              className="flex-1 items-center rounded-2xl py-3.5 active:opacity-90"
              style={{ backgroundColor: p.accent, opacity: busy ? 0.7 : 1 }}
            >
              <Text className="font-bold text-neutral-900">{busy ? "Saving…" : "Save"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
