import {Platform} from "react-native";

const DEV_LAN_IP = "192.168.0.101";

function resolveApiUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit) return explicit;

  if (Platform.OS === "web") return explicit ?? "http://localhost:8080/api";

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const Constants = require("expo-constants").default;
    const hostUri: string | undefined = Constants?.expoConfig?.hostUri;
    if (hostUri) {
      const host = hostUri.split(":")[0];
      // In tunnel mode hostUri is an ngrok domain — skip it, use DEV_LAN_IP.
      const isTunnel =
        host.includes(".exp.direct") ||
        host.includes("ngrok") ||
        host.includes(".loca.lt");
      if (!isTunnel) return `http://${host}:8080/api`;
    }
  } catch {
    // expo-constants native module not available
  }

  // Fallback: Expo Go via tunnel on the dev machine.
  if (__DEV__) return `http://${DEV_LAN_IP}:8080/api`;

  return "http://localhost:8080/api";
}

export const API_BASE_URL = resolveApiUrl();

// Source: stryde-design-system/project/colors_and_type.css
// Primary mood: early-morning sky — vivid cyan-blue on deep ink-navy (dark)
// or pale almost-white blue (light).

export const DARK_COLORS = {
  // Backgrounds
  background: "#0A1A24", // fs-ink-800
  surface: "#112534", // fs-ink-700
  surfaceAlt: "#1A3344",
  surfaceHigh: "#07141C", // surface-sunk

  // Borders
  border: "#1E3D50",
  borderLight: "#2D5A6E", // border-strong

  // Primary / sky blue
  primary: "#2B9EC8", // fs-blue-500
  primaryLight: "#48D4FF", // accent — electric cyan
  primaryDark: "#1A6F8F", // primary-hover

  // Semantic
  accent: "#48D4FF", // live / record / PR
  success: "#2FB371",
  warning: "#F4A93B",
  danger: "#E5523E",

  // Text
  textPrimary: "#EBF6FA",
  textSecondary: "#7BBDD0",
  textMuted: "#4A7A8A",

  // Gold (PR shimmer)
  gold: "#E8B84C",
  goldHi: "#F8E08C",

  // HR Zones (sacred — never repurposed)
  zone1: "#93C5DB",
  zone2: "#4FA3C7",
  zone3: "#5DC487",
  zone4: "#F4A93B",
  zone5: "#E5523E",
};

export const LIGHT_COLORS = {
  // Backgrounds
  background: "#F0F8FC", // fs-blue-50
  surface: "#FFFFFF",
  surfaceAlt: "#E8F4FA", // fs-ink-100
  surfaceHigh: "#E1F1F8", // fs-blue-100

  // Borders
  border: "#C8E4EF", // fs-blue-200
  borderLight: "#8FAEBC", // fs-ink-300

  // Primary / sky blue
  primary: "#2B9EC8", // fs-blue-500
  primaryLight: "#48D4FF", // accent
  primaryDark: "#1A6F8F", // primary-hover

  // Semantic
  accent: "#48D4FF",
  success: "#2FB371",
  warning: "#F4A93B",
  danger: "#E5523E",

  // Text
  textPrimary: "#0D2B3A", // fs-ink-900
  textSecondary: "#4A7A8A", // fs-ink-400
  textMuted: "#8FAEBC", // fs-ink-300

  // Gold
  gold: "#E8B84C",
  goldHi: "#F8E08C",

  // HR Zones (same across themes)
  zone1: "#93C5DB",
  zone2: "#4FA3C7",
  zone3: "#5DC487",
  zone4: "#F4A93B",
  zone5: "#E5523E",
};

export type ColorScheme = typeof DARK_COLORS;

/** Fallback for files not yet migrated to useTheme() */
export const COLORS = DARK_COLORS;

export const RPE_COLORS = {
  easy: {bg: "#DDEFD9", fg: "#1F6F45"}, // 1-4
  moderate: {bg: "#FCEDB7", fg: "#7A5A0E"}, // 5-6
  hard: {bg: "#FBDDB8", fg: "#7A4709"}, // 7-8
  max: {bg: "#F8D2CC", fg: "#7A1B11"}, // 9-10
};

export function getRpeColors(rpe: number) {
  if (rpe <= 4) return RPE_COLORS.easy;
  if (rpe <= 6) return RPE_COLORS.moderate;
  if (rpe <= 8) return RPE_COLORS.hard;
  return RPE_COLORS.max;
}

export const RADIUS = {
  xs: 4,
  sm: 8,
  md: 12, // cards, inputs, map tiles
  lg: 16,
  xl: 24, // primary buttons, large pills
  full: 9999,
};

export const WORKOUT_TYPE_LABELS: Record<number, string> = {
  0: "Running",
  1: "Cycling",
  2: "Swimming",
  3: "Weight training",
  4: "HIIT",
  5: "Yoga",
  6: "Walking",
  7: "Rowing",
  8: "CrossFit",
  9: "Other",
};

export const SESSION_STATUS_LABELS: Record<number, string> = {
  0: "Planned",
  1: "In progress",
  2: "Completed",
  3: "Cancelled",
  4: "Skipped",
};
