<script lang="ts">
import Minimize from "@lucide/svelte/icons/minimize";
import { quadOut } from "svelte/easing";
import { fade } from "svelte/transition";
import { getApp } from "../context";
import { trapFocus } from "../utils/focus-trap";

interface Props {
  onClose: () => void;
}

let { onClose }: Props = $props();

const { color } = getApp();
</script>

<div
  class="checkerboard fixed inset-0 z-200"
  role="dialog"
  aria-modal="true"
  aria-label="Current color fullscreen view"
  {@attach trapFocus}
  transition:fade={{ duration: 200, easing: quadOut }}
>
  <div class="absolute inset-0" style:background={color.cssVar}></div>
  <button
    type="button"
    onclick={onClose}
    class="absolute inset-0 cursor-pointer focus-visible:outline-none"
    aria-label="Exit fullscreen color view"
  ></button>
  <div class="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
    <span
      class="flex items-center gap-2 rounded-full bg-black/40 px-4 py-2 text-sm font-bold text-white backdrop-blur-md"
    >
      <Minimize class="size-4" />
      Click or press Esc to exit
    </span>
  </div>
</div>
