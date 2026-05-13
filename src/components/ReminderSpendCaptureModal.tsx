import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { insertDailySpendLogLines } from "../lib/spendAggregates";
import { parseMoneyJod, parsePositiveQuantity, roundMoney2 } from "../lib/spendMath";
import { useAppStore } from "../store/useAppStore";

type Cell = { id: string; name: string; price: string; qty: string };

function newCell(): Cell {
  return { id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, name: "", price: "", qty: "1" };
}

type Props = {
  visible: boolean;
  onClose: () => void;
};

/** Forest-themed capture after a custom reminder fires. */
function sanitizeQtyTyping(raw: string): string {
  const digitsAndDot = raw.replace(/[^\d.]/g, "");
  const dot = digitsAndDot.indexOf(".");
  if (dot === -1) return digitsAndDot;
  return digitsAndDot.slice(0, dot + 1) + digitsAndDot.slice(dot + 1).replace(/\./g, "");
}

export function ReminderSpendCaptureModal({ visible, onClose }: Props) {
  const registerPurchase = useAppStore((s) => s.registerPurchase);
  const appendSpendCategoryAmounts = useAppStore((s) => s.appendSpendCategoryAmounts);
  const [cells, setCells] = useState<Cell[]>(() => [newCell()]);
  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (visible) {
      setCells([newCell()]);
    }
  }, [visible]);

  const addCell = () => setCells((c) => [...c, newCell()]);

  const updateCell = (id: string, patch: Partial<Cell>) => {
    setCells((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const submit = async () => {
    if (busy || submittingRef.current) return;
    const lines: { itemDescription: string; lineTotalJod: number }[] = [];
    for (const row of cells) {
      const name = row.name.trim();
      const unit = parseMoneyJod(row.price);
      const qty = parsePositiveQuantity(row.qty);
      if (!name || unit === null || qty === null) {
        Alert.alert(
          "Incomplete",
          "Each line needs a name, a valid unit price in JOD, and a quantity greater than zero (decimals allowed).",
        );
        return;
      }
      lines.push({ itemDescription: name, lineTotalJod: roundMoney2(unit * qty) });
    }
    const total = roundMoney2(lines.reduce((acc, l) => acc + l.lineTotalJod, 0));
    if (!(total > 0)) return;
    submittingRef.current = true;
    setBusy(true);
    try {
      registerPurchase(total);
      const ins = await insertDailySpendLogLines(lines);
      const rowsForLocal = lines.map((l) => ({
        label: l.itemDescription.trim() || "Other",
        amount: l.lineTotalJod,
      }));
      if (!ins.ok) {
        appendSpendCategoryAmounts(rowsForLocal);
        Alert.alert("Spend log", `Saved on this device, but cloud sync failed: ${ins.message}`);
      }
      setCells([newCell()]);
      onClose();
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View className="flex-1" style={{ backgroundColor: "#052e16" }}>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            height: "55%",
            backgroundColor: "rgba(22, 163, 74, 0.22)",
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "45%",
            backgroundColor: "rgba(6, 78, 59, 0.55)",
          }}
        />
        <ScrollView className="flex-1 px-5 pt-14" contentContainerStyle={{ paddingBottom: 32 }}>
          <Text className="text-center text-2xl font-bold text-white">{"Today's spending"}</Text>
          <Text className="mt-2 text-center text-[14px] text-emerald-100/90">
            Per line: unit price (JOD) × quantity, then all lines are summed. That total is added to Spent today and
            subtracted from your total current balance.
          </Text>

          <View className="mt-6 gap-4">
            {cells.map((row, idx) => {
              const unit = parseMoneyJod(row.price);
              const qtyNum = parsePositiveQuantity(row.qty);
              const lineOk = row.name.trim().length > 0 && unit !== null && qtyNum !== null;
              return (
                <View key={row.id} className="rounded-2xl border border-white/20 bg-black/25 p-4">
                  <Text className="text-[12px] font-semibold text-emerald-100">Item #{idx + 1}</Text>
                  <TextInput
                    className="mt-2 rounded-xl border border-white/25 bg-white/10 px-3 py-3 text-[15px] text-white"
                    placeholder="Name"
                    placeholderTextColor="rgba(255,255,255,0.45)"
                    value={row.name}
                    onChangeText={(t) => updateCell(row.id, { name: t })}
                  />
                  <View className="mt-2 flex-row gap-2">
                    <TextInput
                      className="flex-1 rounded-xl border border-white/25 bg-white/10 px-3 py-3 text-[15px] text-white"
                      placeholder="Unit price (JOD)"
                      placeholderTextColor="rgba(255,255,255,0.45)"
                      keyboardType="decimal-pad"
                      value={row.price}
                      onChangeText={(t) => updateCell(row.id, { price: t })}
                    />
                    <TextInput
                      className="w-24 rounded-xl border border-white/25 bg-white/10 px-3 py-3 text-center text-[15px] text-white"
                      placeholder="Qty"
                      placeholderTextColor="rgba(255,255,255,0.45)"
                      keyboardType="decimal-pad"
                      value={row.qty}
                      onChangeText={(t) => {
                        const next = sanitizeQtyTyping(t);
                        updateCell(row.id, { qty: next === "" ? "" : next });
                      }}
                    />
                  </View>
                  {lineOk && unit !== null && qtyNum !== null ? (
                    <Text className="mt-2 text-[13px] font-semibold text-emerald-200">
                      Line total: {roundMoney2(unit * qtyNum).toFixed(2)} JOD ({unit.toFixed(2)} × {qtyNum})
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>

          <Pressable
            onPress={addCell}
            className="mt-4 flex-row items-center justify-center gap-2 self-center rounded-full py-3 pl-4 pr-5 active:opacity-90"
            style={{ backgroundColor: "#4ade80" }}
          >
            <View className="h-9 w-9 items-center justify-center rounded-full bg-black/20">
              <Ionicons name="add" size={24} color="#052e16" />
            </View>
            <Text className="text-[16px] font-bold text-neutral-900">Add spend line</Text>
          </Pressable>

          <View className="mt-8 flex-row flex-wrap gap-3">
            <Pressable
              onPress={onClose}
              className="rounded-2xl border border-white/30 px-6 py-3.5 active:opacity-80"
            >
              <Text className="font-semibold text-white">Later</Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={busy}
              className="rounded-2xl px-8 py-3.5 active:opacity-90"
              style={{ backgroundColor: "#4ade80", opacity: busy ? 0.75 : 1 }}
            >
              {busy ? (
                <ActivityIndicator color="#052e16" />
              ) : (
                <Text className="text-[16px] font-bold text-neutral-900">Submit</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
