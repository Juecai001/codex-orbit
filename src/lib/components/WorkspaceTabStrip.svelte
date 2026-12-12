<script lang="ts">
  import { tick } from "svelte";
  import { FileDiff, FileText, MessageSquare, X } from "$lib/ui-icons";

  type WorkspaceTab = {
    id: string;
    label: string;
    kind: "chat" | "file" | "code-diff";
  };

  let {
    tabs,
    activeTabId,
    onActivate,
    onClose
  }: {
    tabs: WorkspaceTab[];
    activeTabId: string;
    onActivate: (tabId: string) => void;
    onClose: (tabId: string, kind: WorkspaceTab["kind"]) => void | Promise<void>;
  } = $props();

  let strip = $state<HTMLDivElement>();

  $effect(() => {
    activeTabId;
    tabs.length;
    void tick().then(() => {
      strip?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  });

  function activateWithKeyboard(event: KeyboardEvent, tab: WorkspaceTab) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = tabs.findIndex((item) => item.id === tab.id);
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const next = tabs[nextIndex];
    if (!next) return;
    strip?.querySelectorAll<HTMLButtonElement>("[data-tab-activate]")[nextIndex]?.focus();
    onActivate(next.id);
  }

  function closeTab(event: MouseEvent, tab: WorkspaceTab) {
    event.preventDefault();
    const index = tabs.findIndex((item) => item.id === tab.id);
    strip?.querySelectorAll<HTMLButtonElement>("[data-tab-activate]")[Math.max(0, index - 1)]?.focus();
    void onClose(tab.id, tab.kind);
  }
</script>

<div bind:this={strip} class="workspace-tab-strip" role="group" aria-label="工作区标签页">
  {#each tabs as tab (tab.id)}
    <div class="workspace-tab" data-active={activeTabId === tab.id}>
    <button
      class="workspace-tab-activate"
      data-tab-activate
      aria-label={`切换到 ${tab.label}`}
      aria-pressed={activeTabId === tab.id}
      onclick={() => onActivate(tab.id)}
      onkeydown={(event) => activateWithKeyboard(event, tab)}
      type="button"
    >
      {#if tab.kind === "chat"}
        <MessageSquare size={14} />
      {:else if tab.kind === "code-diff"}
        <FileDiff size={14} />
      {:else}
        <FileText size={14} />
      {/if}
      <span>{tab.label}</span>
    </button>
      {#if tab.id !== "chat"}
        <button
          aria-label={`关闭 ${tab.label}`}
          title={`关闭 ${tab.label}`}
          class="workspace-tab-close"
          onclick={(event) => closeTab(event, tab)}
          type="button"
        >
          <X size={14} />
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .workspace-tab-strip { display: flex; flex-shrink: 0; min-width: 0; align-items: center; gap: 6px; overflow-x: auto; border-bottom: 1px solid var(--line); background: var(--panel-soft); padding: 6px 16px; overscroll-behavior-x: contain; scrollbar-width: thin; scroll-padding-inline: 16px; }
  .workspace-tab { display: flex; flex-shrink: 0; align-items: center; border: 1px solid transparent; border-radius: 10px; color: var(--muted); }
  .workspace-tab[data-active="true"] { border-color: var(--line); background: var(--panel-strong); color: var(--ink-strong); box-shadow: 0 1px 3px #0f172a08; }
  button { display: inline-flex; align-items: center; justify-content: center; min-height: 34px; border-radius: 8px; transition: background-color 150ms ease, color 150ms ease; }
  button:hover { background: color-mix(in srgb, var(--line) 50%, transparent); color: var(--ink-strong); }
  .workspace-tab-activate { gap: 8px; min-width: 0; padding: 6px 10px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .workspace-tab-activate span { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  .workspace-tab-close { width: 34px; flex-shrink: 0; }
  .workspace-tab-close:hover { color: var(--danger); background: color-mix(in srgb, var(--danger) 8%, transparent); }
  @media (max-width: 900px) { .workspace-tab-strip { padding-inline: max(10px, env(safe-area-inset-left)); scroll-padding-inline: 10px; } button { min-height: 44px; } .workspace-tab-close { width: 44px; } .workspace-tab-activate span { max-width: 160px; } }
  @media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
