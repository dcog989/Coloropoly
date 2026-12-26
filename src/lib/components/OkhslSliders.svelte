<script lang="ts">
import { untrack } from "svelte";
import { getApp } from "../context";
import { okhslGradient } from "../utils/gradients";
import Slider from "./Slider.svelte";

const { color } = getApp();

const ACHROMATIC_S_THRESHOLD = 0.05;
const EDGE_L_THRESHOLD = 0.1;

const local = $state(
  untrack(() => ({
    h: color.h,
    s: color.okhslComp.s,
    l: color.okhslComp.l,
  })),
);

$effect(() => {
  const { h, s, l } = color.okhslComp;
  const prev = untrack(() => local);
  const hasHue = s > ACHROMATIC_S_THRESHOLD && l > EDGE_L_THRESHOLD && l < 100 - EDGE_L_THRESHOLD;
  const atEdgeLightness = l <= EDGE_L_THRESHOLD || l >= 100 - EDGE_L_THRESHOLD;
  // Mutate in place so each channel keeps its identity; a wholesale reassignment
  // would invalidate every gradient ramp, including ones whose channels did not change.
  local.h = hasHue ? h : prev.h;
  // Black and white have no saturation of their own; keep the last value so
  // dragging lightness to either end does not wipe it.
  local.s = atEdgeLightness ? prev.s : s;
  local.l = l;
});

const update = () => color.setOkhslValues(local.h, local.s, local.l);
</script>

<Slider
  label="Hue"
  bind:value={local.h}
  displayValue={`${local.h.toFixed(color.hueDecimals)}°`}
  min={0}
  max={360}
  step={color.hueStep}
  {...okhslGradient("h", local)}
  oninput={update}
/>
<Slider
  label="Saturation"
  bind:value={local.s}
  displayValue={(local.s / 100).toFixed(color.channelDecimals)}
  min={0}
  max={100}
  step={color.channelStep * 100}
  {...okhslGradient("s", local)}
  oninput={update}
/>
<Slider
  label="Lightness"
  bind:value={local.l}
  displayValue={(local.l / 100).toFixed(color.channelDecimals)}
  min={0}
  max={100}
  step={color.channelStep * 100}
  {...okhslGradient("l", local)}
  oninput={update}
/>
