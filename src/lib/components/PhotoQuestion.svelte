<script lang="ts">
  import { onMount } from "svelte";
  import { Camera, ImageIcon, RotateCw, Maximize, X, ArrowUp, LoaderCircle } from "$lib/ui-icons";
  import {
    adjustCrop, drawPhoto, explanations, exportQuestion, questionPrompt, readPhoto,
    rotateCrop, turnPhoto, wholePicture, type Bounds, type Grip, type Explanation
  } from "$lib/photo-question";

  let { mobile, queued, supported, blocked, solve, dismiss }: {
    mobile: boolean; queued: boolean; supported: boolean; blocked: boolean;
    solve: (file: File, prompt: string) => Promise<void>; dismiss: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let camera: HTMLInputElement;
  let album: HTMLInputElement;
  let preview: HTMLCanvasElement;
  let lens: HTMLCanvasElement;
  let magnify = $state<"left" | "right" | null>(null);
  let video: HTMLVideoElement;
  let stream: MediaStream | null = null;
  let revision = 0;
  let stage = $state<"pick" | "camera" | "crop">("pick");
  let busy = $state<"" | "读取图片…" | "打开相机…" | "正在提交…">("");
  let error = $state("");
  let ratio = $state(1);
  let mode = $state<Explanation>("steps");
  let note = $state("");
  let crop = $state<Bounds>(wholePicture());
  let prepared: File | null = null;
  const titleId = $props.id();
  const corners = [["nw","左上"], ["ne","右上"], ["sw","左下"], ["se","右下"]] as const;
  const modes = Object.keys(explanations) as Explanation[];
  const submitting = $derived(busy === "正在提交…");
  let drag: {id: number; x: number; y: number; grip: Grip; start: Bounds; width: number; height: number} | null = null;

  function stopCamera() {
    stream?.getTracks().forEach(t => t.stop());
    stream = null;
    if (video) video.srcObject = null;
  }
  function reset() {
    revision++;
    stopCamera();
    drag = null;
    magnify = null;
    prepared = null;
    crop = wholePicture();
    preview.width = preview.height = 1;
    stage = "pick";
    busy = error = "";
  }
  function close() {
    if (!submitting) dismiss();
  }
  onMount(() => {
    dialog.showModal();
    function hidden() {
      if (document.hidden && (stage === "camera" || busy === "打开相机…")) reset();
    }
    document.addEventListener("visibilitychange", hidden);
    return () => {
      revision++;
      document.removeEventListener("visibilitychange", hidden);
      stopCamera();
      dialog.close();
    };
  });

  function showPhoto(source: HTMLImageElement | HTMLVideoElement) {
    ratio = drawPhoto(preview, source);
    stopCamera();
    prepared = null;
    crop = wholePicture();
    stage = "crop";
    error = "";
  }
  async function pick(file?: File) {
    if (!file || busy || !supported) return;
    const current = ++revision;
    busy = "读取图片…";
    error = "";
    try {
      const image = await readPhoto(file);
      if (revision === current) showPhoto(image);
    } catch (e) {
      error = e instanceof Error ? e.message : "读取失败，请重新选择。";
    } finally {
      if (revision === current) busy = "";
    }
  }
  function fromInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    void pick(file);
  }
  function paste(event: ClipboardEvent) {
    const file = event.clipboardData?.files[0];
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    void pick(file);
  }
  async function takePhoto() {
    if (busy || !supported) return;
    if (mobile || matchMedia("(pointer: coarse)").matches) {
      camera.click();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      error = "当前网页没有摄像头权限，请选图或粘贴截图。";
      return;
    }
    const current = ++revision;
    busy = "打开相机…";
    error = "";
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: {ideal: "environment"}, width: {ideal: 1920}, height: {ideal: 1440} },
        audio: false
      });
      if (current !== revision) {
        input.getTracks().forEach(t => t.stop());
        return;
      }
      stream = input;
      video.srcObject = input;
      stage = "camera";
      await video.play();
    } catch {
      if (revision !== current) return;
      reset();
      error = "摄像头未开启，请检查权限或直接选图。";
    } finally {
      if (current === revision) busy = "";
    }
  }
  function capture() {
    if (!video.videoWidth || video.readyState < 2) {
      error = "相机正在准备，请稍后再拍。";
      return;
    }
    try { showPhoto(video); }
    catch { reset(); error = "拍摄失败，请重新拍摄或选图。"; }
  }
  function rotate() {
    if (busy) return;
    try {
      ratio = turnPhoto(preview);
      crop = rotateCrop(crop);
      prepared = null;
    } catch { error = "旋转失败，请选用较小的图片。"; }
  }
  function startDrag(e: PointerEvent, grip: Grip) {
    if (drag || busy || e.button !== 0) return;
    const {width, height} = preview.getBoundingClientRect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, grip, start: crop, width, height};
    magnifier(grip, width);
  }
  // Zoom the actual source pixels, not a screenshot of the shaded preview.
  function magnifier(grip: Grip, width: number) {
    if (grip === "move" || width < 1) return;
    const ctx = lens.getContext("2d");
    if (!ctx) return;
    const x = grip.endsWith("w") ? crop.left : crop.right;
    const y = grip.startsWith("n") ? crop.top : crop.bottom;
    if (!magnify || x < 0.38 || x > 0.62) magnify = x < 0.5 ? "right" : "left";
    const sample = 40 * preview.width / width;
    ctx.fillStyle = "#1c2840";
    ctx.fillRect(0, 0, 192, 192);
    ctx.drawImage(preview, x * preview.width - sample/2, y * preview.height - sample/2,
      sample, sample, 0, 0, 192, 192);
  }
  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || busy) return;
    const {grip, start, x, y, width, height} = drag;
    crop = adjustCrop(start, grip, (e.clientX-x)/width, (e.clientY-y)/height, width, height);
    magnifier(grip, width);
    prepared = null;
  }
  function finishDrag(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    drag = null;
    magnify = null;
  }
  function nudge(e: KeyboardEvent, grip: Grip) {
    if (!e.key.startsWith("Arrow") || busy) return;
    e.preventDefault();
    const {width, height} = preview.getBoundingClientRect();
    const delta = e.shiftKey ? 10 : 2;
    const dx = e.key === "ArrowLeft" ? -delta : e.key === "ArrowRight" ? delta : 0;
    const dy = e.key === "ArrowUp" ? -delta : e.key === "ArrowDown" ? delta : 0;
    crop = adjustCrop(crop, grip, dx/width, dy/height, width, height);
    prepared = null;
  }
  async function submit() {
    if (busy || blocked || !supported || stage !== "crop") return;
    busy = "正在提交…";
    error = "";
    try {
      prepared ??= await exportQuestion(preview, crop);
      await solve(prepared, questionPrompt(mode, note));
      dismiss();
    } catch (e) {
      error = e instanceof Error ? e.message : "没有提交成功，请稍后重试。";
    } finally {
      busy = "";
    }
  }
</script>

<dialog class="photo-dialog" bind:this={dialog} aria-labelledby={titleId}
  oncancel={(e) => { e.preventDefault(); close(); }}
  onkeydown={e => e.stopPropagation()} onpaste={paste}
  ondragover={e => e.preventDefault()}
  ondrop={e => { e.preventDefault(); void pick(e.dataTransfer?.files[0]); }}
  onclick={e => { if (e.target === dialog) close(); }}>
  <section>
    <header>
      <h2 id={titleId}>拍照搜题</h2>
      <button type="button" class="quiet-icon" aria-label="关闭拍照搜题" disabled={submitting} onclick={close}><X size={19}/></button>
    </header>
    <input hidden type="file" accept="image/*" capture="environment" bind:this={camera} onchange={fromInput}/>
    <input hidden type="file" accept="image/*" bind:this={album} onchange={fromInput}/>
    {#if !supported}
      <p class="warning">当前模型仅支持文字，请在输入框的模型设置中切换到支持识图的模型。</p>
    {:else if stage === "pick"}
      <div class="finder" aria-hidden="true">
        <svg viewBox="0 0 276 140" fill="none">
          <path d="M44 34V23Q44 15 52 15H66M210 15H224Q232 15 232 23V34M232 106V117Q232 125 224 125H210M66 125H52Q44 125 44 117V106" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
          <path d="M92 36V101H184Z" stroke="currentColor" fill="currentColor" fill-opacity=".085" stroke-width="2.8" stroke-linejoin="round"/>
          <path d="M92 90H103V101" stroke="currentColor" stroke-width="1.6"/>
          <g fill="currentColor" font-size="17" text-anchor="middle" font-family="Georgia,serif">
            <text x="79" y="74">3</text><text x="138" y="119">4</text>
            <text x="152" y="60" font-size="24" font-style="italic" fill="var(--focus-sea)">x</text>
          </g>
        </svg>
        <i></i>
      </div>
      <p class="tip">{mobile ? "拍清题干和图表，选好范围后再发送。" : "也可以把截图拖到这里，或直接粘贴。"}</p>
      <div class="actions">
        <button type="button" class="primary" onclick={takePhoto} disabled={!!busy}><Camera size={19}/>拍照</button>
        <button type="button" class="soft" onclick={() => album.click()} disabled={!!busy}><ImageIcon size={18}/>{mobile ? "从相册选" : "选择图片"}</button>
      </div>
    {/if}

    <video hidden={stage !== "camera"} muted playsinline bind:this={video} aria-label="相机取景"></video>
    {#if stage === "camera"}
      <div class="actions live">
        <button type="button" class="soft" onclick={reset}>返回</button>
        <button type="button" class="primary" disabled={!!busy} onclick={capture}><Camera size={19}/>拍下题目</button>
      </div>
    {/if}

    <div class="view" hidden={stage !== "crop"}>
      <div class="frame" style:--ratio={ratio}
        style:--box={crop.top*100+"% "+(1-crop.right)*100+"% "+(1-crop.bottom)*100+"% "+crop.left*100+"%"}>
        <canvas width="1" height="1" bind:this={preview} aria-label="题目预览"></canvas>
        <div class="shade"></div>
        <div class="selection" role="group" aria-label="题目选区">
          <button type="button" class="move" aria-label="移动选区，可使用方向键" disabled={!!busy}
            onpointermove={move} onlostpointercapture={finishDrag}
            onpointerdown={e => startDrag(e, "move")} onkeydown={e => nudge(e, "move")}></button>
          {#each corners as [grip, name]}
            <button type="button" class={"grip "+grip} aria-label={"调整"+name+"角，可使用方向键"} disabled={!!busy}
              onpointermove={move} onlostpointercapture={finishDrag} onpointerup={finishDrag} onpointercancel={finishDrag}
              onpointerdown={e => startDrag(e, grip)} onkeydown={e => nudge(e, grip)}></button>
          {/each}
        </div>
      </div>
      <div class="lens" hidden={!magnify} class:left={magnify === "left"} aria-hidden="true">
        <canvas width="192" height="192" bind:this={lens}></canvas>
      </div>
    </div>
    {#if stage === "crop"}
      <div class="tools">
        <span>拖动四角框题</span>
        <button type="button" onclick={reset} disabled={!!busy}><ImageIcon size={15}/>重选</button>
        <button type="button" onclick={rotate} disabled={!!busy}><RotateCw size={15}/>旋转</button>
        <button type="button" onclick={() => {crop = wholePicture(); prepared = null;}} disabled={!!busy}><Maximize size={15}/>全图</button>
      </div>
      <div class="switch-row" role="group" aria-label="讲解方式">
        {#each modes as key}
          <button type="button" aria-pressed={mode === key} onclick={() => mode = key} disabled={!!busy}>{explanations[key].label}</button>
        {/each}
      </div>
      <input type="text" maxlength="200" aria-label="补充要求" placeholder="补充要求（选填），例如只讲第 2 问" bind:value={note} disabled={!!busy}/>
      <button type="button" class="primary submit" disabled={blocked || !!busy} onclick={submit}>
        {#if busy}<LoaderCircle size={17} class="animate-spin"/>{busy}
        {:else}{queued ? "加入解题队列" : "发送解题"}<ArrowUp size={18}/>{/if}
      </button>
    {/if}
    {#if error}<p class="warning" role="alert">{error}</p>
    {:else if supported}
      <p class="foot" role="status">{busy || (stage === "crop" ? "仅发送选区给当前模型，不附带聊天草稿" : "确认发送前，照片只在本机预览")}</p>
    {/if}
  </section>
</dialog>

<style>
  dialog {
    position:fixed; inset:0; margin:auto; width:min(472px,calc(100% - 32px)); max-width:none; max-height:94dvh;
    padding:0; border:0; border-radius:26px; color:var(--focus-ink); background:var(--focus-panel);
    box-shadow:0 28px 100px -20px #09122b70,0 0 0 1px var(--focus-line); font-family:var(--focus-font);
    overscroll-behavior:contain; overflow:auto;
  }
  dialog::backdrop {background:rgb(8 18 42 / 42%);backdrop-filter:blur(5px)}
  section {padding:12px 22px 17px}
  header,.tools,.actions,button {display:flex;align-items:center;}
  header {justify-content:space-between;margin:0 -8px 10px 0;}
  h2 {font-size:18px;font-weight:650;letter-spacing:-.025em;}
  button {justify-content:center;gap:6px;font-size:14px;}
  button:disabled {opacity:.55;cursor:default}
  button:focus-visible,input:focus-visible {outline:2px solid var(--focus-blue);outline-offset:2px;}
  .finder, .view {position:relative;isolation:isolate;border-radius:16px;overflow:hidden;}
  .finder {
    background-color:color-mix(in srgb,var(--focus-selected) 54%,var(--focus-canvas));
    color:var(--focus-blue);display:grid;place-items:center;height:clamp(134px,25dvh,196px);
  }
  .finder::before {
    content:"";inset:0;position:absolute;background:radial-gradient(currentColor 1px,transparent 1px) center/15px 15px;
    opacity:.2;mask-image:radial-gradient(ellipse at center,black,transparent 95%);
  }
  svg {position:relative;max-height:100%;width:min(100%,340px)}
  .finder i {position:absolute;left:14%;right:14%;height:2px;background:linear-gradient(90deg,transparent,var(--focus-sea),transparent);opacity:0;}
  .tip,.foot,.warning {text-align:center;line-height:1.55;font-size:13px;color:var(--focus-muted);}
  .tip {margin:14px 0 17px;}
  .foot {font-size:12px;margin:11px 0 0;}
  .warning {margin:14px 0 4px;color:var(--danger);overflow-wrap:anywhere;}
  .actions {gap:10px;}
  .actions button,.submit {height:46px;border-radius:14px;font-size:15px;font-weight:580;flex:1;}
  .primary {color:#fff;background:linear-gradient(112deg,#5346ee,#295deb 58%,#017ac4);box-shadow:0 4px 14px #355be328;}
  .primary:enabled:hover {filter:brightness(1.07)}
  .soft {color:var(--focus-text);background:var(--focus-soft)}
  .submit {width:100%;}
  video {width:100%;max-height:52dvh;border-radius:14px;background:#101626;}
  .live {margin-top:14px;}
  .view {padding:18px;background:#0c1424;}
  .frame {position:relative;margin:auto;width:min(100%,calc(43dvh * var(--ratio)));}
  canvas {display:block;width:100%;height:auto;}
  .lens {position:absolute;top:11px;right:11px;width:94px;border:2px solid #fff;border-radius:50%;overflow:hidden;pointer-events:none;box-shadow:0 5px 20px #0006;}
  .lens.left {left:11px;right:auto;}
  .lens::before,.lens::after {content:"";position:absolute;background:#019f8b;box-shadow:0 0 0 1px #fff8;}
  .lens::before {left:50%;top:0;height:100%;width:1px;}
  .lens::after {top:50%;left:0;width:100%;height:1px;}
  .shade {position:absolute;inset:0;overflow:hidden;pointer-events:none;}
  .shade::after {content:"";position:absolute;inset:var(--box);box-shadow:0 0 0 110vmax #07132db3,inset 0 0 0 2px #36e3c2;}
  .selection {position:absolute;inset:var(--box);}
  .selection button {position:absolute;touch-action:none;user-select:none;-webkit-user-select:none;transition:none;transform:none;}
  .selection button:focus-visible {outline-color:#f5ba36}
  .move {inset:0;width:100%;height:100%;cursor:move;}
  .grip {width:40px;height:40px;cursor:nwse-resize;border-radius:50%;}
  .nw,.sw {left:-20px;}
  .ne,.se {right:-20px;}
  .nw,.ne {top:-20px;}
  .sw,.se {bottom:-20px;}
  .ne,.sw {cursor:nesw-resize;}
  .grip::before {content:"";width:15px;height:15px;border-radius:50%;border:3px solid white;background:#079e8b;box-shadow:0 1px 5px #06122d80;}
  .grip:active::before {scale:1.22;}
  .tools {margin:2px -6px 6px 0;color:var(--focus-muted);font-size:12px;}
  .tools span {margin-right:auto;}
  .tools button {gap:4px;min-height:42px;padding:0 7px;color:var(--focus-text);font-size:13px;}
  .tools button:enabled:hover {color:var(--focus-blue);}
  .switch-row button {min-height:38px;font-size:14px;white-space:nowrap;}
  .switch-row button[aria-pressed=true] {font-weight:620;}
  input[type=text] {display:block;padding:0 12px;margin:10px 0 14px;width:100%;height:43px;background:var(--focus-canvas);color:var(--focus-ink);border:1px solid var(--focus-line);border-radius:12px;font-size:14px;}
  input::placeholder {color:var(--focus-muted);}
  @media(max-width:900px) {
    dialog {width:100%;margin:auto 0 0;max-height:calc(100dvh - 10px);border-radius:24px 24px 0 0;}
    section {margin:auto;max-width:542px;padding:8px max(17px,env(safe-area-inset-right)) max(15px,env(safe-area-inset-bottom)) max(17px,env(safe-area-inset-left));}
    section::before {content:""; display:block;margin:0 auto;width:36px;height:4px;border-radius:8px;background:var(--focus-line);}
    header {margin-bottom:6px;}
    h2 {font-size:17px;}
    .switch-row button {min-height:41px;}
    input[type=text] {font-size:16px;}
    input::placeholder {font-size:14px;}
    .tools button {min-height:44px;}
    .frame {width:min(100%,calc(clamp(162px,100dvh - 375px,49dvh) * var(--ratio)));}
  }
  @media(max-width:350px) {
    .tools button {padding:0 4px;}
    .tools span,.foot {font-size:11px;}
    .switch-row button,.actions button {font-size:13px;}
  }
  @media(prefers-reduced-motion:no-preference) {
    dialog[open] {animation:enter .32s cubic-bezier(.18,.95,.26,1.04);}
    dialog[open]::backdrop {animation:veil .2s ease-out;}
    .finder i {animation:scan 1.55s .1s ease-in-out;}
    .view:not([hidden]) {animation:veil .22s ease-out;}
    .primary,.soft {transition:scale .2s;}
    .primary:enabled:active,.soft:enabled:active {scale:.97;}
    @media(max-width:900px) {dialog[open] {animation-name:rise;}}
  }
  @keyframes enter {from {opacity:0;transform:translateY(14px) scale(.94)}}
  @keyframes rise {from {opacity:0;transform:translateY(45%)}}
  @keyframes veil {from {opacity:0}}
  @keyframes scan {0% {top:15%;opacity:0} 25%,70% {opacity:1} 100% {top:85%;opacity:0}}
</style>
