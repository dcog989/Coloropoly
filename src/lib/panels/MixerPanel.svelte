<script lang="ts">
import LayersPlus from "@lucide/svelte/icons/layers-plus";
import ListMinus from "@lucide/svelte/icons/list-minus";
import ListPlus from "@lucide/svelte/icons/list-plus";
import CollapseToggle from "../components/CollapseToggle.svelte";
import Swatch from "../components/Swatch.svelte";
import { PANEL_IDS } from "../constants";
import { getApp } from "../context";
import { tooltip } from "../utils/tooltip";

const app = getApp();
const { engine, toast } = app;
let collapsed = $state(app.panels.isCollapsed(PANEL_IDS.MIXER));
$effect(() => app.panels.setCollapsed(PANEL_IDS.MIXER, collapsed));

const addAll = (e?: MouseEvent) => {
  if (app.addColors(engine.mixerColors) === null) return;
  toast.showAt("Added All to Palette", e);
};

const addRow = () => {
  engine.mixerSteps = Math.min(20, engine.mixerSteps + 4);
};

const removeRow = () => {
  engine.mixerSteps = Math.max(4, engine.mixerSteps - 4);
};
</script>

<section class={["panel", { "h-auto": collapsed }]}>
  <div class={["flex flex-col items-center justify-between gap-4 lg:flex-row", { "mb-6": !collapsed }]}>
    <div class="flex w-full items-center justify-between gap-4 lg:contents">
      <h2 class="section-heading shrink-0 self-start lg:self-center">Mixer</h2>
      <div class="shrink-0 lg:order-last">
        <CollapseToggle bind:collapsed label="Mixer" controls="mixer-panel-body" />
      </div>
    </div>

    <div
      class="flex w-full min-w-0 flex-wrap items-center justify-end gap-2 lg:order-2 lg:ml-auto lg:w-auto lg:flex-1 lg:flex-nowrap"
    >
      <select
        id="mixerVariable"
        bind:value={engine.mixerAxis}
        aria-label="Mixer variable"
        class="select-control min-w-0 truncate"
      >
        <optgroup label="Variables">
          <option value="l">Lightness</option>
          <option value="c">Chroma</option>
          <option value="h">Hue</option>
          <option value="a">Alpha</option>
        </optgroup>
        <optgroup label="Harmony">
          <option value="complementary">Complementary</option>
          <option value="split-complementary">Split Complementary</option>
          <option value="double-split-complementary">Double Split Complementary</option>
          <option value="analogous">Analogous</option>
          <option value="triadic">Triadic</option>
          <option value="tetradic">Tetradic</option>
          <option value="rectangle">Rectangle</option>
        </optgroup>
      </select>

      {#if !engine.isHarmonyMode}
        <div class="control-group flex shrink-0 items-center gap-1 py-0">
          <button
            type="button"
            onclick={removeRow}
            disabled={engine.mixerSteps <= 4}
            class="icon-button-inset"
            {@attach tooltip("Remove Row")}
            aria-label="Decrease steps"
          >
            <ListMinus class="size-4" />
          </button>
          <button
            type="button"
            onclick={addRow}
            disabled={engine.mixerSteps >= 20}
            class="icon-button-inset"
            {@attach tooltip("Add Row")}
            aria-label="Increase steps"
          >
            <ListPlus class="size-4" />
          </button>
        </div>
      {/if}

      <button
        type="button"
        onclick={(e) => addAll(e)}
        class="icon-button"
        {@attach tooltip("Add all to palette")}
        aria-label="Add all to palette"
      >
        <LayersPlus class="size-4" />
      </button>
    </div>
  </div>

  <div id="mixer-panel-body" class={["grid grid-cols-4 gap-3", { hidden: collapsed }]}>
    {#each engine.mixerColors as swatch, i (swatch + i)}
      <Swatch color={swatch} index={i} />
    {/each}
  </div>
</section>
