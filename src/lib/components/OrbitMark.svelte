<script lang="ts">
  let { size = 32, animated = false }: { size?: number; animated?: boolean } = $props();
  const id = $props.id();
  // A twisted ribbon drawn as nested, gently offset loops. No canvas or animation loop.
  const lines = $derived.by(() => {
    const n = size <= 36 ? 12 : 42;
    return Array.from({length:n}, (_, i) => {
      const t = i / (n - 1);
      let d = "";
      for(let j = 0; j < 96; j++) {
        const a = j * Math.PI / 48;
        const r = 20 + 23 * t + 5.7 * Math.cos(3 * a - 3.8 * t + 0.5) + 2.3 * Math.sin(2 * a + t);
        const x = 50 + r * Math.cos(a);
        const y = 50 + r * Math.sin(a) * 0.97;
        d += (j === 0 ? "M" : "L") + x.toFixed(2) + "," + y.toFixed(2);
      }
      return d + "Z";
    });
  });
</script>
<svg width={size} height={size} viewBox="-3 -3 106 106" class:spool={animated} aria-hidden="true" fill="none">
  <defs>
    <linearGradient id={id} x1="0" x2="0.98" y1="0.12" y2="0.82">
      <stop stop-color="#7355f5" />
      <stop offset=".43" stop-color="#315bf0" />
      <stop offset=".68" stop-color="#248df5" />
      <stop offset="1" stop-color="#2cd7c0" />
    </linearGradient>
  </defs>
  <g stroke={'url(#' + id + ')'} stroke-width={size <= 36 ? 2.7 : 0.86} stroke-linejoin="round">
    {#each lines as d, i}
      <path {d} opacity={size <= 36 ? 1 : .66 + .32 * (i / lines.length)} />
    {/each}
  </g>
</svg>
<style>
  svg { flex: none; }
  @media (prefers-reduced-motion:no-preference) {
    .spool { animation: orbit-intro 1.1s cubic-bezier(.16,1,.3,1) both; }
    .spool g { transform-origin: center; animation: breathe 12s 1s ease-in-out infinite alternate; }
    @keyframes orbit-intro { from { opacity:0; transform: scale(.72) rotate(-65deg); } }
    @keyframes breathe { from {transform: rotate(-5deg)} to {transform: rotate(20deg)} }
  }
</style>
