<script lang="ts">
  import { MemoryStick, HardDrive, RefreshCw } from "$lib/ui-icons";
  import { onMount } from "svelte";
  import { api } from "$lib/api";
  import type { StorageUsagePayload } from "$lib/types";

  type Usage = {used:number; total:number; sampledAt:number};
  const showDisk = import.meta.env.VITE_ORBIT_STORAGE === "1";
  const ramFile = import.meta.env.VITE_ORBIT_RAM_FILE?.trim() || "";
  const showMemory = ramFile.startsWith("/") && !ramFile.startsWith("//");
  let { allowed }: {allowed:boolean} = $props();
  let memory = $state<Usage | null>(null);
  let disk = $state<StorageUsagePayload | null>(null);
  let busy = $state(false);
  let cooling = $state(false);
  let cooldown: ReturnType<typeof setTimeout>;
  const bytes = (b:number) => (b / 1073741824).toFixed(b < 10737418240 ? 2 : 1);
  const time = (t:number) => new Date(t).toLocaleTimeString('zh-CN', { hour12:false });
  async function load() {
    if (!allowed || busy || cooling || (!showDisk && !showMemory)) return;
    busy = true;
    cooling = true;
    cooldown = setTimeout(() => cooling = false, 3000);
    // Both requests use the existing admin-only socket. Never expose host data as a static asset.
    const [drive, ram] = await Promise.allSettled([
      showDisk ? api.getStorageUsage() : null, showMemory ? api.getEditableFile(ramFile) : null
    ]);
    disk = drive.status === "fulfilled" ? drive.value : null;
    memory = null;
    if (ram.status === "fulfilled" && ram.value) {
      const [at, used, total] = ram.value.content.trim().split(/\s+/u).map(Number);
      const sampledAt = at * 1000;
      if ([used,total,sampledAt].every(Number.isSafeInteger) && total > 0 && used >= 0 && used <= total &&
          Math.abs((disk?.sampledAt ?? Date.now()) - sampledAt) <= 60000) {
        memory = {used,total,sampledAt};
      }
    }
    busy = false;
  }
  onMount(() => {void load(); return () => clearTimeout(cooldown);});
</script>
{#snippet meter(name:string, value:Usage, ratio:number, ram=false)}
  {@const percent = Math.min(100, Math.max(0, Math.round(ratio)))}
  <div class="metric" class:ram class:high={percent>=90}>
    <div class="metric-row">{#if ram}<MemoryStick size={19}/>{:else}<HardDrive size={18}/>{/if}
      <span>{name}</span><strong>{percent}%</strong></div>
    <div class="gauge" role="meter" aria-label={name} aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100">
      <i style:width={percent + '%'}></i>
    </div>
    <div class="metric-row sub"><span>{bytes(value.used)} / {bytes(value.total)} GiB</span><time>{time(value.sampledAt)}</time></div>
  </div>
{/snippet}
<div aria-live="polite">
  {#if !allowed}<p>管理员可查看服务器用量。</p>
  {:else if showDisk || showMemory}
    {#if memory}
      {@render meter("运行内存",memory,100*memory.used/memory.total,true)}
    {:else if showMemory}<p>运行内存 · {busy ? "读取中…" : "暂无最新数据"}</p>{/if}
    {#if disk?.disks.length}
      {#each disk.disks as d (d.mount)}
        {@render meter(disk.disks.length > 1 ? "存储 " + d.mount : "磁盘存储",{used:d.usedBytes,total:d.totalBytes,sampledAt:disk.sampledAt},d.usedPercent)}
      {/each}
    {:else if showDisk}<p>磁盘存储 · {busy ? "读取中…" : "暂时读取失败"}</p>{/if}
    <footer>服务器采样数据
      <button type="button" disabled={busy || cooling} onclick={load}><RefreshCw size={14} class={busy?"animate-spin":""}/> 刷新</button>
    </footer>
  {:else}
    <p>此部署未启用服务器用量统计。</p>
  {/if}
</div>
<style>
  .metric,p {padding:10px 0 17px; font-size:14px; --gauge:#18ad9e;}
  .ram {--gauge:var(--focus-blue)}
  .high {--gauge:#e98224}
  .metric-row,footer,button { display:flex; align-items:center; gap:8px; }
  .metric-row {font-weight:550}
  strong,time {margin-left:auto}
  .metric {font-variant-numeric:tabular-nums;}
  .gauge {height:8px; border-radius:6px; background:var(--focus-soft); overflow:hidden; margin:10px 0 7px;}
  i {display:block;height:100%;background:var(--gauge);border-radius:inherit;transform-origin:left;}
  @media(prefers-reduced-motion:no-preference){i {animation:fill .52s cubic-bezier(.16,1,.3,1);transition:width .3s ease;}}
  @keyframes fill{from{transform:scaleX(0)}}
  footer,.sub,p {font-size:12px;color:var(--focus-muted);font-weight:400;}
  footer {justify-content:space-between; border-top:1px solid var(--focus-line); padding-top:7px;}
  button {min-height:42px;padding:0 8px;font-size:14px;color:var(--focus-blue)}
</style>
