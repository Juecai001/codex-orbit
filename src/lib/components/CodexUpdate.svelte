<script lang="ts">
  import type {CodexRuntimeStatus} from "$lib/types";
  import {canSelfUpdate,versionName} from "$lib/codex-update";
  import {Download,RefreshCw} from "$lib/ui-icons";
  let { runtime, busy, blocked, note, check, update }:{
    runtime:CodexRuntimeStatus|null;busy:string|null;blocked:boolean;note:string;
    check:()=>void; update:()=>void;
  }=$props();
  let confirm=$state(false);
  const updating=$derived(busy==="update");
</script>
<section aria-label="服务器 Codex">
  <div class="row">
    <strong>Codex CLI</strong>
    <span class="ver">{versionName(runtime?.version)}</span>
    <button type="button" disabled={!!busy} aria-label="检查更新" onclick={()=>{confirm=false;check()}}>
      <RefreshCw size={14} class={busy==="check"?"animate-spin":""}/>{busy==="check"?"检查中":"检查更新"}
    </button>
  </div>
  <div aria-live="polite">
    {#if note && !confirm}<p>{note}</p>{/if}
    {#if confirm}
      <p>将通过服务器临时终端运行 <code>codex update</code>，检查并安装可用更新。不会主动重启网页服务。</p>
    {:else if blocked && !updating}
      <p>对话进行中，结束后可更新。</p>
    {:else if runtime && !canSelfUpdate(runtime)}
      <p>当前安装不适用此更新器。</p>
    {/if}
  </div>
  <div class="buttons">
    {#if confirm}
      <button type="button" class="cancel" onclick={()=>confirm=false}>取消</button>
    {/if}
    <button type="button" class="primary" disabled={!!busy || blocked || !canSelfUpdate(runtime)}
      onclick={()=>{ if (confirm) {confirm=false;update();} else confirm=true; }}>
      {#if updating}<RefreshCw size={15} class="animate-spin"/>正在更新…
      {:else if confirm}确认更新
      {:else}<Download size={16}/>更新 Codex{/if}
    </button>
  </div>
</section>
<style>
  section {border-top:1px solid var(--focus-line);margin-top:7px;padding-top:7px;}
  .row,.buttons,button {display:flex;align-items:center;gap:8px;font-size:14px;}
  strong {font-weight:600;}
  .ver {font-size:13px;color:var(--focus-muted);font-variant-numeric:tabular-nums;}
  button {min-height:42px;color:var(--focus-blue);justify-content:center;border-radius:12px;font-weight:530;}
  .row button {margin-left:auto;font-size:13px;padding-inline:6px;}
  .buttons {margin-top:7px;}
  .primary {background:var(--focus-selected);flex:1;}
  .primary:enabled:hover {background:#345fec;color:white;}
  .cancel {background:var(--focus-soft);color:var(--focus-text);flex:.6;}
  p {font-size:13px;line-height:1.65;color:var(--focus-muted);margin:0 0 10px;}
  @media(max-width:900px) {button {min-height:44px;}}
</style>
