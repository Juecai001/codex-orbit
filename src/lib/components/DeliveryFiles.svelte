<script lang="ts">
  import { Download, File, LoaderCircle } from "$lib/ui-icons";
  import { downloadDeliveryFile } from "$lib/delivery-files";
  let { paths = [] }: { paths?: string[] } = $props();
  let busy = $state<string | null>(null);
  let message = $state("");
  let failed = $state(false);
  async function download(path: string) {
    if (busy) return;
    busy = path; message = ""; failed = false;
    try {
      const result = await downloadDeliveryFile(path);
      message = `已发起下载：${result.name}（${result.size.toLocaleString()} 字节）`;
    } catch (error) {
      failed = true; message = error instanceof Error ? error.message : String(error);
    } finally { busy = null; }
  }
</script>
{#if paths.length}
  <section class="delivery-files" aria-label="文件下载" data-testid="delivery-files">
    <h4><Download size={14}/>文件下载 <span class="delivery-count">{paths.length}</span></h4>
    {#each paths as path (path)}
      <div class="delivery-row">
        <File size={17}/>
        <div class="delivery-name"><strong>{path.split("/").at(-1)}</strong><span title={path}>{path}</span></div>
        <button type="button" disabled={busy !== null} aria-busy={busy === path} aria-label={"下载 " + path.split("/").at(-1)} onclick={() => download(path)}>
          {#if busy === path}<LoaderCircle size={15} class="animate-spin"/>{:else}<Download size={15}/>{/if}<span>下载</span>
        </button>
      </div>
    {/each}
    {#if message}<p class:error={failed} role={failed ? "alert" : "status"}>{message}</p>{/if}
  </section>
{/if}
<style>
  .delivery-files { border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-top: 12px; background: var(--panel-soft); min-width: 0; }
  h4 { display: flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 700; margin: 0 0 6px; }
  .delivery-count { margin-left: auto; border: 1px solid var(--line); border-radius: 99px; min-width: 22px; padding: 1px 6px; text-align: center; font-size: 11px; font-weight: 600; color: var(--muted); }
  .delivery-row { display: flex; align-items: center; gap: 10px; padding: 9px 0; min-width: 0; }
  .delivery-row + .delivery-row { border-top: 1px solid var(--line); }
  .delivery-row > :global(svg) { flex-shrink: 0; color: var(--muted); }
  .delivery-name { flex: 1; min-width: 0; display: grid; gap: 3px; }
  strong { font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
  .delivery-name span { font-size: 11px; color: var(--muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--line); border-radius: 8px; padding: 8px 12px; min-height: 40px; flex-shrink: 0; font-size: 12px; font-weight: 600; background: var(--panel-strong); transition: border-color 150ms ease, background-color 150ms ease; }
  button:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-soft); }
  button:disabled { opacity: .55; cursor: wait; }
  p { font-size: 12px; line-height: 1.5; overflow-wrap: anywhere; margin-top: 5px; }
  .error { color: var(--danger); }
  @media (max-width: 900px) { button { min-height: 44px; min-width: 44px; } }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
