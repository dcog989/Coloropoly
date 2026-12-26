<script lang="ts">
import Copy from "@lucide/svelte/icons/copy";
import DecimalsArrowLeft from "@lucide/svelte/icons/decimals-arrow-left";
import DecimalsArrowRight from "@lucide/svelte/icons/decimals-arrow-right";
import { quadOut } from "svelte/easing";
import { fade, scale } from "svelte/transition";
import { getApp } from "../context";
import { trapFocus } from "../utils/focus-trap";
import type { ExportFormat } from "../utils/formatters";
import { exportCode, exportCodeFile, strategies } from "../utils/strategies";
import { tooltip } from "../utils/tooltip";

interface Props {
  onClose: () => void;
}

let { onClose }: Props = $props();

const app = getApp();

let exportFormat = $state<ExportFormat>("oklch");
const precise = $derived(app.precision === "precise");

const exports = $derived.by(() =>
  Object.entries(strategies).map(([key, strategy]) => ({
    key,
    name: strategy.name,
    content: exportCode(app, key, exportFormat, precise),
  })),
);
</script>

<div
  class="fixed inset-0 z-50 flex items-start justify-center p-4 pt-12 md:p-8 md:pt-16"
  transition:fade={{ duration: 300, easing: quadOut }}
>
  <button type="button" class="modal-scrim" onclick={onClose} aria-label="Close export dialog"></button>
  <div
    class="modal-panel relative max-h-[90vh] w-full max-w-3xl space-y-6 overflow-y-auto md:space-y-8"
    role="dialog"
    aria-modal="true"
    aria-labelledby="export-modal-title"
    {@attach trapFocus}
    transition:scale={{ duration: 300, easing: quadOut, start: 0.95 }}
  >
    <header class="flex items-center justify-between pb-4">
      <h2 class="modal-title" id="export-modal-title">Export Code</h2>
      <div class="flex items-center gap-2 md:gap-4">
        <select bind:value={exportFormat} aria-label="Export color format" class="select-control">
          <option value="oklch">OKLCH</option>
          <option value="hex">HEX</option>
          <option value="hsl">HSL</option>
          <option value="rgb">RGB</option>
        </select>
        <button
          type="button"
          onclick={() => (app.precision = precise ? "practical" : "precise")}
          class="icon-button p-1.5"
          aria-label="Toggle number precision"
          aria-pressed={precise}
          {@attach tooltip(precise ? "Precise → Practical" : "Practical → Precise")}
        >
          {#if precise}
            <DecimalsArrowRight class="size-4" />
          {:else}
            <DecimalsArrowLeft class="size-4" />
          {/if}
        </button>
        <button type="button" onclick={onClose} class="modal-close" aria-label="Close">×</button>
      </div>
    </header>
    <div class="space-y-6">
      {#each exports as exportItem (exportItem.key)}
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <span class="sub-label">{exportItem.name}</span>
            <button
              type="button"
              onclick={() => exportCodeFile(app, exportItem.key, exportFormat, precise)}
              class="small-button shrink-0 border-(--ui-border) hover:border-(--current-color) hover:bg-(--current-color) hover:text-on-current"
            >
              Download
            </button>
          </div>
          <div class="relative">
            <pre
              class="max-h-50 overflow-auto rounded-2xl border border-(--ui-border) bg-(--ui-bg) p-4 pr-14 font-mono text-xs md:p-6 md:pr-14"
            >{exportItem.content}</pre>
            <button
              type="button"
              onclick={(e) => app.copy(exportItem.content, e)}
              class="icon-button absolute top-4 right-4 cursor-pointer"
              aria-label="Copy {exportItem.name}"
              {@attach tooltip(`Copy ${exportItem.name}`)}
            >
              <Copy class="size-4" />
            </button>
          </div>
        </div>
      {/each}
    </div>
  </div>
</div>
