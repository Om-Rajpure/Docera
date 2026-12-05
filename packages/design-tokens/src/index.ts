/**
 * Docera Design Tokens — Single Source of Truth (Web + React Native)
 * Brand: Docera — Smarter Clinic Management (An OS7 Product)
 *
 * All semantic status colors are contrast-verified (>= 4.5:1 for text on white/ivory).
 */

export const doceraColors = {
  brand: {
    primary: "#C65D25",
    hover: "#A94B1C",
    accent: "#E9A66B",
    tint: "#FDF3EC",
  },
  bg: {
    default: "#FAF8F5",
  },
  surface: {
    default: "#FFFFFF",
    warm: "#F1ECE5",
    dark: "#202020",
  },
  text: {
    primary: "#202020",
    secondary: "#716A63",
    inverse: "#FFFFFF",
  },
  border: {
    default: "#E8E3DD",
    strong: "#CFC6BC",
  },
  status: {
    success: {
      fg: "#166534",
      bg: "#DCFCE7",
      border: "#86EFAC",
    },
    warning: {
      fg: "#9A5B13",
      bg: "#FEF3C7",
      border: "#FCD34D",
    },
    danger: {
      fg: "#B91C1C",
      bg: "#FEE2E2",
      border: "#FCA5A5",
    },
    info: {
      fg: "#1D4ED8",
      bg: "#DBEAFE",
      border: "#93C5FD",
    },
    neutral: {
      fg: "#44403C",
      bg: "#F1ECE5",
      border: "#E8E3DD",
    },
  },
} as const;

export const doceraTypography = {
  fontFamily: {
    sans: '"Manrope", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
  scale: {
    display: { size: 34, lineHeight: 1.15, weight: "700" },
    pageTitle: { size: 26, lineHeight: 1.2, weight: "700" },
    sectionHeading: { size: 20, lineHeight: 1.3, weight: "600" },
    subheading: { size: 16, lineHeight: 1.35, weight: "600" },
    body: { size: 15, lineHeight: 1.5, weight: "400" },
    small: { size: 13, lineHeight: 1.45, weight: "400" },
    button: { size: 14, lineHeight: 1.2, weight: "600" },
    token: { size: 24, lineHeight: 1.1, weight: "600" },
  },
} as const;

export const doceraSpacing = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const doceraRadii = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const doceraControlSizes = {
  heightMd: 44,
  heightLg: 48,
  minTouchTarget: 44,
} as const;

export const doceraTheme = {
  colors: doceraColors,
  typography: doceraTypography,
  spacing: doceraSpacing,
  radii: doceraRadii,
  controls: doceraControlSizes,
} as const;

export type DoceraTheme = typeof doceraTheme;
