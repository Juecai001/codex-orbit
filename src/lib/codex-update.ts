import type { api } from "./api";
import type { CodexRuntimeStatus } from "./types";

type Gateway = Pick<typeof api, "getRuntimeStatus"|"getRuntimeProcesses"|"listTerminals"|"createTerminal"|"sendTerminalInput"|"readTerminal"|"closeTerminal">;

const job="Codex CLI · 内置更新";
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export const versionName=(v?:string|null)=>v?.replace(/^codex-cli\s+/i,"").trim() || "未知";

// Opt-in, standalone Linux CLI only. Accept a literal absolute path from
// the build configuration, never a value supplied by a chat or by the gateway.
export function createCodexUpdater(path?: string) {
  const launcher = path && /^\/(?:[A-Za-z0-9_.-]+\/)*bin\/codex$/u.test(path)
    && !path.split("/").some(part => part === "." || part === "..") ? path : null;
  const canSelfUpdate = (runtime: CodexRuntimeStatus | null) => Boolean(
    launcher && runtime?.installed && runtime.configuredBin === launcher && runtime.resolvedBinPath === launcher
  );
  // A terminal can exit with zero even if the child fails. Check its result marker.
  const command="/usr/bin/flock -n -E 75 \"$HOME/.codex-orbit-update.lock\" /usr/bin/timeout -k 30s 300s /usr/bin/nice -n 12 '"+launcher+"' update </dev/null; printf '\\nCODEX_UPDATE_RESULT:%s\\n' \"$?\"; exit\n";
  async function runCodexUpdate(gateway:Gateway, mayStart:()=>boolean, wait=pause) {
    if(!mayStart()) throw new Error("请使用所有者账号，并等待对话结束。");
    const before=await gateway.getRuntimeStatus();
    if(!canSelfUpdate(before))throw new Error("安装位置有变化，请先核对服务器上的 Codex。");
    const tasks=await gateway.listTerminals();
    if(tasks.terminals.some(t=>t.title===job && t.status==="running"))throw new Error("已有更新正在运行，稍后请刷新版本。");
    const state=await gateway.getRuntimeProcesses();
    if(state.processes.some(p=>p.sessionCount>0 || p.sessions.length>0) || !mayStart()) {
      throw new Error("服务器还有对话在运行。等它们结束后再更新。");
    }
    // Only the existing owner-authorized maintenance API may start this fixed job.
    const {terminal:{id}}=await gateway.createTerminal(null,job);
    let submitted=false,finished=false;
    try {
      if(!mayStart())throw new Error("对话已开始，本次更新已取消。");
      submitted=true;
      await gateway.sendTerminalInput(id,command);
      for(let i=0;i<180;i++){
        await wait(i<3 ? 650 : 2000);
        const snapshot=await gateway.readTerminal(id);
        if(snapshot.terminal.status!=="exited") continue;
        finished=true;
        const result=snapshot.snapshot.match(/CODEX_UPDATE_RESULT:(\d+)/)?.[1];
        if(result==="75") throw new Error("其他窗口已在更新，请稍后检查。");
        if(result!=="0") throw new Error(result==="124" ? "更新超时，请重新检查版本。" : "更新程序未正常完成，请检查服务器网络后重试。");
        const runtime=await gateway.getRuntimeStatus();
        if(!canSelfUpdate(runtime) || !runtime.version)throw new Error("暂未读到更新后的版本，请稍后检查。");
        const changed=versionName(before.version)!==versionName(runtime.version);
        return {runtime, changed, previous:versionName(before.version)};
      }
      throw new Error("更新结果还未返回，请稍后检查版本。");
    } finally {
      // A connection error after dispatch is not a reason to kill a running installer.
      if(finished || !submitted) await gateway.closeTerminal(id).catch(()=>{});
    }
  }
  return { canSelfUpdate, runCodexUpdate };
}

export const { canSelfUpdate, runCodexUpdate } = createCodexUpdater(import.meta.env?.VITE_ORBIT_CODEX_BIN);
