import type { RootStore } from "../stores/root.svelte";
import { decimalsFor, round } from "./color-format";
import { type ExportFormat, formatColor, safeColor } from "./formatters";

export interface ColorSource {
  colors: Array<{ css: string; name?: string }>;
  isSingle: boolean;
  name?: string;
}

export const PENDING_COLOR_NAME = "Searching...";

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** Escape text before embedding it in XML/SVG; color names can contain "&". */
export const escapeXml = (value: string): string => value.replace(/[&<>"']/g, (char) => XML_ESCAPES[char] ?? char);

export const resolveClosestName = (closestName: string, hex: string): string => {
  const trimmed = closestName.trim();
  return trimmed && trimmed !== PENDING_COLOR_NAME ? trimmed : hex;
};

export function getColorSource(root: RootStore): ColorSource {
  const hasColors = root.paintbox.items.length > 0;
  return {
    colors: hasColors ? root.paintbox.items : [{ css: root.color.cssVar }],
    isSingle: !hasColors,
    name: resolveClosestName(root.engine.closestName, root.color.hex),
  };
}

const toVarName = (value: string): string => {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return /^\d/.test(slug) ? `c-${slug}` : slug;
};

export function generateColorName(index: number, source: ColorSource): string {
  const fallback = `color-${index + 1}`;
  const named = source.colors[index]?.name;
  if (named) return toVarName(named) || fallback;
  if (!source.isSingle) return fallback;
  return toVarName(source.name ?? "") || fallback;
}

/** Human-readable name for data formats; code formats use the slugified name. */
export function generateColorLabel(index: number, source: ColorSource): string {
  return source.colors[index]?.name ?? generateColorName(index, source);
}

export function generateFilename(root: RootStore, extension: string): string {
  const name = resolveClosestName(root.engine.closestName, root.color.hex);
  const safeName = name.replace(/\s+/g, "-").replace(/[^a-zA-Z0-9-]/g, "");
  return `Coloropoly-${safeName}.${extension}`;
}

export function downloadFile(content: string | Blob, filename: string, mimeType?: string): void {
  const blob = typeof content === "string" ? new Blob([content], { type: mimeType || "text/plain" }) : content;
  const link = document.createElement("a");
  link.download = filename;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 100);
}

interface ExportStrategy {
  name: string;
  extension?: string;
  mimeType?: string;
  format(source: ColorSource, exportFormat: ExportFormat, precise?: boolean): string;
}

const isPrecise = (root: RootStore): boolean => root.precision === "precise";

export interface VisualExportStrategy {
  extension: string;
  mimeType: string;
  render(source: ColorSource, root: RootStore): Blob | Promise<Blob>;
}

interface VariablesOptions {
  header?: string;
  wrapper?: [open: string, close: string];
}

const variablesStrategy = (
  name: string,
  prefix: string,
  { header, wrapper }: VariablesOptions = {},
): ExportStrategy => ({
  name,
  format(source, exportFormat, precise = false) {
    const lines = header ? [header] : [];
    const body = source.colors.map(
      (item, i) => `${prefix}${generateColorName(i, source)}: ${formatColor(item.css, exportFormat, precise)};`,
    );
    lines.push(...(wrapper ? [wrapper[0], ...body.map((line) => `  ${line}`), wrapper[1]] : body));
    return lines.join("\n");
  },
});

class TailwindExportStrategy implements ExportStrategy {
  name = "Tailwind Config";
  format(source: ColorSource, exportFormat: ExportFormat, precise = false): string {
    const lines = ["export default {", "  theme: {", "    extend: {", "      colors: {"];
    source.colors.forEach((item, i) => {
      const name = generateColorName(i, source);
      lines.push(`        '${name}': '${formatColor(item.css, exportFormat, precise)}',`);
    });
    lines.push("      }", "    }", "  }", "};");
    return lines.join("\n");
  }
}

class AndroidXmlExportStrategy implements ExportStrategy {
  name = "Android XML (HEX)";
  extension = "xml";
  mimeType = "application/xml";
  format(source: ColorSource, _exportFormat: ExportFormat): string {
    const lines = ['<?xml version="1.0" encoding="utf-8"?>', "<resources>"];
    source.colors.forEach((item, i) => {
      const name = generateColorName(i, source).replace(/-/g, "_");
      const parsed = safeColor(item.css);
      const hex = (parsed ? parsed.toHex() : "#000000").toUpperCase();
      const androidHex = hex.length === 9 ? `#${hex.slice(7, 9)}${hex.slice(1, 7)}` : hex;
      lines.push(`  <color name="${name}">${androidHex}</color>`);
    });
    lines.push("</resources>");
    return lines.join("\n");
  }
}

class JsonExportStrategy implements ExportStrategy {
  name = "JSON";
  extension = "json";
  mimeType = "application/json";
  format(source: ColorSource, exportFormat: ExportFormat, precise = false): string {
    const obj: Record<string, string> = {};
    source.colors.forEach((item, i) => {
      obj[generateColorLabel(i, source)] = formatColor(item.css, exportFormat, precise);
    });
    return JSON.stringify(obj, null, 2);
  }
}

class CsvExportStrategy implements ExportStrategy {
  name = "CSV";
  extension = "csv";
  mimeType = "text/csv";
  format(source: ColorSource, exportFormat: ExportFormat, precise = false): string {
    const rows = source.colors.map((item, i) => {
      const name = generateColorLabel(i, source).replace(/"/g, '""');
      const value = formatColor(item.css, exportFormat, precise).replace(/"/g, '""');
      return `"${name}","${value}"`;
    });
    return ["name,value", ...rows].join("\n");
  }
}

class TextExportStrategy implements ExportStrategy {
  name = "Plain Text";
  extension = "txt";
  mimeType = "text/plain";
  format(source: ColorSource, exportFormat: ExportFormat, precise = false): string {
    return source.colors
      .map((item, i) => `${generateColorLabel(i, source)}  ${formatColor(item.css, exportFormat, precise)}`)
      .join("\n");
  }
}

interface DtcgColorValue {
  colorSpace: "srgb" | "hsl" | "oklch";
  components: number[];
  hex: string;
  alpha?: number;
}

const toDtcgValue = (css: string, exportFormat: ExportFormat, precise: boolean): DtcgColorValue => {
  const parsed = safeColor(css);
  if (!parsed) return { colorSpace: "srgb", components: [0, 0, 0], hex: "#000000" };

  const d = decimalsFor(precise);
  const alpha = round(parsed.alpha(), d.channel);
  const hex = parsed.toHex().slice(0, 7);

  if (exportFormat === "hsl") {
    const { h, s, l } = parsed.toHsl();
    return { colorSpace: "hsl", components: [round(h, d.hue), round(s, d.percent), round(l, d.percent)], hex, alpha };
  }
  if (exportFormat === "oklch") {
    const { l, c, h } = parsed.toOklch();
    return {
      colorSpace: "oklch",
      components: [round(l, d.channel), round(c, d.channel), round(h, d.hue)],
      hex,
      alpha,
    };
  }
  const { r, g, b } = parsed.toRgb();
  return {
    colorSpace: "srgb",
    components: [round(r / 255, d.channel), round(g / 255, d.channel), round(b / 255, d.channel)],
    hex,
    alpha,
  };
};

class DtcgExportStrategy implements ExportStrategy {
  name = "DTCG Design Tokens";
  // Own suffix, else it shares a download filename with the plain JSON export.
  extension = "tokens.json";
  mimeType = "application/json";
  format(source: ColorSource, exportFormat: ExportFormat, precise = false): string {
    const color: Record<string, { $type: "color"; $value: DtcgColorValue }> = {};
    source.colors.forEach((item, i) => {
      color[generateColorName(i, source)] = {
        $type: "color",
        $value: toDtcgValue(item.css, exportFormat, precise),
      };
    });
    return JSON.stringify({ color }, null, 2);
  }
}

class GplExportStrategy implements ExportStrategy {
  name = "GIMP Palette (RGB)";
  extension = "gpl";
  mimeType = "text/plain";
  format(source: ColorSource): string {
    const lines = ["GIMP Palette", "Name: Coloropoly", "Columns: 0", "#"];
    source.colors.forEach((item, i) => {
      const parsed = safeColor(item.css);
      const { r, g, b } = parsed ? parsed.toRgb() : { r: 0, g: 0, b: 0 };
      const name = generateColorLabel(i, source);
      lines.push(`${String(r).padStart(3, " ")} ${String(g).padStart(3, " ")} ${String(b).padStart(3, " ")}\t${name}`);
    });
    return lines.join("\n");
  }
}

export type ExportStrategyName =
  "css" | "tailwind" | "xml" | "json" | "scss" | "less" | "csv" | "text" | "dtcg" | "gpl";

export const strategies: Record<ExportStrategyName, ExportStrategy> = {
  css: variablesStrategy("CSS Variables", "--", { wrapper: [":root {", "}"] }),
  tailwind: new TailwindExportStrategy(),
  xml: new AndroidXmlExportStrategy(),
  json: new JsonExportStrategy(),
  scss: variablesStrategy("SCSS Variables", "$", { header: "// Color Variables" }),
  less: variablesStrategy("Less Variables", "@"),
  csv: new CsvExportStrategy(),
  text: new TextExportStrategy(),
  dtcg: new DtcgExportStrategy(),
  gpl: new GplExportStrategy(),
};

function getStrategy(strategyName: string): ExportStrategy {
  const strategy = strategies[strategyName as ExportStrategyName];
  if (!strategy) throw new Error(`Unknown export strategy: ${strategyName}`);
  return strategy;
}

export function exportSource(
  source: ColorSource,
  strategyName: string,
  format: ExportFormat = "oklch",
  precise = false,
): string {
  return getStrategy(strategyName).format(source, format, precise);
}

export function exportCode(root: RootStore, strategyName: string, format: ExportFormat = "oklch"): string {
  return exportSource(getColorSource(root), strategyName, format, isPrecise(root));
}

export function exportCodeFile(root: RootStore, strategyName: string, format: ExportFormat = "oklch"): void {
  const strategy = getStrategy(strategyName);
  if (!strategy.extension) throw new Error(`Export strategy has no file format: ${strategyName}`);
  downloadFile(
    strategy.format(getColorSource(root), format, isPrecise(root)),
    generateFilename(root, strategy.extension),
    strategy.mimeType,
  );
}

export async function exportVisual(root: RootStore, strategyName: string): Promise<void> {
  const { visualStrategies } = await import("./visual-strategies");
  const strategy = visualStrategies[strategyName];
  if (!strategy) throw new Error(`Unknown visual export strategy: ${strategyName}`);
  const source = getColorSource(root);
  const blob = await strategy.render(source, root);
  downloadFile(blob, generateFilename(root, strategy.extension), strategy.mimeType);
}
