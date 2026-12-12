<script lang="ts">
  import { onMount } from "svelte";
  import { startOrbit } from "$lib/orbit";
  import OrbitMark from "./OrbitMark.svelte";
  let button:HTMLButtonElement;
  let surface:HTMLCanvasElement;
  let painted=$state(false);
  onMount(()=>{
    const stop=startOrbit(surface,button);
    painted=!!stop;
    return stop;
  });
</script>
<div class="tidal-art">
  <canvas aria-hidden="true" bind:this={surface}></canvas>
  <button class="tidal-core" type="button" aria-label="触发星环动效" title="轻触或长按星环" bind:this={button}>
    {#if !painted}<OrbitMark size={98}/>{/if}
  </button>
</div>
<style>
  .tidal-art {position:relative;display:grid;place-items:center;width:146px;height:146px;isolation:isolate;}
  canvas {position:absolute;width:min(660px,100vw);height:326px;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none;}
  .tidal-core {position:absolute;inset:0;display:grid;place-items:center;border-radius:50%;touch-action:none;user-select:none;-webkit-touch-callout:none;}
  .tidal-art .tidal-core {cursor:grab;}
  .tidal-art .tidal-core:active {cursor:grabbing;}
  @media(max-width:900px){.tidal-art{width:130px;height:130px} canvas{height:300px;}}
  @media(max-height:625px){.tidal-art{width:90px;height:90px} canvas{height:225px;}}
  @media(prefers-reduced-motion:reduce){.tidal-art .tidal-core {cursor:default;touch-action:auto;}}
</style>
