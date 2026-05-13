/**
 * Standard edge-to-edge header **padding** (add `style={{ backgroundColor: palette.primary }}` from `useAppPalette()`).
 */
export const SCREEN_HEADER_CLASS = "px-7 pb-20 pt-6";

/** Overlapping body stack: pulls cards up under header; horizontal inset for cards. */
export const SCREEN_BODY_INSET_CLASS = "-mt-11 gap-4 px-5";

/** Default white card shadow (Goals / Home / Analytics sections). */
export const SCREEN_CARD_SHADOW = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.12,
  shadowRadius: 12,
  elevation: 6,
} as const;
