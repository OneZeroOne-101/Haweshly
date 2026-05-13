import { darkPalette, getAppPalette, lightPalette, type AppPalette } from "./theme/palettes";

/** @deprecated Use `getAppPalette(isDark)` from `./palettes` for theme-aware UI. */
export const palette = lightPalette;

export type Palette = AppPalette;
export { darkPalette, getAppPalette, lightPalette, type AppPalette };
