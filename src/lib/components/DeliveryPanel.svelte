<script lang="ts">
  import { onMount } from "svelte";
  import { X, Download } from "$lib/ui-icons";
  import { portal } from "$lib/actions/portal";
  import { resolveDeliveryPath, downloadDeliveryFile } from "$lib/delivery-files";
  import DeliveryFiles from "./DeliveryFiles.svelte";
  let { paths = [], cwd = "", onClose }: { paths?: string[]; cwd?: string; onClose: () => void } = $props();
  let pathInput = $state("");
  let busy = $state(false);
  let message = $state("");
  let failed = $state(false);
  let dialog: HTMLDivElement;
  onMount(() => { const previous = document.activeElement as HTMLElement | null; dialog.focus(); return () => previous?.focus(); });
  async function download() {
    if (busy) return;
    const path = resolveDeliveryPath(pathInput, cwd);
    if (!path) { failed = true; message = "请输入服务器文件路径，不是网页地址或文件夹。"; return; }
    busy = true; message = ""; failed = false;
    try { const result = await downloadDeliveryFile(path); message = `已发起下载：${result.name}`; }
    catch (error) { failed = true; message = error instanceof Error ? error.message : String(error); }
    finally { busy = false; }
  }
  function keydown(event: KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key === "Tab") {
      const items = [...dialog.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")];
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  }
</script>
<div use:portal class="delivery-backdrop">
  <div bind:this={dialog} class="delivery-panel" role="dialog" aria-modal="true" aria-label="交付文件" tabindex="-1" onkeydown={keydown} data-testid="delivery-panel">
    <header><h2><Download size={18}/>交付文件</h2><button type="button" aria-label="关闭交付文件" onclick={onClose}><X size={20}/></button></header>
    <p>这里汇总已加载对话中引用的文件，也可以输入网关允许访问的文件路径。</p>
    <DeliveryFiles {paths}/>
    {#if !paths.length}<p>暂未识别到文件链接。可以粘贴助手提供的完整路径下载。</p>{/if}
    <form onsubmit={(event) => { event.preventDefault(); void download(); }}>
      <label for="delivery-path">按文件路径下载</label>
      <input id="delivery-path" bind:value={pathInput} placeholder="例如 /srv/reports/报告.pdf" autocomplete="off" autocapitalize="none" spellcheck="false"/>
      <button class="delivery-submit" aria-busy={busy} disabled={busy || !pathInput.trim()} type="submit">{busy ? "正在准备下载…" : "下载此文件"}</button>
    </form>
    {#if message}<p class:error={failed} role={failed ? "alert" : "status"}>{message}</p>{/if}
    <p>下载权限、目录与大小限制由网关决定。请确认文件存在，并在分享前检查敏感内容。</p>
  </div>
</div>
<style>
 .delivery-backdrop { position: fixed; inset: 0; z-index: var(--z-modal); display: grid; place-items: center; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); background: #0f172a73; }
 .delivery-panel { width: min(100%, 620px); min-width: 0; max-height: min(84dvh, calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom))); overflow-y: auto; overscroll-behavior: contain; padding: 22px; border: 1px solid var(--line); border-radius: 18px; background: var(--panel-strong); color: var(--ink); box-shadow: 0 18px 65px var(--shadow-color); outline: none; }
 header,h2 { display: flex; align-items: center; gap: 8px; } header { justify-content: space-between; } h2 { font-size: 18px; font-weight: 700; }
 header button { min-width: 44px; min-height: 44px; display: grid; place-items: center; border-radius: 10px; color: var(--muted); } header button:hover { background: var(--panel-soft); color: var(--ink-strong); }
 p { font-size: 13px; color: var(--muted); line-height: 1.65; margin: 10px 0; overflow-wrap: anywhere; }
 form { margin-top: 18px; display: grid; gap: 8px; } label { font-size: 13px; font-weight: 600; }
 input { min-width: 0; width: 100%; min-height: 44px; border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; background: var(--panel-soft); color: inherit; font-size: 16px; }
 .delivery-submit { min-height: 44px; border-radius: 10px; padding: 10px; background: #172033; color: white; font-size: 13px; font-weight: 600; } .delivery-submit:hover:not(:disabled) { background: #334155; } button:disabled { opacity: .5; cursor: not-allowed; }
 .error { color: var(--danger); }
 @media(max-width:600px) { .delivery-panel { padding: 16px; border-radius: 16px; } }
</style>
