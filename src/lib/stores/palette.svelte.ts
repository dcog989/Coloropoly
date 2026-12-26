import { PALETTE } from "../constants";
import { mergePalette, oklchOf, type PaletteColor, parsePalette } from "../utils/palette";

export type PaletteSortMode = "newest" | "oldest" | "hue" | "lightness" | "chroma";

// A corrupt value must survive the failed load so the palette can be recovered by hand.
const CORRUPT_KEY = `${PALETTE.STORAGE_KEY}.corrupt`;
const LEGACY_STORAGE_KEY = "paintbox";

export class PaletteStore {
  #colors = $state<PaletteColor[]>([]);
  #initialized = false;
  sortMode = $state<PaletteSortMode>("newest");
  saveError = $state<string | null>(null);

  init() {
    if (this.#initialized) return;
    this.#initialized = true;
    this.#colors = this.#readStored();
    window.addEventListener("storage", this.#onStorage);
  }

  #onStorage = (event: StorageEvent) => {
    if (event.key === PALETTE.STORAGE_KEY || event.key === null) {
      this.#colors = this.#readStored();
    }
  };

  destroy() {
    window.removeEventListener("storage", this.#onStorage);
  }

  #readStored(): PaletteColor[] {
    const raw = this.#readRaw();
    try {
      return parsePalette(raw, PALETTE.MAX_COLORS);
    } catch (e) {
      console.error("Failed to load palette data:", e);
      try {
        if (raw) localStorage.setItem(CORRUPT_KEY, raw);
      } catch {
        /* Nothing left to back the value up with. */
      }
      return [];
    }
  }

  #readRaw(): string | null {
    try {
      const current = localStorage.getItem(PALETTE.STORAGE_KEY);
      if (current !== null) return current;
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy !== null) {
        localStorage.setItem(PALETTE.STORAGE_KEY, legacy);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
      return legacy;
    } catch {
      return null;
    }
  }

  #saveToStorage() {
    try {
      localStorage.setItem(PALETTE.STORAGE_KEY, JSON.stringify(this.#colors));
      this.saveError = null;
    } catch (e) {
      console.error("Failed to save palette data:", e);
      this.saveError = "Could not save the palette; storage may be full.";
    }
  }

  #items = $derived.by((): PaletteColor[] => {
    const list = [...this.#colors];

    switch (this.sortMode) {
      case "hue":
        return list.sort((a, b) => (a.oklch.h || 0) - (b.oklch.h || 0));
      case "lightness":
        return list.sort((a, b) => b.oklch.l - a.oklch.l);
      case "chroma":
        return list.sort((a, b) => b.oklch.c - a.oklch.c);
      case "newest":
        return list.sort((a, b) => b.timestamp - a.timestamp);
      default:
        return list.sort((a, b) => a.timestamp - b.timestamp);
    }
  });

  get items(): PaletteColor[] {
    return this.#items;
  }

  add(css: string) {
    const item: PaletteColor = {
      id: crypto.randomUUID(),
      css,
      timestamp: Date.now(),
      oklch: oklchOf(css),
    };

    // Merge with storage so a color added by another tab in the same moment is not overwritten.
    // shortcut: two tabs adding in the same instant can still write the same stale list and lose one color.
    // Upgrade to one storage key per color if multi-tab editing ever matters.
    this.#colors = mergePalette([...this.#colors, item], this.#readStored(), PALETTE.MAX_COLORS);
    this.#saveToStorage();
  }

  remove(id: string) {
    this.#colors = this.#colors.filter((c) => c.id !== id);
    this.#saveToStorage();
  }

  clear() {
    this.#colors = [];
    this.#saveToStorage();
  }
}
