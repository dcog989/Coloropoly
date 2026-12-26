import { beforeEach, describe, expect, it } from "vitest";
import { PALETTE } from "../constants";
import { PaletteStore } from "./palette.svelte";

const stored = () => JSON.parse(localStorage.getItem(PALETTE.STORAGE_KEY) ?? "[]") as Array<{ css: string }>;

describe("PaletteStore", () => {
  beforeEach(() => localStorage.clear());

  it("writes every change to storage", () => {
    const store = new PaletteStore();
    store.init();

    store.add("#ff0000");
    expect(stored().map((item) => item.css)).toEqual(["#ff0000"]);

    store.remove(store.items[0]?.id ?? "");
    expect(stored()).toEqual([]);

    store.add("#00ff00");
    store.clear();
    expect(stored()).toEqual([]);

    store.destroy();
  });

  it("migrates colors saved under the old storage key", () => {
    const legacy = [{ id: "x", css: "#00ff00", timestamp: 1 }];
    localStorage.setItem("paintbox", JSON.stringify(legacy));

    const store = new PaletteStore();
    store.init();

    expect(store.items.map((item) => item.css)).toEqual(["#00ff00"]);
    expect(localStorage.getItem("paintbox")).toBeNull();
    expect(localStorage.getItem(PALETTE.STORAGE_KEY)).not.toBeNull();
    store.destroy();
  });

  it("adopts colors written by another tab", () => {
    const store = new PaletteStore();
    store.init();
    const other = [{ id: "x", css: "#00ff00", timestamp: 1, oklch: { l: 0.5, c: 0.1, h: 120, alpha: 1 } }];

    localStorage.setItem(PALETTE.STORAGE_KEY, JSON.stringify(other));
    window.dispatchEvent(new StorageEvent("storage", { key: PALETTE.STORAGE_KEY }));

    expect(store.items.map((item) => item.css)).toEqual(["#00ff00"]);
    store.destroy();
  });
});
