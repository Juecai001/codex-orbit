<script lang="ts">
  import type { PendingServerRequest } from "$lib/types";
  import { elicitationFields, elicitationContent, elicitationResult, elicitationUrl,
    initialElicitationValues, parseRawRequestResponse, requestDescription } from "$lib/pending-request";

  let {request, disabled = false, onresolve}: {
    request: PendingServerRequest;
    disabled?: boolean;
    onresolve: (result: unknown) => Promise<void>;
  } = $props();
  const fields = $derived(elicitationFields(request.params));
  const url = $derived(elicitationUrl(request.params));
  const isForm = $derived(["form", "openai/form", "openaiForm"].includes(String(request.params.mode ?? "form")));
  let values = $state<Record<string, unknown>>({});
  let raw = $state("");
  let error = $state("");
  let busy = $state(false);
  $effect(() => { values = initialElicitationValues(elicitationFields(request.params) ?? []); raw = ""; error = ""; });

  function update(key: string, value: unknown) { values = {...values, [key]: value}; error = ""; }
  function toggle(key: string, value: string, selected: boolean) {
    const current = Array.isArray(values[key]) ? values[key] as string[] : [];
    update(key, selected ? [...current, value] : current.filter(entry => entry !== value));
  }
  async function submit(action: "accept" | "decline" | "cancel") {
    if (busy || disabled) return;
    error = "";
    try {
      let content: Record<string, unknown> | null = null;
      if (action === "accept" && isForm) content = fields ? elicitationContent(fields, values) : parseRawRequestResponse(raw);
      busy = true;
      await onresolve(elicitationResult(action, content));
    } catch (cause) { error = cause instanceof Error ? cause.message : String(cause); }
    finally { busy = false; }
  }
</script>

<div class="mcp-elicitation space-y-4 min-w-0" aria-busy={busy}>
  <p class="text-sm font-medium text-gray-800 whitespace-pre-wrap break-words">{requestDescription(request)}</p>
  <p class="text-xs text-gray-500 break-all">请求来源：{String(request.params.serverName ?? "MCP")}</p>
  {#if isForm && fields}
    {#each fields as field (field.key)}
      <div class="space-y-2 min-w-0">
        <label for={`elicitation-${request.id}-${field.key}`} class="block text-sm font-bold text-gray-800 break-words">{field.label}{field.required ? " *" : ""}</label>
        {#if field.description}<p class="text-xs text-gray-600 whitespace-pre-wrap break-words">{field.description}</p>{/if}
        {#if field.type === "array"}
          <fieldset id={`elicitation-${request.id}-${field.key}`} disabled={disabled || busy} class="space-y-1">
            <legend class="sr-only">{field.label}</legend>
            {#each field.options as option (option.value)}
              <label class="flex min-h-11 items-center gap-3 rounded-lg border border-gray-200 px-3 py-2 text-sm">
                <input type="checkbox" checked={Array.isArray(values[field.key]) && (values[field.key] as string[]).includes(option.value)} onchange={(event) => toggle(field.key, option.value, event.currentTarget.checked)} />
                <span class="break-words">{option.label}</span>
              </label>
            {/each}
          </fieldset>
        {:else if field.type === "boolean" || field.options.length}
          <select id={`elicitation-${request.id}-${field.key}`} disabled={disabled || busy} required={field.required}
            class="min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
            value={values[field.key] === undefined ? "" : String(values[field.key])} onchange={(event) => update(field.key, event.currentTarget.value)}>
            <option value="">请选择</option>
            {#if field.type === "boolean"}<option value="true">是</option><option value="false">否</option>
            {:else}{#each field.options as option (option.value)}<option value={option.value}>{option.label}</option>{/each}{/if}
          </select>
        {:else}
          <input id={`elicitation-${request.id}-${field.key}`} disabled={disabled || busy} required={field.required}
            type={field.type === "number" || field.type === "integer" ? "number" : "text"}
            step={field.type === "integer" ? "1" : "any"}
            class="min-h-11 w-full min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
            value={String(values[field.key] ?? "")} oninput={(event) => update(field.key, event.currentTarget.value)} />
        {/if}
      </div>
    {/each}
  {:else if request.params.mode === "url"}
    {#if url}<a class="flex min-h-11 items-center justify-center rounded-xl border border-amber-300 px-3 py-2 text-sm font-bold text-amber-800 break-all" href={url} target="_blank" rel="noopener noreferrer">打开确认页面</a>
    {:else}<p class="text-sm text-red-700">请求中的确认链接格式有误。</p>{/if}
  {:else}
    <details class="min-w-0 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <summary class="min-h-11 cursor-pointer text-sm">查看请求详情</summary>
      <pre class="max-h-48 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(request.params, null, 2)}</pre>
    </details>
    <label class="block text-sm text-gray-700" for={`elicitation-json-${request.id}`}>填写响应 JSON{isForm ? "（表单内容）" : "（完整响应）"}</label>
    <textarea id={`elicitation-json-${request.id}`} class="min-h-24 w-full min-w-0 rounded-xl border border-gray-200 px-3 py-2 text-sm font-mono" disabled={disabled || busy} bind:value={raw} placeholder={isForm ? "{}" : '{"action":"decline","content":null,"_meta":null}'}></textarea>
  {/if}
  {#if error}<p role="alert" class="text-sm text-red-700 break-words">{error}</p>{/if}
  <div class="grid gap-2 sm:grid-cols-3">
    {#if isForm || request.params.mode === "url"}
      <button type="button" class="min-h-11 rounded-xl bg-amber-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={disabled || busy || (request.params.mode === "url" && !url)} onclick={() => void submit("accept")}>{busy ? "提交中…" : request.params.mode === "url" ? "已完成确认" : "确认并提交"}</button>
    {:else}
      <button type="button" class="min-h-11 rounded-xl bg-amber-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50" disabled={disabled || busy || !raw.trim()} onclick={async () => { if (busy || disabled) return; try {const result = parseRawRequestResponse(raw); busy = true; error = ""; await onresolve(result);} catch(cause) {error = cause instanceof Error ? cause.message : String(cause);} finally {busy = false;} }}>提交响应</button>
    {/if}
    <button type="button" class="min-h-11 rounded-xl bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700 disabled:opacity-50" disabled={disabled || busy} onclick={() => void submit("decline")}>拒绝</button>
    <button type="button" class="min-h-11 rounded-xl border border-gray-200 px-3 py-2 text-sm font-bold text-gray-600 disabled:opacity-50" disabled={disabled || busy} onclick={() => void submit("cancel")}>取消</button>
  </div>
</div>
