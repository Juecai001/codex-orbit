<script lang="ts">
  import { ChevronDown, SlidersHorizontal, Zap, Infinity as Loop, ListChecks, Keyboard } from "$lib/ui-icons";
  import type { SessionPreferences, ModelOption } from "$lib/types";
  import FocusPanel from "./FocusPanel.svelte";
  let { preferences: prefs, models, selected, readOnly, mobile, context, tokens, refreshingModels, onRetry, open = $bindable(false), patch }:{
    preferences:SessionPreferences; models:ModelOption[]; selected:ModelOption|null; readOnly:boolean; mobile:boolean;
    context:string|null; tokens:string|null; refreshingModels:boolean; onRetry:()=>void; open:boolean; patch:(pref:Partial<SessionPreferences>)=>void;
  }=$props();
  let trigger = $state<HTMLButtonElement>();
  let prior = $state<string | null>(null);
  const effortNames:Record<string,string> = { none:"关闭", minimal:"最低", low:"低", medium:"中", high:"高", xhigh:"很高", max:"最大", ultra:"极致", persistent:"持续" };
  const contexts = [128000,256000,512000,1000000];
  const name = $derived(selected?.displayName ?? prefs.model ?? "自动选择");
  const efforts = $derived(selected?.supportedReasoningEfforts?.length ? selected.supportedReasoningEfforts : [selected?.defaultReasoningEffort ?? "medium"]);
  const regular = $derived(efforts.filter(x=>x!=="persistent"));
  const current = $derived(prefs.effort ?? selected?.defaultReasoningEffort ?? efforts[0]);
  const persistent = $derived(current==="persistent");
  const hasPersistent = $derived(efforts.includes("persistent"));
  const speed = $derived(selected?.additionalSpeedTiers ?? []);
  const fast = $derived(prefs.speed==="fast");
  const windowSize = $derived(prefs.modelContextWindow ?? 0);
  function chooseModel(model:string) {
    const next = model ? models.find(m=>m.id===model) : models.find(m=>m.isDefault);
    const opts = next?.supportedReasoningEfforts ?? [];
    const valid = !opts.length || opts.includes(current);
    const fallback = opts.includes(next?.defaultReasoningEffort ?? "") ? next?.defaultReasoningEffort : opts[0];
    prior = null;
    patch({model:model || null, effort:valid ? prefs.effort : (fallback as SessionPreferences["effort"] ?? null),
      speed:next?.additionalSpeedTiers.includes(prefs.speed) ? prefs.speed : "auto"});
  }
  function togglePersistent() {
    if (!persistent) prior = current;
    const fallback = [prior,selected?.defaultReasoningEffort,regular[0]].find(v=>v && regular.includes(v));
    patch({effort:(persistent ? fallback : "persistent") as SessionPreferences["effort"]});
  }
</script>
<button type="button" class="model-trigger" aria-haspopup="dialog" aria-expanded={open} bind:this={trigger}
  onclick={()=>open=true} aria-label={"模型与会话设置：" + name} title="模型与会话设置">
  <SlidersHorizontal size={16}/>
  <span class="model-name">{name}</span>
  <span class="effort">{effortNames[current] ?? current}</span>
  {#if fast}<Zap size={14} class="fast-icon" fill="currentColor"/>{/if}
  {#if prefs.mode==="plan"}<ListChecks size={14}/>{/if}
  <ChevronDown size={14}/>
</button>
{#if open}
  <FocusPanel title="模型设置" anchor={trigger} above dismiss={()=>open=false}>
    <div class="fields">
      <label for="composer-model-select">模型</label>
      <select id="composer-model-select" disabled={readOnly} value={prefs.model ?? ""} onchange={e=>chooseModel(e.currentTarget.value)}>
        <option value="">自动选择</option>
        {#if prefs.model && !models.some(m=>m.id===prefs.model)}<option value={prefs.model}>{prefs.model}</option>{/if}
        {#each models as model (model.id)}<option value={model.id}>{model.displayName}</option>{/each}
      </select>
      {#if !selected}
        <button type="button" class="retry" disabled={refreshingModels} onclick={onRetry}>
          {refreshingModels ? "正在读取模型能力…" : "当前模型不在列表中 · 重新读取"}
        </button>
      {/if}
      <label for="composer-effort-select">思考程度</label>
      <select id="composer-effort-select" value={current} disabled={readOnly || !selected}
        onchange={e=>{if(e.currentTarget.value==="persistent") prior=current;patch({effort:e.currentTarget.value as SessionPreferences["effort"]})}}>
        {#if !efforts.includes(current)}<option value={current} disabled>{effortNames[current] ?? current}</option>{/if}
        {#each efforts as e}<option value={e}>{effortNames[e] ?? e} · {e}</option>{/each}
      </select>
      <label for="composer-context-select">上下文长度</label>
      <select id="composer-context-select" disabled={readOnly} value={String(windowSize)}
        onchange={e=>patch({modelContextWindow:Number(e.currentTarget.value)||null})}>
        <option value="0">自动</option>
        {#if windowSize && !contexts.includes(windowSize)}<option value={String(windowSize)}>{windowSize} Token</option>{/if}
        {#each contexts as n}<option value={String(n)}>{n===1000000 ? "1M" : n/1000 + "K"} Token</option>{/each}
      </select>
    </div>
    <p class="hint">实际长度以模型支持的上限为准。</p>
    <div class="toggles">
      <button type="button" role="switch" aria-checked={persistent} disabled={readOnly || !hasPersistent || !regular.length} onclick={togglePersistent}>
        <Loop size={17}/>持续模式
        {#if !hasPersistent}<small>{selected ? "此模型不支持" : "待确认"}</small>{/if}<i></i>
      </button>
      <button type="button" role="switch" aria-checked={fast} disabled={readOnly || !speed.includes("fast")}
        onclick={()=>patch({speed:fast ? "auto" : "fast"})}>
        <Zap size={17}/>快速模式
        {#if !speed.includes("fast")}<small>{selected ? "此模型不支持" : "待确认"}</small>{/if}<i></i>
      </button>
      {#if speed.includes("flex") || prefs.speed==="flex"}
        <button type="button" role="switch" aria-checked={prefs.speed==="flex"} disabled={readOnly} onclick={()=>patch({speed:prefs.speed==="flex"?"auto":"flex"})}>弹性速度<i></i></button>
      {/if}
      <button type="button" role="switch" aria-checked={prefs.mode==="plan"} disabled={readOnly} onclick={()=>patch({mode:prefs.mode==="plan"?"default":"plan"})}>
        <ListChecks size={17}/>计划模式<i></i>
      </button>
      {#if !mobile}
        <button type="button" role="switch" aria-checked={!!prefs.sendOnEnter} disabled={readOnly} onclick={()=>patch({sendOnEnter:!prefs.sendOnEnter})}>
          <Keyboard size={17}/>回车发送<small>{prefs.sendOnEnter?"Shift + Enter 换行":"Ctrl / ⌘ + Enter 发送"}</small><i></i>
        </button>
      {/if}
    </div>
    {#if context || tokens}
      <div class="usage">{#if context}<p>{context}</p>{/if}{#if tokens}<p>{tokens}</p>{/if}</div>
    {/if}
  </FocusPanel>
{/if}
<style>
  .model-trigger {display:flex; align-items:center; min-width:0; gap:8px; font-size:13px; font-weight:540; color:var(--focus-text); border-radius:12px; min-height:38px; padding:0 10px;}
  .model-trigger:hover,.model-trigger[aria-expanded=true] {background:var(--focus-soft)}
  .model-trigger :global(svg) {flex:none;}
  .model-trigger :global(.fast-icon) {color:#e39a18;}
  .model-name {overflow:hidden; text-overflow:ellipsis; white-space:nowrap;}
  .effort {color:var(--focus-blue);font-size:12px;white-space:nowrap;}
  .fields {display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:10px 15px; font-size:14px;}
  select {width:100%;height:40px; padding:0 9px;background:var(--focus-soft); color:var(--focus-ink); border-radius:10px; font-size:14px;}
  .retry {grid-column:1/-1;text-align:right;color:var(--focus-blue);min-height:35px;font-size:13px;}
  .hint,small,.usage {color:var(--focus-muted); font-size:12px;}
  .hint {text-align:right;margin:7px 0 13px;}
  .toggles,.usage {border-top:1px solid var(--focus-line);padding-top:6px;}
  .usage {padding-top:10px;margin-top:7px;line-height:1.8}
  .toggles button {width:100%;display:flex; align-items:center; gap:8px; min-height:43px; font-size:14px;}
  .toggles button :global(svg){color:var(--focus-muted)}
  .toggles button[aria-checked=true] :global(svg) {color:var(--focus-blue)}
  i {margin-left:auto;flex:none;width:36px;height:22px; border-radius:20px;background:color-mix(in srgb,var(--focus-muted) 38%,var(--focus-panel));transition:background .2s;}
  i::before {content:"";display:block;background:#fff; width:16px;height:16px;border-radius:50%;margin:3px;box-shadow:0 1px 3px #0002; transition:transform .22s cubic-bezier(.2,.95,.3,1.2);}
  [aria-checked=true] i {background:var(--focus-blue)}
  [aria-checked=true] i::before {transform:translateX(14px);}
  @media(max-width:900px){
    .model-trigger {min-height:44px;gap:5px; padding:0 5px;}
    .fields,.toggles button {font-size:15px;}
    select {font-size:16px;height:44px;}
    .toggles button {min-height:48px;}
    i {transform:scale(1.08);margin-right:2px;}
  }
  @media(max-width:430px){.model-trigger :global(svg:first-child){display:none;}}
  @container (max-width:355px) { .effort {display:none;} }
</style>
