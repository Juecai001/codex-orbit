<script lang="ts">
  import type { Snippet } from "svelte";
  import { Copy, Pencil, Ellipsis, FileText } from "$lib/ui-icons";
  import FocusPanel from "./FocusPanel.svelte";
  import MarkdownMessage from "./MarkdownMessage.svelte";

  let { text, attachments, mobile, pending=false, onCopy, onEdit, onPath, expandLabel, limit, children }:{
    text:string; attachments:string[]; mobile:boolean; pending?:boolean; onCopy:()=>void;
    onEdit:(()=>void)|null; onPath:(path:string)=>void; expandLabel:string; limit:number; children:Snippet;
  }=$props();
  let menu=$state(false);
  let trigger=$state<HTMLButtonElement>();
  function choose(action:(()=>void)|null) {
    menu=false;
    if(action)queueMicrotask(action);
  }
</script>
<div class="question" class:outgoing={pending}>
  {#if !pending && text}
    {#if mobile}
      <button class="question-more" type="button" bind:this={trigger} aria-label="消息操作" aria-haspopup="dialog" onclick={()=>menu=true}>
        <Ellipsis size={17}/>
      </button>
      {#if menu}
        <FocusPanel title="消息操作" anchor={trigger} dismiss={()=>menu=false}>
          <button type="button" class="menu-line" onclick={()=>choose(onCopy)}><Copy size={17}/>复制消息</button>
          {#if onEdit}<button type="button" class="menu-line" onclick={()=>choose(onEdit)}><Pencil size={17}/>放回输入框编辑</button>{/if}
        </FocusPanel>
      {/if}
    {:else}
      <div class="question-tools">
        <button type="button" aria-label="复制消息" title="复制消息" onclick={onCopy}><Copy size={14}/></button>
        {#if onEdit}<button type="button" aria-label="放回输入框编辑" title="放回输入框编辑" onclick={onEdit}><Pencil size={14}/></button>{/if}
      </div>
    {/if}
  {/if}
  <div class="focus-user-message">
    <div class="bubble-body">
      {#if text}
        <MarkdownMessage compact {expandLabel} maxInitialChars={limit} on:openLocalPath={(e:CustomEvent<{href:string}>)=>onPath(e.detail.href)} {text}/>
      {/if}
      {#if attachments.length}
        <div class="sent-files">
          {#each attachments as file}<span><FileText size={13}/>{file}</span>{/each}
        </div>
      {/if}
    </div>
    {@render children()}
  </div>
</div>
<style>
  .question {position:relative;width:fit-content;max-width:min(85%,calc(100% - 70px));margin-left:auto;min-width:0;}
  .question-more,.question-tools {position:absolute;top:calc(50% - 18px);right:100%;display:flex;align-items:center;justify-content:center;color:var(--focus-muted);margin-right:3px;}
  .question-more {min-width:40px;height:40px;top:calc(50% - 20px);border-radius:50%;opacity:.78;}
  .question-tools {opacity:0;transition:opacity .15s; padding-right:3px;margin-right:0;}
  .question:hover .question-tools,.question:focus-within .question-tools {opacity:1;}
  .question-tools button {display:grid;place-items:center;width:32px;height:36px;border-radius:10px;}
  .question-tools button:hover,.question-more:active {background:var(--focus-soft);color:var(--focus-blue);}
  .focus-user-message {display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 11px;min-width:0;max-width:100%;justify-content:flex-end;}
  .bubble-body {flex:1 1 auto;min-width:0;max-width:100%;overflow-wrap:anywhere;}
  .sent-files {display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;}
  .sent-files span {display:flex;align-items:center;gap:4px;font-size:12px;max-width:100%;overflow-wrap:anywhere;}
  .sent-files :global(svg) {flex:none;}
  @media(max-width:900px){.question {max-width:calc(100% - 43px);}}
  @media(hover:none){.question-tools{opacity:1;}}
</style>
