<script lang="ts">
  import { explainUiError } from "$lib/error-explanation";
  let { message, embedded = false }: { message: unknown; embedded?: boolean } = $props();
  const explanation = $derived(explainUiError(message));
</script>

<div class="error-notice" class:embedded data-tone={explanation.tone} role={embedded ? undefined : "alert"} data-testid="error-notice">
  <p class="error-summary">{explanation.summary}</p>
  {#if explanation.action}<p class="error-action">{explanation.action}</p>{/if}
  {#if explanation.details && explanation.details !== explanation.summary}
    <details>
      <summary>查看原始错误（排查用）</summary>
      <pre>{explanation.details}</pre>
    </details>
  {/if}
</div>

<style>
  .error-notice { min-width: 0; max-width: 100%; border: 1px solid var(--line, #fcd34d); border-radius: 12px; padding: 12px 14px; background: var(--panel-soft, #fffbeb); color: var(--ink, #78350f); font-size: 13px; line-height: 1.6; overflow-wrap: anywhere; }
  .error-notice.embedded { flex: 1; border: 0; padding: 0; background: transparent; color: inherit; }
  .error-summary { margin: 0; font-weight: 600; }
  .error-action { margin: 4px 0 0; font-weight: 400; }
  details { margin-top: 8px; font-weight: 400; }
  summary { cursor: pointer; font-size: 12px; opacity: .85; }
  pre { max-height: 30dvh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; margin: 8px 0 0; padding: 8px; border-radius: 8px; background: var(--panel, #ffffff80); font-size: 11px; user-select: text; }
</style>
