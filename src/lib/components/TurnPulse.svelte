<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronDown, History, AlertCircle, Check } from "$lib/ui-icons";
  import { startOf,endOf } from "$lib/message-time";
  import { elapsedLabel, type TurnActivity } from "$lib/turn-activity";
  import type { CodexTurn } from "$lib/types";
  import MarkdownMessage from "./MarkdownMessage.svelte";

  let { activity:a, turn, live, expanded, partial=false, onToggle, pending=false, plan, loading=false, children }: {
    activity:TurnActivity; partial?:boolean; turn:CodexTurn; live:boolean; expanded:boolean; pending?:boolean;
    onToggle:()=>void; plan?:{plan:{step:string;status:string}[]; explanation:string|null};
    loading?:boolean; children:Snippet;
  }=$props();

  let now=$state(Date.now());
  let recordsOpen=$state(false);
  let more=$state(false);
  const began=$derived(startOf(turn));
  const duration=$derived(partial ? 0 : live ? (began ? now-began : 0) : turn.durationMs ?? (began ? (endOf(turn) ?? began)-began : 0));
  const issue=$derived(!partial && ["failed","error","systemError"].includes(turn.status));
  const stopped=$derived(!partial && ["cancelled","interrupted","aborted"].includes(turn.status));
  const canOpen=$derived(!!(a.rows.length||a.hiddenCount||plan?.plan.length||loading||expanded));
  const currentStep=$derived(plan?.plan.find(s=>["inProgress","in_progress","running"].includes(s.status))?.step);
  const summary=$derived(a.latestNote?.text ?? "");
  const title=$derived.by(()=>{
    if (!live) return issue ? "本轮遇到问题" : stopped ? "已停止" : "处理过程";
    if (pending) return "等待你的确认";
    if (a.finalAgentItem) return "正在回复";
    if (a.lastTool?.active) return a.lastTool.label;
    if (a.lastTool?.failed) return "操作有异常";
    if (a.lastTool?.kind==="tool") return "正在处理";
    if (a.lastTool) return a.lastTool.label;
    return a.latestNote?.kind==="summary" ? "正在思考" : "正在处理";
  });
  $effect(()=>{if (!expanded) {recordsOpen=false;more=false;}});
  const visibleRows=$derived(more ? a.rows : a.rows.slice(-14));
  const detailId=$props.id();
  $effect(()=>{
    if(!live || !began) return;
    now=Date.now();
    const handle=window.setInterval(()=>{ if(!document.hidden) now=Date.now(); },1000);
    return ()=>window.clearInterval(handle);
  });
</script>
<section class="pulse" class:live class:issue class:expanded data-testid="turn-activity">
  <button class="bar" type="button" disabled={!canOpen} aria-expanded={canOpen ? expanded : undefined}
    aria-controls={expanded ? detailId : undefined} onclick={onToggle}>
    {#if live}
      <span class="waves" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    {:else if issue || stopped}<AlertCircle size={15}/>{:else}<History size={15}/>{/if}
    <span class="headline" aria-live={live ? "polite":"off"}>{title}</span>
    {#if live && !pending && a.total>0 && !a.finalAgentItem}<span class="live-count">{a.total} 项</span>{/if}
    {#if !live && (a.total || a.hiddenCount)}<span class="count">{a.total || a.hiddenCount} 项</span>{/if}
    {#if duration>0}<span class="elapsed">{elapsedLabel(duration)}</span>{/if}
    {#if canOpen}<ChevronDown size={15} class="disclosure"/>{/if}
  </button>
  {#if live && !expanded && !a.finalAgentItem}
    {#if currentStep}
      <p class="plan"><span class="bead"></span>{currentStep}</p>
    {/if}
    {#if summary}
      <div class="excerpt">
        {#if a.latestNote?.kind==="summary"}<span>思考摘要</span>{/if}
        <span class="brief">{summary.replace(/[*_`#]+/gu,"").trim()}</span>
      </div>
    {/if}
    {#if a.stats.length && (a.stats.length>1 || a.failedCount>0)}
      <div class="stats">
        {#each a.stats as stat (stat.kind)}
          <span class="tag">{stat.name} <b>{#key stat.count}<span>{stat.count}</span>{/key}</b></span>
        {/each}
        {#if a.failedCount}<span class="warn">{a.failedCount} 次异常</span>{/if}
      </div>
    {/if}
  {/if}
  {#if !live && !expanded && !a.finalAgentItem && summary}
    <div class="note"><MarkdownMessage text={summary} compact maxInitialChars={900} expandLabel="展开待阅内容"/></div>
  {/if}
  {#if expanded}
    <div class="story" id={detailId}>
      {#if a.rows.length>visibleRows.length}
        <button class="older" type="button" onclick={()=>more=true}>查看更早的 {a.rows.length-visibleRows.length} 条进展</button>
      {/if}
      {#each visibleRows as row (row.id)}
        <div class="event" class:problem={row.failed} class:active={live && row.active} class:words={!!row.text}>
          <span class="pin">{#if row.failed}<AlertCircle size={13}/>{:else if !row.text && !row.active}<Check size={11}/>{:else}<i></i>{/if}</span>
          <span>{row.label}{#if row.count>1} · {row.count} 次{/if}</span>
          {#if row.text}
            <div class="note"><MarkdownMessage text={row.text} compact maxInitialChars={1000} expandLabel="展开全文"/></div>
          {/if}
        </div>
      {/each}
      {#if loading}<p class="loading">正在读取过程…</p>{/if}
      {#if a.records.length}
        <button type="button" class="inspect" aria-expanded={recordsOpen} onclick={()=>recordsOpen=!recordsOpen}>
          工具详情 · {a.records.length}<ChevronDown size={14} class={recordsOpen?"rotate-180":""}/>
        </button>
      {/if}
      {#if recordsOpen || !a.records.length}
        <div class="details">{@render children()}</div>
      {/if}
    </div>
  {/if}
</section>
<style>
  .pulse {color:var(--focus-muted);font-size:13px;line-height:1.6;min-width:0;--tint:var(--focus-blue);}
  .pulse.live,.pulse.expanded {padding-block:3px;}
  .bar,.stats,.inspect,.waves,.plan,.excerpt {display:flex;align-items:center;}
  .pulse .bar {text-align:left;flex-wrap:wrap;gap:9px;min-height:38px;font-size:13px;max-width:100%;color:inherit;border-radius:12px;}
  .pulse .bar:disabled {opacity:1;}
  .bar:hover:enabled,.inspect:hover,.older:hover {color:var(--focus-blue);}
  .headline {font-weight:550;flex:none;}
  .live .bar {color:var(--focus-text);font-size:14px;}
  .count,.elapsed {font-size:12px;font-weight:400;font-variant-numeric:tabular-nums;color:var(--focus-muted);}
  .count::before,.elapsed::before {content:"·";margin-right:8px;}
  .pulse :global(.disclosure) {flex:none; transition:transform .32s cubic-bezier(.2,.9,.2,1);}
  .expanded :global(.disclosure) {transform:rotate(180deg);}
  .waves {width:24px;height:26px;gap:2px;justify-content:center;flex:none;}
  .waves i {height:17px;width:3px;display:block;border-radius:5px;background:#636bfc;transform:scaleY(.5);}
  .waves i:nth-child(2) {background:#476afa;animation-delay:-.95s;transform:scaleY(.85);}
  .waves i:nth-child(3) {background:#248df5;animation-delay:-.79s;transform:scaleY(1);}
  .waves i:nth-child(4) {background:#0cb9ce;animation-delay:-.63s;transform:scaleY(.66);}
  .waves i:nth-child(5) {background:#13bdaa;animation-delay:-.47s;transform:scaleY(.32);}
  .plan,.excerpt {margin:3px 0 10px 33px;color:var(--focus-text);overflow-wrap:anywhere;}
  .plan {font-size:14px;gap:8px;}
  .bead {width:6px;height:6px;border-radius:50%;background:var(--focus-sea);flex:none;}
  .excerpt {display:block;font-size:14px;line-height:1.8;}
  .excerpt span:first-child:not(:last-child) {color:var(--tint);display:block;font-size:12px;}
  .brief {display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line;}
  .stats {margin:3px 0 1px 33px;gap:5px 16px;flex-wrap:wrap;font-size:12px;font-variant-numeric:tabular-nums;}
  .live-count {font-size:12px;white-space:nowrap;color:var(--focus-muted);}
  .live .bar {gap:8px;}
  .live .elapsed {white-space:nowrap;}
  .live .stats {gap:6px 8px;}
  .tag {display:inline-flex;align-items:center;gap:4px;padding:3px 9px;background:color-mix(in srgb,var(--focus-soft) 85%,transparent);border-radius:8px;}
  .tag:last-of-type {color:var(--focus-blue);background:var(--focus-selected);}
  .stats b {font-weight:550;color:var(--focus-text);}
  .stats b span {display:inline-block;}
  .story {margin:5px 0 8px 3px;}
  .event {position:relative;padding:3px 0 11px 24px;font-size:13px;line-height:20px;overflow-wrap:anywhere;}
  .event:not(:last-of-type)::before {content:"";position:absolute;width:1px;left:7px;background:var(--focus-line);top:21px;bottom:-5px;}
  .pin {position:absolute;left:0;top:6px;width:15px;height:15px;border-radius:50%;display:grid;place-items:center;color:var(--focus-sea);background:color-mix(in srgb,var(--focus-sea) 11%,transparent);}
  .pin i {width:6px;height:6px;border-radius:50%;background:currentColor;}
  .event.words .pin,.event.active .pin {background:var(--focus-selected);color:var(--tint);}
  .event.problem,.event.problem .pin,.warn,.issue .headline {color:var(--danger);}
  .event.words>span:not(.pin) {font-size:12px;color:var(--tint);}
  .note {margin:5px 0 0;min-width:0;--markdown-body-fg:var(--focus-text);}
  .pulse .note :global(.markdown-body) {font-size:14px;line-height:1.8;color:var(--focus-text);}
  .pulse .details {max-height:min(54dvh,550px);overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;}
  .pulse .details :global(.turn-card-header) {padding:8px 10px;}
  .pulse .details :global(.turn-card-shell) {background:var(--focus-panel) !important;border:1px solid var(--focus-line);}
  .details {display:grid;grid-template-columns:minmax(0,1fr);gap:8px;}
  .inspect,.older,.loading {font-size:13px;gap:5px;margin-left:21px;min-height:36px;}
  @media(max-width:345px) {.live-count{display:none;}}
  @media(max-width:900px) { .pulse .bar,.inspect,.older {min-height:44px;} .brief {font-size:15px;} }
  @media(prefers-reduced-motion:no-preference) {
    .waves i {animation:signal 1.16s cubic-bezier(.38,.01,.38,1) infinite;}
    .story,.stats b span {animation:pop .26s ease-out;}
    .live .headline {background:linear-gradient(105deg,var(--focus-text) 31%,var(--focus-blue) 44%,var(--focus-sea) 50%,var(--focus-text) 63%) 100% / 285% 100%;background-clip:text;color:transparent;animation:current 3.4s linear infinite;}
  }
  @media(forced-colors:active){.live .headline{color:CanvasText;}}
  @keyframes signal {0%,100%{transform:scaleY(.28)}38%{transform:scaleY(1.06)}60%{transform:scaleY(.42)}77%{transform:scaleY(.67)}}
  @keyframes current {to{background-position:0;}}
  @keyframes pop {from{opacity:0;transform:translateY(4px)}}
</style>
