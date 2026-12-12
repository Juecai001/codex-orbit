<script lang="ts">
  import { ArrowRight, LoaderCircle } from "$lib/ui-icons";
  import OrbitMark from "./OrbitMark.svelte";
  import type { LoginHcaptchaConfig } from "$lib/types";
  let { ui, loginPassword=$bindable(""), loginBusy, loginMessage, loginHcaptcha, loginHcaptchaToken, loginHcaptchaContainer=$bindable(null), onSubmit }:{
    ui:{ password:string; signIn:string; signingIn:string }; loginPassword:string; loginBusy:boolean; loginMessage:string;
    loginHcaptcha:LoginHcaptchaConfig; loginHcaptchaToken:string; loginHcaptchaContainer:HTMLDivElement|null;
    onSubmit:()=>void|Promise<void>;
  }=$props();
</script>
<form data-testid="login-form" onsubmit={e=>{e.preventDefault();void onSubmit()}}>
  <OrbitMark size={80} animated/>
  <h1>登录 Codex</h1>
  <label for="pass">访问密码</label>
  <input id="pass" type="password" bind:value={loginPassword} autocomplete="current-password" placeholder="请输入访问密码" data-testid="login-password" required/>
  {#if loginHcaptcha.enabled && loginHcaptcha.siteKey}
    <div bind:this={loginHcaptchaContainer} class="auth-dialog-hcaptcha"></div>
  {/if}
  {#if loginMessage}<p role="alert">{loginMessage}</p>{/if}
  <button data-testid="login-submit" disabled={loginBusy || (loginHcaptcha.enabled && !loginHcaptchaToken)} type="submit">
    {#if loginBusy}<LoaderCircle class="animate-spin" size={18}/>{ui.signingIn}{:else}登录<ArrowRight size={17}/>{/if}
  </button>
</form>
<style>
  form {width:min(100%,348px);color:var(--focus-ink); margin:auto; display:flex;flex-direction:column;padding-block:28px;}
  form :global(svg.spool){align-self:center;}
  h1 {text-align:center; margin:16px 0 36px;font-size:28px;letter-spacing:-.7px;}
  label {font-size:14px; margin-bottom:9px;}
  input,button {padding:0 15px;height:50px;border-radius:15px;font-size:16px;}
  input {background:var(--focus-panel);border:1px solid var(--focus-line);}
  button {background:#315eef; color:white;display:flex;justify-content:center;align-items:center;gap:9px;font-weight:560;margin-top:19px;box-shadow:0 6px 24px #315eef2b;}
  p {font-size:14px;color:var(--danger);margin-top:13px;}
  .auth-dialog-hcaptcha {margin-top:15px;max-width:100%;overflow:auto;}
</style>
