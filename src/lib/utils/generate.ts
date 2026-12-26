import { colordx } from "@colordx/core";
import { getMaxSrgbChroma } from "./color-format";
import "./color-plugins";

export type GenerationAxis = "l" | "c" | "h" | "a";

export type HarmonyType =
  | "complementary"
  | "split-complementary"
  | "double-split-complementary"
  | "analogous"
  | "triadic"
  | "tetradic"
  | "rectangle";

export type GenerationMode = HarmonyType | GenerationAxis;

export interface GenerationColor {
  l: number;
  c: number;
  h: number;
  alpha?: number;
}

const HARMONY_TYPES: Record<string, true> = {
  complementary: true,
  "split-complementary": true,
  "double-split-complementary": true,
  analogous: true,
  triadic: true,
  tetradic: true,
  rectangle: true,
};

const MIN_STEPS = 2;
const MAX_STEPS = 20;
const LIGHTNESS_MIN = 0.08;
const LIGHTNESS_SPAN = 0.89;
const CHROMA_MIN = 0.04;
const CHROMA_MAX = 0.2;
// Floor the chroma span so a near-grey base still produces a visible ramp.
const CHROMA_MIN_SPAN = 0.08;
const CHROMA_BASE_FACTOR = 1.5;

export function isHarmonyMode(mode: GenerationMode): mode is HarmonyType {
  return mode in HARMONY_TYPES;
}

export function generateHarmony(baseColor: GenerationColor, type: HarmonyType): string[] {
  return colordx(baseColor)
    .harmonies(type, { space: "oklch" })
    .map((color) => {
      // Rotating hue at a fixed chroma can leave sRGB; clamp it so the step keeps
      // its perceived lightness and hue instead of clipping in RGB.
      const { l, c, h, alpha } = color.toOklch();
      return colordx({ l, c: Math.min(c, getMaxSrgbChroma(l, h)), h, alpha }).toHex();
    });
}

export function generateScale(baseColor: GenerationColor, axis: GenerationAxis, steps: number): string[] {
  if (steps < MIN_STEPS) steps = MIN_STEPS;
  if (steps > MAX_STEPS) steps = MAX_STEPS;

  return Array.from({ length: steps }, (_, i) => {
    const fraction = i / (steps - 1);

    const l = axis === "l" ? LIGHTNESS_MIN + fraction * LIGHTNESS_SPAN : baseColor.l;
    const h = axis === "h" ? i * (360 / steps) : (baseColor.h ?? 0);
    // Keep non-chroma steps in sRGB; clipped steps collapse into near-copies. A hue ramp
    // also needs some chroma, or a neutral base returns the same gray for every step.
    const baseC = axis === "h" ? Math.max(baseColor.c, CHROMA_MIN_SPAN) : baseColor.c;
    const c =
      axis === "c"
        ? CHROMA_MIN + fraction * Math.min(CHROMA_MAX, Math.max(CHROMA_MIN_SPAN, baseColor.c * CHROMA_BASE_FACTOR))
        : Math.min(baseC, getMaxSrgbChroma(l, h));
    const alpha = axis === "a" ? fraction : (baseColor.alpha ?? 1);

    // toHex8 keeps every step at a uniform 8-digit width; toHex drops alpha when opaque.
    return colordx({ l, c, h, alpha }).toHex8();
  });
}
