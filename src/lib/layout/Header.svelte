<script lang="ts">
import Maximize from "@lucide/svelte/icons/maximize";
import Moon from "@lucide/svelte/icons/moon";
import RefreshCw from "@lucide/svelte/icons/refresh-cw";
import Search from "@lucide/svelte/icons/search";
import Sun from "@lucide/svelte/icons/sun";
import { fade } from "svelte/transition";
import Title from "../components/Title.svelte";
import { getApp } from "../context";
import { PENDING_COLOR_NAME } from "../utils/strategies";
import { tooltip } from "../utils/tooltip";

interface Props {
  onSearch: () => void;
  onFullscreen: () => void;
}

let { onSearch, onFullscreen }: Props = $props();

const { color, engine, theme } = getApp();

// No hex placeholder: on reload it paints for a frame and then cross-fades to the
// name, which reads as a flash. An empty title until the name is known looks cleaner.
const name = $derived(engine.closestName === PENDING_COLOR_NAME ? "" : engine.closestName);
</script>

<!-- -webkit-mask-image kept for older WebKit/Safari; unprefixed mask-image serves modern engines -->
<header
  class="sticky top-0 z-50 bg-[color-mix(in_oklch,var(--current-color)_20%,transparent)] backdrop-blur-sm transition-colors duration-500"
  style="mask-image: linear-gradient(to bottom, black 50%, transparent 100%); -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"
>
  <div class="grid w-full grid-cols-[auto_1fr_auto_auto_auto] items-center gap-2 p-4 sm:gap-4 sm:px-8 sm:py-6 md:pb-8">
    <button
      type="button"
      onclick={onSearch}
      class="header-button"
      aria-label="Search colors"
      {@attach tooltip("Search color library")}
    >
      <Search
        class="
                  size-5
                  sm:size-6
                "
      />
    </button>

    <div class="grid min-h-10 grid-cols-1 place-items-center overflow-hidden min-w-0 lg:min-h-12">
      {#key name}
        <div class="col-start-1 row-start-1 flex w-full justify-center" transition:fade={{ duration: 500 }}>
          <Title {name} />
        </div>
      {/key}
    </div>

    <button
      type="button"
      onclick={() => color.randomize()}
      class="header-button"
      aria-label="Random color"
      {@attach tooltip("Generate random color")}
    >
      <RefreshCw
        class="
                  size-5
                  sm:size-6
                "
      />
    </button>
    <button
      type="button"
      onclick={onFullscreen}
      class="header-button"
      aria-label="View color fullscreen"
      {@attach tooltip("View color fullscreen")}
    >
      <Maximize class="size-5 sm:size-6" />
    </button>
    <button
      type="button"
      onclick={() => theme.toggle()}
      class="header-button"
      aria-label="Toggle Theme"
      {@attach tooltip("Toggle Light/Dark Mode")}
    >
      {#if theme.current === "dark"}
        <Moon class="size-5 sm:size-6" />
      {:else}
        <Sun class="size-5 sm:size-6" />
      {/if}
    </button>
  </div>
</header>
