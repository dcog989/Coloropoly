import { type AnyColor, colordx } from "@colordx/core";
import { safeColor } from "./formatters";
import "./color-plugins";

export type PaletteData = string | Uint8Array;

export interface ImportStrategy {
  name: string;
  parse(data: PaletteData): string[];
}

const decoder = new TextDecoder();

const toText = (data: PaletteData): string => (typeof data === "string" ? data : decoder.decode(data));

type DtcgComponent = number | "none";

type DtcgColorValue = {
  colorSpace: string;
  components: unknown[];
  alpha?: number;
  hex?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Same parser as the color input, so a token holding the app's Okhsl or comma syntax is not read as black.
const toCss = (css: string): string | null => safeColor(css)?.toHex() ?? null;

const component = (value: DtcgComponent): number => (typeof value === "number" ? value : 0);

const dtcgToInput = (colorSpace: string, components: DtcgComponent[], alpha: number): AnyColor | null => {
  const [c0 = 0, c1 = 0, c2 = 0] = components.map(component);

  switch (colorSpace) {
    case "srgb":
      return { r: c0 * 255, g: c1 * 255, b: c2 * 255, alpha };
    case "srgb-linear":
      return { r: c0, g: c1, b: c2, alpha, colorSpace: "srgb-linear" };
    case "hsl":
      return { h: c0, s: c1, l: c2, alpha };
    case "hwb":
      return { h: c0, w: c1, b: c2, alpha };
    case "lab":
      return { l: c0, a: c1, b: c2, alpha, colorSpace: "lab" };
    case "lch":
      return { l: c0, c: c1, h: c2, alpha, colorSpace: "lch" };
    case "oklab":
      return { l: c0, a: c1, b: c2, alpha };
    case "oklch":
      return { l: c0, c: c1, h: c2, alpha };
    case "display-p3":
      return { r: c0, g: c1, b: c2, alpha, colorSpace: "display-p3" };
    case "a98-rgb":
      return { r: c0, g: c1, b: c2, alpha, colorSpace: "a98-rgb" };
    case "prophoto-rgb":
      return { r: c0, g: c1, b: c2, alpha, colorSpace: "prophoto-rgb" };
    case "rec2020":
      return { r: c0, g: c1, b: c2, alpha, colorSpace: "rec2020" };
    default:
      return null;
  }
};

const isDtcgColorValue = (value: unknown): value is DtcgColorValue => {
  if (!isRecord(value)) return false;
  const candidate = value as { colorSpace?: unknown; components?: unknown };
  return typeof candidate.colorSpace === "string" && Array.isArray(candidate.components);
};

const dtcgValueToCss = (value: unknown): string | null => {
  if (typeof value === "string") {
    return toCss(value);
  }
  if (!isDtcgColorValue(value)) {
    return null;
  }

  const components: DtcgComponent[] = value.components.map((channel) =>
    typeof channel === "number" || channel === "none" ? channel : 0,
  );
  const alpha = typeof value.alpha === "number" ? value.alpha : 1;
  const input = dtcgToInput(value.colorSpace, components, alpha);
  if (input) {
    const parsed = colordx(input);
    if (parsed.isValid()) return parsed.toHex();
  }
  if (typeof value.hex === "string") {
    return toCss(value.hex);
  }
  return null;
};

const collectDtcgColors = (root: unknown, out: string[]): void => {
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!isRecord(node)) continue;

    if ("$value" in node) {
      const token = node as { $value?: unknown };
      const css = dtcgValueToCss(token.$value);
      if (css) out.push(css);
      continue;
    }

    const keys = Object.keys(node);
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i] as string;
      if (key.startsWith("$")) continue;
      stack.push(node[key]);
    }
  }
};

const parseDtcg = (data: PaletteData): string[] => {
  const colors: string[] = [];
  collectDtcgColors(JSON.parse(toText(data)), colors);
  return colors;
};

const GPL_ROW = /^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+.*)?$/;

const parseGpl = (data: PaletteData): string[] => {
  const colors: string[] = [];
  for (const line of toText(data).split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const match = GPL_ROW.exec(line);
    if (!match) continue;
    const [r = 0, g = 0, b = 0] = match.slice(1, 4).map((channel) => Math.min(255, Number(channel)));
    const parsed = colordx({ r, g, b });
    if (parsed.isValid()) colors.push(parsed.toHex());
  }
  return colors;
};

const ASE_MAGIC = "ASEF";
const ASE_COLOR_BLOCK = 0x0001;
const ASE_HEADER_SIZE = 12;
const ASE_BLOCK_HEADER_SIZE = 6;
const ASE_COMPONENT_COUNTS: Record<string, number> = {
  "RGB ": 3,
  CMYK: 4,
  "LAB ": 3,
  Gray: 1,
};

const hasAseMagic = (data: PaletteData): boolean => {
  if (typeof data === "string") return data.startsWith(ASE_MAGIC);
  return data[0] === 0x41 && data[1] === 0x53 && data[2] === 0x45 && data[3] === 0x46;
};

const aseColorToCss = (model: string, components: number[]): string | null => {
  const [c0 = 0, c1 = 0, c2 = 0, c3 = 0] = components;
  switch (model) {
    case "RGB ":
      return colordx({ r: c0 * 255, g: c1 * 255, b: c2 * 255 }).toHex();
    case "Gray":
      return colordx({ r: c0 * 255, g: c0 * 255, b: c0 * 255 }).toHex();
    case "CMYK":
      return colordx({
        r: 255 * (1 - c0) * (1 - c3),
        g: 255 * (1 - c1) * (1 - c3),
        b: 255 * (1 - c2) * (1 - c3),
      }).toHex();
    case "LAB ":
      return colordx({ l: c0, a: c1, b: c2, colorSpace: "lab" }).toHex();
    default:
      return null;
  }
};

const parseAse = (data: PaletteData): string[] => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < ASE_HEADER_SIZE || !hasAseMagic(bytes)) {
    throw new Error("Invalid ASE header");
  }

  const blockCount = view.getUint32(8, false);
  const colors: string[] = [];
  let offset = ASE_HEADER_SIZE;

  for (let i = 0; i < blockCount; i++) {
    if (offset + ASE_BLOCK_HEADER_SIZE > bytes.byteLength) break;
    const blockType = view.getUint16(offset, false);
    const blockLength = view.getUint32(offset + 2, false);
    const blockStart = offset + ASE_BLOCK_HEADER_SIZE;
    const blockEnd = blockStart + blockLength;
    if (blockEnd > bytes.byteLength) break;

    if (blockType === ASE_COLOR_BLOCK && blockStart + 2 <= blockEnd) {
      const nameLength = view.getUint16(blockStart, false);
      // The name is UTF-16BE, length includes the null terminator.
      const modelOffset = blockStart + 2 + nameLength * 2;
      if (modelOffset + 4 <= blockEnd) {
        let model = "";
        for (let j = 0; j < 4; j++) model += String.fromCharCode(bytes[modelOffset + j] ?? 0);
        const componentCount = ASE_COMPONENT_COUNTS[model];
        const componentsEnd = modelOffset + 4 + (componentCount ?? 0) * 4;
        if (componentCount !== undefined && componentsEnd <= blockEnd) {
          const components: number[] = [];
          for (let j = 0; j < componentCount; j++) {
            components.push(view.getFloat32(modelOffset + 4 + j * 4, false));
          }
          const css = aseColorToCss(model, components);
          if (css) colors.push(css);
        }
      }
    }

    offset = blockEnd;
  }

  return colors;
};

const parseCssVariables = (data: PaletteData): string[] => {
  const colors: string[] = [];
  const pattern = /--[\w-]+\s*:\s*([^;}\n]+)/g;
  for (const match of toText(data).matchAll(pattern)) {
    const value = match[1]?.replace(/!important\s*$/i, "").trim() ?? "";
    const css = toCss(value);
    if (css) colors.push(css);
  }
  return colors;
};

const HEX_LINE =
  /^\s*(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:[0-9a-f]{6}|[0-9a-f]{8}))(?![0-9a-f])/i;

const parseHexList = (data: PaletteData): string[] => {
  const colors: string[] = [];
  for (const line of toText(data).split(/\r?\n/)) {
    const match = HEX_LINE.exec(line);
    if (!match) continue;
    const token = match[0].trim();
    const css = toCss(token.startsWith("#") ? token : `#${token}`);
    if (css) colors.push(css);
  }
  return colors;
};

const isHexList = (text: string): boolean => {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  return lines.length > 0 && lines.every((line) => HEX_LINE.test(line));
};

export const importStrategies = {
  dtcg: { name: "DTCG Design Tokens", parse: parseDtcg },
  gpl: { name: "GIMP Palette", parse: parseGpl },
  ase: { name: "Adobe Swatch Exchange", parse: parseAse },
  css: { name: "CSS Custom Properties", parse: parseCssVariables },
  hex: { name: "Hex Color List", parse: parseHexList },
} satisfies Record<string, ImportStrategy>;

export function resolveImportStrategy(filename: string, data: PaletteData): ImportStrategy | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ase") || hasAseMagic(data)) return importStrategies.ase;
  if (lower.endsWith(".gpl")) return importStrategies.gpl;
  if (lower.endsWith(".json")) return importStrategies.dtcg;
  if (lower.endsWith(".css")) return importStrategies.css;
  if (lower.endsWith(".hex")) return importStrategies.hex;

  const text = toText(data);
  if (/^\s*GIMP Palette/i.test(text)) return importStrategies.gpl;
  if (/^\s*[{[]/.test(text)) return importStrategies.dtcg;
  if (/--[\w-]+\s*:\s*[^;}\n]+/.test(text)) return importStrategies.css;
  if (isHexList(text)) return importStrategies.hex;
  return null;
}

export function parsePaletteFile(filename: string, data: PaletteData): string[] {
  const strategy = resolveImportStrategy(filename, data);
  if (!strategy) {
    throw new Error(
      "Unsupported palette file. Use DTCG .json, GIMP .gpl, Adobe .ase, CSS custom properties, or a hex list.",
    );
  }

  let colors: string[];
  try {
    colors = strategy.parse(data);
  } catch {
    throw new Error(`Could not parse ${filename} as ${strategy.name}.`);
  }

  if (colors.length === 0) {
    throw new Error(`No colors found in ${filename}.`);
  }
  return colors;
}
