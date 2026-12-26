import { PALETTE } from "../constants";
import { evictedCount } from "../utils/palette";
import { ColorStore } from "./color.svelte";
import { EngineStore } from "./engine.svelte";
import { ImageStore } from "./image.svelte";
import { PaletteStore } from "./palette.svelte";
import { PanelStore } from "./panels.svelte";
import { ThemeStore } from "./theme.svelte";
import { ToastStore } from "./toast.svelte";
import "../utils/color-plugins";

export class RootStore {
  precision = $state<"precise" | "practical">("practical");
  color: ColorStore;
  toast = new ToastStore();
  palette = new PaletteStore();
  panels = new PanelStore();
  image = new ImageStore();
  theme = new ThemeStore();
  engine: EngineStore;

  constructor() {
    // ColorStore depends on precision getter
    this.color = new ColorStore(() => this.precision);
    // Engine depends on Color
    this.engine = new EngineStore(this.color);
  }

  init() {
    this.theme.init();
    this.palette.init();
    this.engine.init();
  }

  destroy() {
    this.engine.destroy();
    this.image.destroy();
    this.palette.destroy();
  }

  async copy(text: string, e?: MouseEvent) {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.showAt("Copied", e);
    } catch {
      this.toast.showAt("Copy failed", e);
    }
  }

  /**
   * Add colors, asking first when the palette cap would drop saved ones.
   * Returns how many colors the cap dropped, or null when the user cancels.
   */
  addColors(colors: readonly string[]): number | null {
    const dropped = evictedCount(this.palette.items, colors, PALETTE.MAX_COLORS);
    if (
      dropped > 0 &&
      !confirm(`Adding will remove your ${dropped} oldest saved color${dropped === 1 ? "" : "s"}. Continue?`)
    ) {
      return null;
    }

    for (const css of colors) this.palette.add(css);
    return dropped;
  }
}
