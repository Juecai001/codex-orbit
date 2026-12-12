<script lang="ts">
  import { Activity, Menu, ChevronDown, Search, Download, Pin, Archive, Trash2, Check, Plus } from "$lib/ui-icons";
  import type { Snippet } from "svelte";
  import type { SessionSummary } from "$lib/types";
  import FocusPanel from "./FocusPanel.svelte";
  import ServerUsage from "./ServerUsage.svelte";
  let { children, mobile, running, title = $bindable(""), selected, selectedId, readOnly, archived, hasFiles, deleting,
    searchTrigger = $bindable(), onSidebar, onSave, onSearch, onPin, onArchive, onDelete, onFiles, onNew }: {
    children?: Snippet; mobile:boolean; running:boolean; title:string; selected:SessionSummary|null; selectedId:string|null;
    readOnly:boolean; archived:boolean; hasFiles:boolean; deleting:boolean; searchTrigger?: HTMLButtonElement;
    onSidebar:()=>void; onSave:()=>void; onSearch:()=>void; onPin:()=>void; onArchive:()=>void;
    onDelete:()=>void; onFiles:()=>void; onNew:()=>void;
  } = $props();
  let popup = $state<"usage"|"session"|null>(null);
  let nextTitle = $state("");
  let serverButton = $state<HTMLButtonElement>();
  function close() { popup=null; }
  function run(action:()=>void) { close(); queueMicrotask(action); }
</script>
<header class="focus-header">
  {#if mobile}
    <button class="quiet-icon" data-testid="sidebar-toggle" aria-label="打开会话列表" type="button" onclick={onSidebar}><Menu size={21}/></button>
  {/if}
  {#if selectedId}
    <button class="thread-name" bind:this={searchTrigger} onclick={() => {nextTitle = title; popup="session";}}
      aria-label={"会话选项：" + (title || "当前会话")} aria-haspopup="dialog" type="button">
      {#if running}<i aria-label="正在回复"></i>{/if}
      <span>{title || selected?.name || "当前会话"}</span><ChevronDown size={15}/>
    </button>
  {:else}
    <span class="thread-name">新会话</span>
  {/if}
  <button class="health" bind:this={serverButton} type="button" aria-label="服务器用量" title="资源用量与 Codex 更新" aria-haspopup="dialog"
    onclick={() => popup="usage"}><Activity size={17} strokeWidth={2}/><span>服务器</span></button>
</header>
{#if popup==="usage"}
  <FocusPanel title="服务器用量" anchor={serverButton} end dismiss={close}>
    <ServerUsage allowed={!readOnly}/>
    {@render children?.()}
  </FocusPanel>
{:else if popup==="session" && selectedId}
  <FocusPanel title="会话选项" anchor={searchTrigger} dismiss={close}>
    {#if !readOnly}
      <form onsubmit={(e) => {e.preventDefault(); if (nextTitle.trim()) {title=nextTitle.trim(); onSave(); close();}}}>
        <input aria-label="会话标题" placeholder="会话标题" bind:value={nextTitle}/>
        <button class="quiet-icon" type="submit" disabled={!nextTitle.trim() || nextTitle.trim() === title} aria-label="保存标题"><Check size={17}/></button>
      </form>
      <button class="menu-line" onclick={() => run(onNew)}><Plus size={17}/>新建会话</button>
    {/if}
    <button class="menu-line" onclick={() => run(onSearch)}><Search size={17}/>查找消息</button>
    {#if hasFiles}<button class="menu-line" onclick={() => run(onFiles)}><Download size={17}/>会话文件</button>{/if}
    {#if !readOnly}
      {#if selected}<button class="menu-line" onclick={() => run(onPin)}><Pin size={17}/>{selected.pinned ? "取消置顶" : "置顶会话"}</button>{/if}
      <button class="menu-line" disabled={running} onclick={() => run(onArchive)}><Archive size={17}/>{archived ? "恢复会话" : "归档会话"}</button>
      {#if import.meta.env.VITE_ORBIT_DELETE === "1"}
        <button class="menu-line danger" disabled={deleting || running} onclick={() => run(onDelete)}><Trash2 size={17}/>删除会话</button>
      {/if}
    {/if}
  </FocusPanel>
{/if}
<style>
  .focus-header {display:flex; align-items:center; flex:none; padding:12px 26px 12px 21px; gap:8px; color:var(--focus-ink); min-height:66px; z-index:5;}
  .thread-name {display:flex;align-items:center;gap:9px;min-width:0; min-height:40px; max-width:min(72%,580px); padding:0 9px; border-radius:10px; font-size:15px; font-weight:590;}
  .thread-name span {overflow:hidden; white-space:nowrap; text-overflow:ellipsis;}
  .thread-name :global(svg) {flex:none;color:var(--focus-muted);}
  .health {margin-left:auto; display:flex; gap:7px; align-items:center; justify-content:center; font-size:13px; font-weight:500; color:var(--focus-text); padding:0 13px; height:35px; border:1px solid var(--focus-line); border-radius:18px; background:var(--focus-panel); flex:none;}
  .health :global(svg) {color:var(--focus-sea)}
  button.thread-name:hover,.health:hover {background:var(--focus-soft);}
  i {border-radius:50%;background:var(--focus-sea);width:7px;height:7px;flex:none;box-shadow:0 0 0 4px color-mix(in srgb,var(--focus-sea) 13%,transparent)}
  form {display:flex;align-items:center; padding-left:11px; border:1px solid var(--focus-line); border-radius:13px; margin:4px 0 12px;}
  input {flex:1;min-width:0;font-size:16px;}
  form button {color:var(--focus-blue);}
  @media(max-width:900px) {
    .focus-header {padding:max(5px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) 5px max(6px,env(safe-area-inset-left)); min-height:56px;gap:3px;}
    .thread-name {font-size:16px;padding:0 5px; min-height:44px;}
    .health {height:44px;border:0;background:transparent;padding:0 4px 0 10px;gap:5px;}
    .health :global(svg) {width:20px;height:20px;}
  }
  @media(max-width:365px) { .health span {display:none} .health {width:44px;padding:0;} }
</style>
