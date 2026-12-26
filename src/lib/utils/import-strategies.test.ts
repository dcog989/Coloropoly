import { describe, expect, it } from "vitest";
import { importStrategies, parsePaletteFile, resolveImportStrategy } from "./import-strategies";

describe("DTCG design tokens import", () => {
  it("extracts colors from object, string and inherited-type tokens", () => {
    const tokens = JSON.stringify({
      color: {
        $type: "color",
        "hot-pink": {
          $value: { colorSpace: "srgb", components: [1, 0, 1], alpha: 1, hex: "#ff00ff" },
        },
        translucent: { $value: { colorSpace: "srgb", components: [0, 0, 0], alpha: 0.5 } },
        plain: { $value: "#00ff00" },
        oklch: { $value: { colorSpace: "oklch", components: [0.7016, 0.3225, 328.363] } },
      },
    });

    const colors = importStrategies.dtcg.parse(tokens);

    expect(colors).toContain("#ff00ff");
    expect(colors).toContain("#00ff00");
    expect(colors).toContain("#00000080");
  });

  it("skips aliases and non-color tokens", () => {
    const tokens = JSON.stringify({
      color: {
        alias: { $value: "{color.hot-pink}" },
        spacing: { $value: "16px" },
        real: { $value: "#123456" },
      },
    });

    expect(importStrategies.dtcg.parse(tokens)).toEqual(["#123456"]);
  });

  it("preserves alpha for css-string tokens", () => {
    const tokens = JSON.stringify({ color: { x: { $value: "#00ff0080" } } });

    expect(importStrategies.dtcg.parse(tokens)).toEqual(["#00ff0080"]);
  });

  it("reads the app's own string formats instead of turning them black", () => {
    const tokens = JSON.stringify({
      color: {
        okhsl: { $value: "okhsl(45 1 0.69)" },
        comma: { $value: "oklch(0.7, 0.1, 300)" },
      },
    });

    expect(importStrategies.dtcg.parse(tokens)).toEqual(["#ff7f3f", "#a890d4"]);
  });

  it("supports every registered color space and normalizes odd components", () => {
    const tokens = JSON.stringify({
      color: {
        linear: { $value: { colorSpace: "srgb-linear", components: [0.5, 0.5, 0.5] } },
        hwb: { $value: { colorSpace: "hwb", components: [0, 0, 0] } },
        lab: { $value: { colorSpace: "lab", components: [50, 0, 0] } },
        lch: { $value: { colorSpace: "lch", components: [50, 0, 0] } },
        oklab: { $value: { colorSpace: "oklab", components: [0.5, 0, 0] } },
        p3: { $value: { colorSpace: "display-p3", components: [1, 0, 0] } },
        a98: { $value: { colorSpace: "a98-rgb", components: [1, 0, 0] } },
        prophoto: { $value: { colorSpace: "prophoto-rgb", components: [1, 0, 0] } },
        rec2020: { $value: { colorSpace: "rec2020", components: [1, 0, 0] } },
        none: { $value: { colorSpace: "oklch", components: ["none", "none", "none"] } },
        empty: { $value: { colorSpace: "srgb", components: [] } },
        nonNumeric: { $value: { colorSpace: "srgb", components: [true, null, "x"] } },
      },
    });

    expect(importStrategies.dtcg.parse(tokens)).toHaveLength(12);
  });

  it("falls back to the hex field for unknown color spaces", () => {
    const tokens = JSON.stringify({
      color: { x: { $value: { colorSpace: "unknown-space", components: [1, 2, 3], hex: "#123456" } } },
    });

    expect(importStrategies.dtcg.parse(tokens)).toEqual(["#123456"]);
  });
});

describe("GIMP GPL import", () => {
  const gpl = [
    "GIMP Palette",
    "Name: Test Palette",
    "Columns: 0",
    "#",
    "255   0   0\tRed",
    "  0 255   0\tGreen",
    "  0   0 255\tBlue",
  ].join("\n");

  it("parses RGB rows into hex colors", () => {
    expect(importStrategies.gpl.parse(gpl)).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
  });

  it("resolves the strategy by extension and content", () => {
    expect(resolveImportStrategy("palette.gpl", "")).toBe(importStrategies.gpl);
    expect(resolveImportStrategy("tokens.json", "{}")).toBe(importStrategies.dtcg);
    expect(resolveImportStrategy("mystery", "GIMP Palette\n255 0 0")).toBe(importStrategies.gpl);
    expect(resolveImportStrategy("mystery", '{"color":{}}')).toBe(importStrategies.dtcg);
    expect(resolveImportStrategy("mystery", "just text")).toBeNull();
  });
});

const makeAse = (entries: Array<{ name: string; model: string; components: number[] }>): Uint8Array => {
  const encoded = entries.map((entry) => {
    const nameUnits = [...entry.name, "\0"];
    const blockLength = 2 + nameUnits.length * 2 + 4 + entry.components.length * 4 + 2;
    return { ...entry, nameUnits, blockLength };
  });
  const total = 12 + encoded.reduce((sum, entry) => sum + 6 + entry.blockLength, 0);
  const bytes = new Uint8Array(total);
  const view = new DataView(bytes.buffer);
  bytes.set([0x41, 0x53, 0x45, 0x46], 0);
  view.setUint16(4, 1, false);
  view.setUint16(6, 0, false);
  view.setUint32(8, encoded.length, false);

  let offset = 12;
  for (const entry of encoded) {
    view.setUint16(offset, 0x0001, false);
    view.setUint32(offset + 2, entry.blockLength, false);
    let p = offset + 6;
    view.setUint16(p, entry.nameUnits.length, false);
    p += 2;
    for (const unit of entry.nameUnits) {
      view.setUint16(p, unit.charCodeAt(0), false);
      p += 2;
    }
    for (let i = 0; i < 4; i++) bytes[p + i] = entry.model.charCodeAt(i);
    p += 4;
    for (const channel of entry.components) {
      view.setFloat32(p, channel, false);
      p += 4;
    }
    view.setUint16(p, 0, false);
    offset += 6 + entry.blockLength;
  }
  return bytes;
};

describe("Adobe Swatch Exchange import", () => {
  it("parses RGB, Gray and CMYK swatches and detects the binary header", () => {
    const ase = makeAse([
      { name: "Red", model: "RGB ", components: [1, 0, 0] },
      { name: "Gray", model: "Gray", components: [0.5] },
      { name: "Blue", model: "CMYK", components: [1, 1, 0, 0] },
    ]);

    expect(importStrategies.ase.parse(ase)).toEqual(["#ff0000", "#808080", "#0000ff"]);
    expect(resolveImportStrategy("palette.ase", new Uint8Array())).toBe(importStrategies.ase);
    expect(resolveImportStrategy("mystery", ase)).toBe(importStrategies.ase);
  });
});

describe("CSS custom properties import", () => {
  it("extracts color values and skips non-color declarations", () => {
    const css = `:root {
      --brand: #ff0000;
      --accent: rgb(0, 255, 0) !important;
      --spacing: 12px;
      --shadow: 0 0 2px #000;
    }`;

    expect(importStrategies.css.parse(css)).toEqual(["#ff0000", "#00ff00"]);
    expect(resolveImportStrategy("theme.css", "")).toBe(importStrategies.css);
    expect(resolveImportStrategy("mystery", css)).toBe(importStrategies.css);
  });
});

describe("hex color list import", () => {
  it("parses hashed, unhashed, short and labelled lines", () => {
    const list = "#ff0000\n00ff00\n#00f Blue\n";

    expect(importStrategies.hex.parse(list)).toEqual(["#ff0000", "#00ff00", "#0000ff"]);
    expect(resolveImportStrategy("swatches.hex", "")).toBe(importStrategies.hex);
    expect(resolveImportStrategy("mystery", list)).toBe(importStrategies.hex);
  });
});

describe("parsePaletteFile", () => {
  it("throws a readable error for unsupported files", () => {
    expect(() => parsePaletteFile("photo.png", "not a palette")).toThrow(/Unsupported palette file/);
  });

  it("decodes binary palette data for extension-based formats", () => {
    const tokens = new TextEncoder().encode('{"color":{"x":{"$value":"#abc"}}}');

    expect(parsePaletteFile("tokens.json", tokens)).toEqual(["#aabbcc"]);
  });

  it("throws when no colors are found", () => {
    expect(() => parsePaletteFile("empty.json", '{"nested":{"value":1}}')).toThrow(/No colors found/);
  });

  it("throws when the matched strategy cannot parse the file", () => {
    expect(() => parsePaletteFile("broken.json", "not valid json")).toThrow(/Could not parse/);
  });
});
