import test from "node:test";
import assert from "node:assert/strict";
import {createCodexUpdater,canSelfUpdate} from "../src/lib/codex-update.ts";
import {turnActivity, elapsedLabel} from "../src/lib/turn-activity.ts";
const turn=(items,status="inProgress")=>({items:items.map((item,i)=>({id:"i"+i,...item})),status});
const runtime={installed:true,configuredBin:"/opt/tools/bin/codex",resolvedBinPath:"/opt/tools/bin/codex",version:"codex-cli 0.177.3"};
const {runCodexUpdate}=createCodexUpdater(runtime.configuredBin);
function client(){
  let count=0;const log=[];
  return {log,
    getRuntimeStatus:async()=>count++===0?runtime:{...runtime,version:"codex-cli 0.178.0"},
    getRuntimeProcesses:async()=>({processes:[]}),listTerminals:async()=>({terminals:[]}),
    createTerminal:async()=>{log.push("new");return {terminal:{id:"isolated"}};},
    sendTerminalInput:async(id,text)=>{assert.equal(id,"isolated");assert.match(text,/'\/opt\/tools\/bin\/codex' update /);assert.doesNotMatch(text,/npm|restart/);log.push("update");},
    readTerminal:async()=>({terminal:{status:"exited"},snapshot:"CODEX_UPDATE_RESULT:0"}),
    closeTerminal:async id=>{assert.equal(id,"isolated");log.push("closed");}
  };
}
const yes=()=>true, delay=async()=>{};
test("tool storm is folded while still running",()=>{
  const a=turnActivity(turn(Array.from({length:110},()=>({type:"commandExecution",command:"rg -n example",status:"completed",title:"Command"}))));
  assert.equal(a.rows.length,1);assert.equal(a.rows[0].count,110);assert.equal(a.stats[0].name,"检索");
  assert.equal(a.results.length,0);assert.equal(a.records.length,110);
});
test("never substitute a reasoning body for an explicit public summary",()=>{
  const a=turnActivity(turn([{type:"reasoning",text:"raw-internal-test"},{type:"reasoning",text:"raw-internal-test", summary:["Public text"]}]));
  assert(!JSON.stringify(a).includes("raw-internal-test"));assert.equal(a.latestNote.text,"Public text");
});
test("steering, progress and answers remain distinct; outputs stay in order",()=>{
  const a=turnActivity(turn([{type:"userMessage"},{type:"agentMessage",phase:"commentary",text:"Actual progress"},{type:"userMessage"},{type:"commandExecution",command:"npm test",exitCode:1},{type:"imageGeneration"},{type:"agentMessage",phase:"final_answer",text:"Result"}]));
  assert.equal(a.userItems.length,2);assert.equal(a.latestNote.text,"Actual progress");
  assert.equal(a.failedCount,1);assert.equal(a.finalAgentItem.text,"Result");assert.equal(a.results[0].type,"imageGeneration");
});
test("history can load hidden details",()=>{assert.equal(turnActivity({...turn([],"completed"),detailState:"summary",hiddenItemCount:19}).hiddenCount,19);assert.equal(elapsedLabel(71000),"1 分 11 秒");});
test("verified owner update runs once then closes",async()=>{const c=client();const reply=await runCodexUpdate(c,yes,delay);assert(reply.changed);assert.deepEqual(c.log,["new","update","closed"]);});
test("non-owner, busy, changed launcher and duplicate all stop before starting",async()=>{
 for(const patch of [{getRuntimeProcesses:async()=>({processes:[{sessionCount:1,sessions:[]}]})},{getRuntimeStatus:async()=>({...runtime,resolvedBinPath:"/usr/local/bin/codex"})},{listTerminals:async()=>({terminals:[{title:"Codex CLI · 内置更新",status:"running"}]})},null]){
   const c=client();await assert.rejects(runCodexUpdate(Object.assign(c,patch),()=>!!patch,delay));assert.deepEqual(c.log,[]);
 }
});
test("exit marker required, no false success on error or stale version",async()=>{
 for(const s of ["CODEX_UPDATE_RESULT:75","CODEX_UPDATE_RESULT:124","CODEX_UPDATE_RESULT:1",""]){
   const c=client();c.readTerminal=async()=>({terminal:{status:"exited",exitCode:0},snapshot:s});
   await assert.rejects(runCodexUpdate(c,yes,delay));assert.equal(c.log.at(-1),"closed");
 }
 const c=client();c.getRuntimeStatus=async()=>runtime;assert.equal((await runCodexUpdate(c,yes,delay)).changed,false);
});
import {mergeConversationTurnState} from "../src/lib/chat-state.ts";
function replay(oldItem, nextItem) {
  const turn={id:"t",status:"inProgress",detailState:"full",items:[{id:"a",type:"commandExecution",...oldItem}]};
  return mergeConversationTurnState(turn,{...turn,items:[{id:"a",type:"commandExecution",...nextItem}]});
}
test("string command, argv and fallback survive replay, not reflected in overview",()=>{
  for(const [old,next] of [["rg -n sample","rg -n sample"],["rg -n sample",[]],[["rg","-n","sample"],""],[undefined,"rg -n sample"]]){
    const a=turnActivity(replay({command:old},{command:next}));
    assert.equal(a.stats[0].kind,"search");assert(!JSON.stringify(a.rows).includes("sample"));
  }
});
test("public summary and commentary survive mixed formats",()=>{
  const a=turnActivity(replay({type:"reasoning",summary:[{type:"summary_text",text:"Reading"}]},{type:"reasoning",summary:["Reading configuration"]}));
  assert.equal(a.latestNote.text,"Reading configuration");
  const b=turnActivity(replay({type:"agentMessage",phase:"commentary",text:"Processing"},{type:"agentMessage",phase:null,text:"Processing files"}));
  assert.equal(b.latestNote.text,"Processing files");assert.equal(b.finalAgentItem,null);
});

test("standalone updater is opt-in and only accepts literal absolute paths", async () => {
  assert.equal(canSelfUpdate(runtime), false);
  for (const path of [undefined, "bin/codex", "/opt/../bin/codex", "/a b/bin/codex", "/opt/$USER/bin/codex", "/opt/bin/codex\n"]) {
    const updater = createCodexUpdater(path);
    const state = { ...runtime, configuredBin: path, resolvedBinPath: path };
    assert.equal(updater.canSelfUpdate(state), false);
    const gateway = client();
    gateway.getRuntimeStatus = async () => state;
    await assert.rejects(updater.runCodexUpdate(gateway, yes, delay));
    assert.deepEqual(gateway.log, []);
  }
});
