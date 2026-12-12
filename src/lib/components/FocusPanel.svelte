<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { X } from "$lib/ui-icons";
  let { title, anchor, above = false, end = false, children, dismiss }: {
    title: string; anchor?: HTMLElement; above?: boolean; end?: boolean;
    children: Snippet; dismiss: () => void;
  } = $props();
  let sheet: HTMLDialogElement;
  let id = $props.id();
  function place() {
    const rect = anchor?.getBoundingClientRect();
    const viewport = window.visualViewport;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    const mobile = width <= 900;
    const x = !rect ? (width - 360)/2 : end ? rect.right - 360 : rect.left;
    const space = !rect ? 12 : above ? height - rect.top + 9 : rect.bottom + 9;
    const gap = Math.max(10, Math.min(space, height - 410));
    sheet.style.setProperty("--seam",mobile ? "50% 100%" : (end ? "96%" : "12%") + (above ? " 100%" : " 0%"));
    sheet.style.left = mobile ? "0" : Math.max(12, Math.min(width - 372, x)) + "px";
    sheet.style.top = mobile || above ? "auto" : gap + "px";
    sheet.style.bottom = mobile ? "0" : above ? gap + "px" : "auto";
    sheet.style.maxHeight = Math.max(110, height - (mobile ? 20 : gap + 16)) + "px";
  }
  onMount(() => {
    sheet.showModal();
    place();
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      sheet.close();
    };
  });
</script>
<dialog bind:this={sheet} class="focus-sheet" aria-labelledby={id}
  oncancel={(e) => {e.preventDefault(); dismiss();}}
  onpointerdown={(e) => { if (e.target === sheet) dismiss(); }}
  onkeydown={(e) => e.stopPropagation()}>
  <div class="sheet-inner">
    <div class="sheet-top"><h2 id={id}>{title}</h2>
      <button type="button" aria-label="关闭面板" class="quiet-icon" onclick={dismiss}><X size={19}/></button>
    </div>
    {@render children()}
  </div>
</dialog>
<style>
  .focus-sheet { position:fixed; margin:0; width:360px; max-width:100%; padding:0; border:0; color:var(--focus-ink); background:var(--focus-panel); border-radius:21px; box-shadow:0 18px 68px -18px #172e5c44,0 0 0 1px var(--focus-line); overflow:auto; overscroll-behavior:contain; }
  .focus-sheet::backdrop { background:#17275015; }
  .sheet-inner { padding:12px 20px 18px; }
  .sheet-top { position:sticky; top:-1px; z-index:1; background:var(--focus-panel); display:flex; align-items:center; justify-content:space-between; margin:0 -9px 7px 0; }
  h2 { font-size:16px; font-weight:650; }
  @media (max-width:900px) {
    .focus-sheet { width:100%; max-width:none; border-radius:24px 24px 0 0; }
    .focus-sheet::backdrop { background:#101c364a; }
    .sheet-inner { width:min(100%,510px); margin:auto; padding:8px max(20px,env(safe-area-inset-left)) max(20px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-right)); }
    .sheet-inner::before { content:""; display:block; margin:0 auto 1px; width:36px; height:4px; border-radius:5px; background:var(--focus-line); }
    h2 { font-size:17px; }
  }
  @media (prefers-reduced-motion:no-preference) {
    .focus-sheet[open] {transform-origin:var(--seam); animation:soft-in .36s cubic-bezier(.18,1.18,.28,1); }
    .focus-sheet[open]::backdrop {animation:fade .18s ease-out;}
    @media (max-width:900px) { .focus-sheet[open] {animation:lift .4s cubic-bezier(.16,1.08,.25,1);} }
  }
  @keyframes soft-in {from {opacity:0; transform:translateY(4px) scale(.87)}}
  @keyframes lift {from {transform:translateY(64%) scale(.975); opacity:.15}}
  @keyframes fade {from {opacity:0}}
</style>
