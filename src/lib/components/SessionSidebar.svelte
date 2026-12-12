<script lang="ts">
  import { SquarePen, Pin, Search, X, Archive, ChevronUp, RefreshCw, LogOut, CircleUserRound, MessagesSquare, Mail, Ellipsis, Sun, Moon, Monitor } from "$lib/ui-icons";
  import type { AppConfigPayload, CodexQuotaStatus, SessionSummary, SessionSummaryHighlight, SessionSearchScope } from "$lib/types";
  import type { ThemeMode } from "$lib/theme";
  import {clockText,epoch} from "$lib/message-time";
  import { changePalette } from "$lib/chat-motion";
  import OrbitMark from "./OrbitMark.svelte";
  import FocusPanel from "./FocusPanel.svelte";
  let { now, mobile, account, quota, quotaBusy, profiles, themeMode, readOnly, sessions, selectedId, selectedProfile, highlights, busy, hasMore, loadingMore,
    query, scope, archived, filtered, onReset, onCreate, onSelect, onMore, onQuery, onScope, onArchive, onClose, onTheme, onRefresh,
    onLogout, onProfile, onLogin, accountLoginStarting }: {
    now:number; mobile:boolean; account:AppConfigPayload["account"]|null; quota:CodexQuotaStatus|null; quotaBusy:boolean; profiles:AppConfigPayload["profiles"];
    themeMode:ThemeMode; readOnly:boolean; sessions:SessionSummary[]; selectedId:string|null; selectedProfile:string|null;
    highlights:Record<string,SessionSummaryHighlight>; busy:boolean; hasMore:boolean; loadingMore:boolean; query:string;
    scope:SessionSearchScope; archived:boolean; filtered:boolean; onReset:()=>void; onCreate:()=>void; onSelect:(s:SessionSummary)=>void;
    onMore:()=>void; onQuery:(q:string)=>void; onScope:(s:SessionSearchScope)=>void; onArchive:(b:boolean)=>void; onClose:()=>void;
    onTheme:(t:ThemeMode)=>void; onRefresh:()=>void; onLogout:()=>void; onProfile:(id:string)=>void; onLogin:()=>void; accountLoginStarting:boolean;
  } = $props();
  let showAccount = $state(false);
  let accountButton = $state<HTMLButtonElement>();
  const active = $derived(profiles.find(p=>p.active));
  const email = $derived(account?.email || quota?.account || "");
  const displayName = $derived(email.split('@')[0] || active?.label || (account?.type === "apiKey" ? "API 账户" : "我的账号"));
  const plan = $derived(account?.planType || quota?.plan || (account?.type === "apiKey" ? "API" : "账号信息"));
  const themes = [{key:"system", name:"系统", icon:Monitor}, {key:"light",name:"浅色",icon:Sun}, {key:"dark",name:"深色",icon:Moon}] as const;
  function formatTime(t:number) {return clockText(epoch(t),now,false,true);}
  function sessionTitle(s:SessionSummary) {
    const name = s.name?.trim();
    return name && !/^(new thread|new chat|新建会话|新会话)$/i.test(name) ? name
      : s.preview?.trim().replace(/\s+/gu," ").slice(0,100) || "新会话";
  }
  function closeAccount() { showAccount=false; }
</script>
<nav aria-label="会话列表">
  <div class="brand"><OrbitMark size={34}/>Codex
    {#if mobile}<button aria-label="关闭会话列表" type="button" class="quiet-icon" onclick={onClose}><X size={20}/></button>{/if}
  </div>
  {#if !readOnly}
    <button class="new" type="button" data-testid="new-session" onclick={onCreate}><SquarePen size={17}/>新建会话</button>
  {/if}
  <div class="search"><Search size={16}/>
    <input type="search" placeholder="搜索会话" aria-label="搜索会话" value={query} oninput={(e)=>onQuery(e.currentTarget.value)}/>
    {#if query || scope==="full"}
      <button aria-label="搜索全文" type="button" aria-pressed={scope==="full"} onclick={()=>onScope(scope==="full"?"summary":"full")}>全文</button>
    {/if}
  </div>
  <div class="collection">
    <span>{query ? "搜索结果" : archived ? "已归档" : "最近会话"}</span>
    {#if filtered}<button type="button" onclick={onReset}>清除筛选</button>{/if}
    {#if busy}<RefreshCw size={13} class="animate-spin"/>{/if}
    <button type="button" class="archive" title={archived ? "返回会话" : "查看归档"} aria-label={archived ? "返回会话" : "查看归档"}
      aria-pressed={archived} onclick={()=>onArchive(!archived)}>
      {#if archived}<MessagesSquare size={15}/>返回{:else}<Archive size={15}/>{/if}
    </button>
  </div>
  <div class="sessions">
    {#each sessions as s ((s.profileId ?? "") + ":" + s.id)}
      {@const activeSession = selectedId===s.id && (!s.profileId || !selectedProfile || s.profileId===selectedProfile)}
      {@const running = s.status==="running" || s.status==="active"}
      <button class="thread" type="button" aria-current={activeSession ? "page" : undefined} title={sessionTitle(s)} onclick={()=>onSelect(s)}>
        {#if s.pinned}<Pin size={13} class="shrink-0"/>{/if}
        <span>{sessionTitle(s)}</span>
        {#if running}<span class="live" aria-label="进行中"><Ellipsis size={19}/></span>
        {:else if highlights[s.id]?.kind==="attention"}<i title="需要确认"></i>
        {:else}<time>{formatTime(s.updatedAt)}</time>{/if}
      </button>
    {:else}
      <p class="empty">{busy ? "正在读取会话…" : query ? "没找到相关会话" : archived ? "还没有归档会话" : "新会话会出现在这里"}</p>
    {/each}
    {#if hasMore || loadingMore}
      <button type="button" class="more" disabled={loadingMore || busy} onclick={onMore}>{loadingMore ? "正在加载…" : "加载更多"}</button>
    {/if}
  </div>
  <button type="button" class="identity" aria-label="账号信息" aria-haspopup="dialog" bind:this={accountButton} onclick={()=>showAccount=true}>
    <span class="portrait">{displayName.substring(0,1).toUpperCase()}</span>
    <span class="who"><b>{displayName}</b><small>{plan}</small></span>
    <ChevronUp size={16}/>
  </button>
</nav>
{#if showAccount}
  <FocusPanel title="账号信息" anchor={accountButton} above dismiss={closeAccount}>
    <div class="profile"><CircleUserRound size={19}/><strong>{plan}</strong>
      {#if !readOnly}<button class="quiet-icon" aria-label="刷新额度" title="刷新额度" type="button" disabled={quotaBusy} onclick={onRefresh}><RefreshCw size={16} class={quotaBusy?"animate-spin":""}/></button>{/if}
    </div>
    {#if email}<div class="profile"><Mail size={17}/><span>{email}</span></div>{/if}
    {#if profiles.length>1 && !readOnly}
      <select aria-label="切换账号" value={active?.id} onchange={e=>{closeAccount();onProfile(e.currentTarget.value)}}>
        {#each profiles as p}<option value={p.id}>{p.label}</option>{/each}
      </select>
    {/if}
    {#if !readOnly && account?.requiresOpenaiAuth && !account?.type}
      <button class="menu-line" disabled={accountLoginStarting} type="button" onclick={()=>{closeAccount();onLogin();}}>登录模型账号</button>
    {/if}
    {#each [{name:"5 小时", value:quota?.fiveHour},{name:"本周",value:quota?.weekly}] as entry}
      {#if entry.value}
        <div class="balance">{entry.name}额度 <strong>剩余 {Math.round(entry.value.remainingPercent)}%</strong></div>
      {/if}
    {/each}
    <div class="switch-row" aria-label="外观" role="group">
      {#each themes as theme}
        <button type="button" aria-pressed={themeMode===theme.key} onclick={(event)=>{if(themeMode!==theme.key) changePalette(event,()=>onTheme(theme.key))}}><theme.icon size={15}/>{theme.name}</button>
      {/each}
    </div>
    <button type="button" class="menu-line" onclick={()=>{closeAccount();onLogout();}}><LogOut size={16}/>退出网页登录</button>
  </FocusPanel>
{/if}
<style>
  nav {height:100%; display:flex;flex-direction:column;gap:8px;color:var(--focus-text);padding:0 14px 10px; background:var(--focus-side);}
  .brand,.new,.search,.thread,.collection,.identity,.profile,.balance,.archive {display:flex;align-items:center;gap:10px;flex:none;}
  .brand {min-height:62px; padding:6px 7px 0; font-size:21px; font-weight:680; letter-spacing:-.65px; color:var(--focus-ink);}
  .brand button,.profile button {margin-left:auto;}
  .new,.search {border-radius:12px;padding:0 14px; height:43px; font-size:14px; }
  .new {background:var(--focus-selected);color:var(--focus-blue);font-weight:580;}
  .new:hover {background:color-mix(in srgb,var(--focus-blue) 16%,var(--focus-side));}
  .search {color:var(--focus-muted);height:38px;border:1px solid transparent;padding:0 13px;}
  .search:focus-within {background:var(--focus-panel);border-color:var(--focus-line);}
  .search input {width:0;flex:1;outline:none; color:var(--focus-ink);}
  .search input::placeholder {color:var(--focus-muted);}
  .search button,.collection {font-size:12px; font-weight:520;}
  .collection {padding-left:13px; color:var(--focus-muted);margin:11px 0 -6px; gap:5px;}
  .collection span {margin-right:auto;}
  .archive {min-width:38px; min-height:34px; justify-content:center; padding:0 6px; gap:4px; border-radius:9px;}
  button[aria-pressed=true] {color:var(--focus-blue);}
  .sessions {flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding-bottom:10px; scrollbar-width:thin; scrollbar-color:var(--focus-line) transparent;}
  .thread {width:100%;min-height:41px;border-radius:11px;text-align:left;padding:0 12px; margin-bottom:2px; font-size:14px;gap:7px;}
  .thread span:first-of-type,.who b,.who small {display:block;overflow:hidden; white-space:nowrap; text-overflow:ellipsis;}
  time,.live,.thread i {margin-left:auto; flex:none; color:var(--focus-muted); font-size:11px; font-variant-numeric:tabular-nums;}
  .live,.thread[aria-current] time {color:var(--focus-blue);}
  .thread i {background:#ea9648;border-radius:50%;width:7px;height:7px;}
  .more,.empty {text-align:center; padding:15px 0;width:100%; font-size:13px; color:var(--focus-muted);}
  @media(hover:hover) { .archive:hover,.identity:hover,.thread:hover,.search:hover {background:var(--focus-soft);} }
  @media (prefers-reduced-motion:no-preference) {
    .thread[aria-current] {animation:select-thread .33s cubic-bezier(.21,1,.39,1);}
    .thread .live {animation:uploading 1.4s ease-in-out infinite alternate;}
    .brand:hover :global(svg:first-child) {transform:rotate(120deg);}
    .brand :global(svg:first-child) {transition:transform .85s cubic-bezier(.25,1.26,.36,1);}
    @keyframes select-thread {from {transform:translateX(-4px);background:var(--focus-selected);}}
    @keyframes uploading {from{opacity:.55} to{opacity:1}}
  }
  .thread[aria-current] {background:var(--focus-panel); color:var(--focus-blue); font-weight:560; box-shadow:0 2px 8px #213a5e08;}
  .identity {min-height:68px; border-top:1px solid var(--focus-line); padding:9px 10px 3px;text-align:left; border-radius:3px 3px 12px 12px;}
  .portrait {display:grid;place-items:center;width:36px;height:36px; border-radius:50%; background:linear-gradient(145deg,#d6e1ff,#bdedea); color:#21518d; font-weight:620;}
  .who {min-width:0;flex:1; font-size:14px;}
  .who b {font-weight:560;}
  small {color:var(--focus-muted);font-size:12px; text-transform:capitalize;}
  .profile {min-height:32px; font-size:14px; color:var(--focus-text);}
  .profile span {flex:1;overflow-wrap:anywhere;}
  .profile strong {text-transform:capitalize;}
  select {width:100%;height:42px;margin-top:6px;color:var(--focus-text);background:var(--focus-soft);border-radius:12px;padding-inline:10px;}
  .balance {justify-content:space-between;font-size:13px;color:var(--focus-muted); margin:10px 0;}
  .balance strong {color:var(--focus-text);font-weight:550;}
  .switch-row {margin:16px 0 8px;}
  @media(max-width:900px) {
    nav { padding-top:env(safe-area-inset-top); padding-bottom:max(6px,env(safe-area-inset-bottom)); }
    .brand {padding-right:0; min-height:54px;}
    .new,.search,.archive,.thread,.more {min-height:44px; font-size:15px;}
    .search input,select {font-size:16px;}
    .archive {min-width:44px;font-size:13px;}
    .collection {margin-top:2px;}
    .identity {min-height:59px;}
  }
  @media(max-height:490px) {nav{gap:2px;} .brand,.identity {min-height:43px;padding-block:0;} .collection {margin:0;}}
</style>
