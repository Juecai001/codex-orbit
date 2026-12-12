<script lang="ts">
  let { fallbackText, path, height = 320, modified } : {
    original: string; modified: string; path: string; height?: number; fallbackText?:string;
  } = $props();
</script>
<pre class="preview" aria-label={path} style:max-height={height+"px"}>{fallbackText || modified}</pre>
<style>
  .preview {padding:12px;overflow:auto;white-space:pre;font-size:12px;line-height:1.65;color:var(--focus-text);background:var(--focus-soft);}
</style>
