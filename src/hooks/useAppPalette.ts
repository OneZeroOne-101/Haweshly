import { useMemo } from "react";
import { useAppStore } from "../store/useAppStore";
import { getAppPalette } from "../theme/palettes";
import type { AppPalette } from "../theme/palettes";

export type ThemedPalette = AppPalette & { isDark: boolean };

export function useAppPalette(): ThemedPalette {
  const isDarkMode = useAppStore((s) => s.isDarkMode);
  return useMemo(
    () => ({ ...getAppPalette(isDarkMode), isDark: isDarkMode }),
    [isDarkMode],
  );
}
