export type AppPalette = {
  primary: string;
  accent: string;
  background: string;
  card: string;
  mutedOnPrimary: string;
  progressTrack: string;
  textOnCard: string;
  textMuted: string;
  borderSubtle: string;
  inputBg: string;
  tabInactive: string;
  tabBorder: string;
};

export const lightPalette: AppPalette = {
  primary: "#1A3C34",
  accent: "#D4E157",
  background: "#F1F8E9",
  card: "#FFFFFF",
  mutedOnPrimary: "rgba(255,255,255,0.72)",
  progressTrack: "#E0E0E0",
  textOnCard: "#171717",
  textMuted: "rgba(26, 60, 52, 0.65)",
  borderSubtle: "#E5E7EB",
  inputBg: "#F9FAFB",
  tabInactive: "#5C7A72",
  tabBorder: "rgba(26, 60, 52, 0.12)",
};

/** Dark theme aligned with Profile mock (dark body, lime accents). */
export const darkPalette: AppPalette = {
  primary: "#1B3022",
  accent: "#C6FF00",
  background: "#0F0F10",
  card: "#1C1C1E",
  mutedOnPrimary: "rgba(255,255,255,0.72)",
  progressTrack: "#333333",
  textOnCard: "#F3F4F6",
  textMuted: "rgba(243, 244, 246, 0.55)",
  borderSubtle: "#2C2C2E",
  inputBg: "#2C2C2E",
  tabInactive: "#9CA3AF",
  tabBorder: "rgba(255,255,255,0.08)",
};

export function getAppPalette(isDark: boolean): AppPalette {
  return isDark ? darkPalette : lightPalette;
}
