<script lang="ts">
  import { onMount } from "svelte";
  import { portal } from "$lib/actions/portal";
  import type { CodexAccountLoginFlow } from "$lib/types";

  let { flow, onCancel, onRetry }: {
    flow: Extract<CodexAccountLoginFlow, { type: "chatgptDeviceCode" }>;
    onCancel: () => void | Promise<void>;
    onRetry: () => void | Promise<void>;
  } = $props();
  let codeInput: HTMLInputElement;
  let dialog: HTMLDivElement;
  let copied = $state(false);
  let actionBusy = $state(false);
  let copyHint = $state("");
  const verificationUrl = $derived.by(() => {
    try {
      const url = new URL(flow.verificationUrl);
      return url.protocol === "https:" && url.hostname === "auth.openai.com" ? url.href : null;
    } catch { return null; }
  });

  onMount(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog.focus();
    return () => previous?.focus();
  });
  async function copyCode() {
    copied = false;
    codeInput.focus();
    codeInput.select();
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(flow.userCode);
      else if (!document.execCommand("copy")) throw new Error("clipboard unavailable");
      copied = true;
      copyHint = "验证码已复制";
    } catch {
      copyHint = "验证码已选中，请长按或按 Ctrl+C 复制";
    }
  }
  async function action(callback: () => void | Promise<void>) {
    if (actionBusy) return;
    actionBusy = true;
    try { await callback(); } finally { actionBusy = false; }
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") { event.preventDefault(); void action(onCancel); }
    if (event.key === "Tab") {
      const items = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input')];
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
  }
</script>

<div use:portal class="device-login-backdrop">
  <div bind:this={dialog} class="device-login-card" role="dialog" aria-modal="true" aria-labelledby="device-login-title" tabindex="-1" onkeydown={onKeydown} data-testid="device-login-dialog">
    <h2 id="device-login-title">设备码登录</h2>
    <p>在官方页面登录你想切换的账号，并输入下面的验证码。</p>
    <label for="device-login-code">一次性验证码</label>
    <div class="device-login-code-row">
      <input bind:this={codeInput} id="device-login-code" value={flow.userCode} readonly onclick={() => codeInput.select()} autocomplete="off" spellcheck="false" />
      <button type="button" onclick={copyCode}>{copied ? "已复制" : "复制验证码"}</button>
    </div>
    {#if copyHint}<p class="device-login-small" role="status">{copyHint}</p>{/if}
    {#if verificationUrl}
      <a class="device-login-primary" href={verificationUrl} target="_blank" rel="noopener noreferrer">打开 OpenAI 官方授权页面 ↗</a>
    {:else}
      <p role="alert">授权地址异常，请取消后重试。</p>
    {/if}
    <p class="device-login-small">完成授权后回到本页，账号状态会自动更新。授权成功会替换当前账号配置的登录身份。</p>
    <p class="device-login-small">只在你主动发起的登录流程中使用此验证码，不要把它发给他人。</p>
    {#if flow.error}
      <p class="device-login-error" role="alert">{flow.error}</p>
      <p class="device-login-small">若提示设备码登录未启用，请在 ChatGPT 的安全设置中开启；工作区账号可能需要管理员开启。</p>
    {:else}
      <p class="device-login-small" role="status">等待你完成授权… 验证码过期后请取消并重新获取。</p>
    {/if}
    <div class="device-login-actions">
      {#if flow.error}<button disabled={actionBusy} type="button" onclick={() => action(onRetry)}>重新获取验证码</button>{/if}
      <button disabled={actionBusy} type="button" onclick={() => action(onCancel)}>取消登录</button>
    </div>
  </div>
</div>

<style>
  .device-login-backdrop { position: fixed; inset: 0; z-index: 1000; background: rgb(15 23 42 / 45%); display: grid; place-items: center; padding: 16px; }
  .device-login-card { width: min(100%, 440px); max-height: calc(100dvh - 32px); overflow: auto; border-radius: 18px; border: 1px solid var(--line); background: var(--panel-strong, white); color: var(--ink, #1f2937); padding: 22px; box-shadow: 0 18px 65px #0003; outline: none; }
  h2 { font-size: 19px; font-weight: 700; margin: 0 0 12px; }
  p { font-size: 14px; line-height: 1.6; margin: 10px 0; }
  label { display: block; font-size: 12px; margin: 16px 0 6px; }
  .device-login-code-row { display: flex; gap: 8px; }
  input { min-width: 0; width: 100%; font-family: monospace; font-size: 21px; font-weight: 700; letter-spacing: 1px; border: 1px solid var(--line); border-radius: 8px; padding: 9px; color: inherit; background: var(--panel-soft, #f8fafc); }
  button { border: 1px solid var(--line); border-radius: 8px; padding: 9px 12px; min-height: 42px; font-size: 12px; white-space: nowrap; cursor: pointer; }
  button:disabled { opacity: .5; cursor: wait; }
  .device-login-primary { display: block; margin-top: 14px; border-radius: 8px; padding: 12px; text-align: center; background: #172033; color: white; font-size: 14px; font-weight: 600; }
  .device-login-small { font-size: 12px; color: var(--muted, #64748b); }
  .device-login-error { color: #dc2626; overflow-wrap: anywhere; }
  .device-login-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 16px; }
  @media(max-width:380px) { .device-login-card { padding: 16px; } input { font-size: 18px; } button { padding-inline: 9px; } }
</style>
