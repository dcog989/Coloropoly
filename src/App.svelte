<script lang="ts">
import Keyboard from "@lucide/svelte/icons/keyboard";
import { onDestroy } from "svelte";
import { version } from "../package.json";
import FullscreenColor from "./lib/components/FullscreenColor.svelte";
import Toast from "./lib/components/Toast.svelte";
import { setApp } from "./lib/context";
import ColorSetsSection from "./lib/layout/ColorSetsSection.svelte";
import Header from "./lib/layout/Header.svelte";
import ExportModal from "./lib/modals/ExportModal.svelte";
import InfoModal from "./lib/modals/InfoModal.svelte";
import SearchModal from "./lib/modals/SearchModal.svelte";
import ColorPickerPanel from "./lib/panels/ColorPickerPanel.svelte";
import ContrastPanel from "./lib/panels/ContrastPanel.svelte";
import ImagePanel from "./lib/panels/ImagePanel.svelte";
import MixerPanel from "./lib/panels/MixerPanel.svelte";
import PalettePanel from "./lib/panels/PalettePanel.svelte";
import { RootStore } from "./lib/stores/root.svelte";
import { usesDarkText } from "./lib/utils/text-contrast";
import { fromColorHash, toColorHash } from "./lib/utils/url-color";

// Create Root Store
const app = new RootStore();

// Provide to Context
setApp(app);

// Initial stores access for root logic
const { color, toast } = app;

let showExport = $state(false);
let showSearch = $state(false);
let showFullscreen = $state(false);
let activeInfo = $state<{ title: string; content: string } | null>(null);

// URL hash color sync — a shared link wins on load, then the current color mirrors
// back. The hash holds the value the picker displays, so the link matches the field;
// a plain hex link still works.
const URL_WRITE_DELAY_MS = 250;

const applyHashColor = () => {
  const value = fromColorHash(location.hash);
  if (value) color.set(value);
};
// A reload starts from a fresh random color; only a shared link restores its hash.
const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
if (navigation?.type === "reload") {
  history.replaceState(null, "", location.pathname + location.search);
} else {
  // Restore the color before the stores init so the first name search uses it.
  applyHashColor();
}

// Initialize logic
app.init();

const modalOpen = $derived(showSearch || showExport || showFullscreen || activeInfo !== null);

const openSearch = () => {
  showExport = false;
  activeInfo = null;
  showSearch = true;
};

const openExport = () => {
  showSearch = false;
  activeInfo = null;
  showExport = true;
};

// Fullscreen must be requested inside the click handler so the browser still sees
// the user gesture; a rejected request (unsupported or denied) keeps the overlay
// as a viewport-sized fallback.
const openFullscreen = () => {
  showFullscreen = true;
  document.documentElement.requestFullscreen().catch(() => {});
};

const closeFullscreen = () => {
  showFullscreen = false;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};

// The browser exits fullscreen on its own Esc handling, so mirror that into state.
const handleFullscreenChange = () => {
  if (!document.fullscreenElement && showFullscreen) showFullscreen = false;
};

// Cleanup
onDestroy(() => {
  app.destroy();
});

// Global CSS variable sync with optimized batching
let rafId: number | null = null;
let hashWriteTimer: number | null = null;
$effect(() => {
  // Read reactive values
  const cssVar = color.cssVar;
  const solid = color.hex;
  const hStr = color.h.toString();
  const c = color.c;
  const hash = toColorHash(color.share);

  // Cancel pending update
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
  }

  // Batch DOM writes in next frame
  rafId = requestAnimationFrame(() => {
    const root = document.documentElement;

    // Batch all style changes together to minimize reflows
    root.style.setProperty("--current-color", cssVar);
    root.style.setProperty("--current-color-solid", solid);
    root.style.setProperty("--current-ui-chroma-scale", String(Math.min(1, c / 0.06)));
    // color.h already remembers the last hue with real chroma, so a neutral keeps it.
    root.style.setProperty("--current-hue", hStr);
    if (c > 0.001) {
      root.removeAttribute("data-achromatic");
    } else {
      root.setAttribute("data-achromatic", "");
    }

    // The on-current text is paired with the opaque solid background above.
    const needsDarkText = usesDarkText(solid);
    root.setAttribute("data-color-contrast", needsDarkText ? "dark" : "light");

    // Mirror the color to the URL after the slider settles. One write per frame trips
    // Safari's history limit (100 calls per 30 s) and throws. The hash always holds
    // the last color: each change reschedules this timer.
    if (location.hash !== hash) {
      if (hashWriteTimer !== null) clearTimeout(hashWriteTimer);
      hashWriteTimer = window.setTimeout(() => {
        hashWriteTimer = null;
        history.replaceState(null, "", hash);
      }, URL_WRITE_DELAY_MS);
    }

    rafId = null;
  });

  // Cleanup on effect re-run
  return () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
    }
    if (hashWriteTimer !== null) {
      clearTimeout(hashWriteTimer);
      hashWriteTimer = null;
    }
  };
});

// Lock background scrolling while a dialog is open.
$effect(() => {
  document.body.style.overflow = modalOpen ? "hidden" : "";
  return () => {
    document.body.style.overflow = "";
  };
});

const handleKeyboard = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "k") {
    e.preventDefault();
    openSearch();
  }
  if ((e.metaKey || e.ctrlKey) && e.key === "s") {
    e.preventDefault();
    if (app.addColors([color.cssVar]) !== null) toast.show("Added to Palette");
  }
  if (e.key === "Escape") {
    if (showFullscreen) closeFullscreen();
    else if (showSearch) showSearch = false;
    else if (showExport) showExport = false;
    else activeInfo = null;
  }
};

const infoContent = {
  oklch: {
    title: "Why the Colors Look Right",
    content: `<div class="space-y-4"><p>Most color pickers use a system called HSL. It is simple, but it doesn't match how our eyes work — at the same "brightness" setting, yellow looks much brighter than blue. This app uses two newer systems that behave the way we actually see color.</p><ul class="list-disc pl-5 space-y-2"><li><strong>OKHSL (the default):</strong> works like the familiar hue, saturation and lightness sliders, but every step looks even. Saturation stops at the brightest your screen can show, so the sliders never slide into dull or broken colors.</li><li><strong>OKLCH:</strong> the same idea, but it swaps saturation for <strong>chroma</strong> — how strong the color is. It gives you finer control and can describe very vivid colors.</li><li><strong>Even brightness:</strong> 50% looks equally bright for every color, so palettes and gradients stay smooth instead of turning muddy in the middle.</li></ul></div>`,
  },
  analysis: {
    title: "How Image Analysis Works",
    content: `<div class="space-y-4"><p>This tool looks at the colors in your picture and picks out a short, useful set that represents it.</p><ol class="list-decimal pl-5 space-y-2"><li><strong>Shrinking:</strong> the image is scaled down so it can be read quickly.</li><li><strong>Grouping:</strong> similar pixels are gathered together so near-identical shades don't count twice.</li><li><strong>Choosing:</strong> the tool finds the color that best stands for each group.</li><li><strong>Ordering:</strong> the results are sorted by how common they are, how vivid they are, or how light or dark they are.</li></ol><p class="opacity-70 mt-4">Everything happens on your own device — your images are never uploaded anywhere.</p></div>`,
  },
  contrast: {
    title: "Checking Readability",
    content: `<div class="space-y-4"><p>To ensure content is legible against its background, there are two metrics: WCAG and APCA. TL;DR - use APCA.</p>
    <ul class="list-disc pl-5 space-y-2"><li><strong>WCAG (Web Content Accessibility Guidelines):</strong> the current W3C accessibility standard, it doesn't always match what people can see. It gives a simple ratio: Pass = AA 4.5:1 for normal text or 3:1 for large text; AAA = 7:1 for normal text or 4.5:1 for large text.</li><li><strong>APCA (Accessible Perceptual Contrast Algorithm):</strong> a candidate for the next W3C standard, it more accurately reflects what people can see. Pass = Lc 75+ is good for all text, Lc 60+ for large text and headlines, Lc 45+ for large headlines only, Lc 30+ for spot or disabled text only; below Lc 30 fails for all.</li></ul></div>`,
  },
  shortcuts: {
    title: "Keyboard Shortcuts",
    content: `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div class="p-4 bg-(--ui-bg) rounded-xl border border-(--ui-border) flex justify-between items-center"><span class="section-heading">Search</span><span class="font-mono font-bold bg-(--ui-card) px-2 py-1 rounded text-sm">Ctrl/⌘ + K</span></div>
                <div class="p-4 bg-(--ui-bg) rounded-xl border border-(--ui-border) flex justify-between items-center"><span class="section-heading">Save Color</span><span class="font-mono font-bold bg-(--ui-card) px-2 py-1 rounded text-sm">Ctrl/⌘ + S</span></div>
                <div class="p-4 bg-(--ui-bg) rounded-xl border border-(--ui-border) flex justify-between items-center"><span class="section-heading">Close Modal</span><span class="font-mono font-bold bg-(--ui-card) px-2 py-1 rounded text-sm">Esc</span></div>
            </div>`,
  },
};

const showInfo = (key: keyof typeof infoContent) => {
  showSearch = false;
  showExport = false;
  activeInfo = infoContent[key];
};
</script>

<svelte:window onkeydown={handleKeyboard} onhashchange={applyHashColor} onfullscreenchange={handleFullscreenChange} />

<div class="flex min-h-screen flex-col pb-20 font-sans antialiased transition-colors duration-500" inert={modalOpen}>
  <Header onSearch={openSearch} onFullscreen={openFullscreen} />

  <main
    class="grid w-full grid-cols-1 content-start gap-4 p-4 pt-0 sm:gap-6 sm:p-6 sm:pt-0 md:gap-8 md:p-8 md:pt-0 min-[1920px]:grid-cols-[minmax(0,1fr)_600px_500px] min-[1920px]:grid-rows-[auto_auto] min-[1920px]:px-16"
  >
    <div class="min-h-0 min-w-64 w-full max-h-[48rem] min-[1920px]:col-start-1 min-[1920px]:row-start-1">
      <ColorPickerPanel />
    </div>

    <div
      class="min-h-0 flex flex-col gap-4 items-center justify-center sm:gap-6 md:flex-row md:items-stretch md:gap-8 min-[1920px]:col-start-2 min-[1920px]:col-span-2 min-[1920px]:row-start-1"
    >
      <div class="min-h-0 min-w-0 w-full max-w-[600px] max-h-[48rem]">
        <MixerPanel />
      </div>

      <div class="min-h-0 min-w-0 w-full max-w-[500px] max-h-[48rem]">
        <PalettePanel onExport={openExport} />
      </div>
    </div>

    <div
      class="min-h-0 flex flex-col gap-4 items-center justify-center sm:gap-6 md:gap-8 md:flex-row md:items-stretch min-[1920px]:col-span-full min-[1920px]:row-start-2"
    >
      <div class="min-h-0 min-w-0 w-full max-w-2xl max-h-[42.5rem] flex-1">
        <ImagePanel />
      </div>

      <div class="min-h-0 min-w-0 w-full max-w-2xl max-h-[42.5rem] flex-1">
        <ContrastPanel />
      </div>
    </div>
  </main>

  <div class="mx-auto w-full max-w-[1600px] px-4 pb-4 sm:px-6 sm:pb-6 md:px-8 md:pb-8 min-[1920px]:px-16">
    <ColorSetsSection />
  </div>

  <footer
    class="bg-(--current-color-solid) text-on-current mx-auto flex w-full flex-wrap items-center justify-between gap-4 px-4 py-6 opacity-80 transition-opacity hover:opacity-100 sm:px-8"
  >
    <div class="flex flex-wrap gap-6 text-sm font-bold tracking-widest">
      <button onclick={() => showInfo("oklch")} type="button" class="footer-link">Why Okhsl + Oklch?</button>
      <span class="footer-divider">|</span>
      <button onclick={() => showInfo("analysis")} type="button" class="footer-link">Image Analysis?</button>
      <span class="footer-divider">|</span>
      <button onclick={() => showInfo("contrast")} type="button" class="footer-link">Good Contrast?</button>
      <span class="footer-divider">|</span>
      <a href="https://github.com/dcog989/Coloropoly" class="footer-link">GitHub</a>
      <span class="footer-divider">|</span>
      <span class="opacity-30">v{version}</span>
    </div>

    <button
      onclick={() => showInfo("shortcuts")}
      type="button"
      class="rounded-lg p-2 transition-colors hover:bg-black/10 dark:hover:bg-white/10"
      aria-label="Keyboard Shortcuts"
    >
      <Keyboard class="size-5" />
    </button>
  </footer>
</div>

{#if showSearch}
  <SearchModal onClose={() => (showSearch = false)} />
{/if}

{#if showExport}
  <ExportModal onClose={() => (showExport = false)} />
{/if}

{#if activeInfo}
  <InfoModal title={activeInfo.title} content={activeInfo.content} onClose={() => (activeInfo = null)} />
{/if}

{#if showFullscreen}
  <FullscreenColor onClose={closeFullscreen} />
{/if}

<Toast />
