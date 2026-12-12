import test from "node:test";
import assert from "node:assert/strict";
import {epoch,clockText,startOf,sentTime,replyTime} from "../src/lib/message-time.ts";
import {projectTurn,remembered,locateSteer,messageReceipts} from "../src/lib/message-flow.ts";
import {mergeConversationTurnState} from "../src/lib/chat-state.ts";
const t=Date.parse("2026-12-12T16:44:14Z");
const first={id:"a",type:"userMessage",text:"same"};
const work={id:"b",type:"commandExecution",status:"completed"};
const steer={id:"c",type:"userMessage",text:"same"};
const answer={id:"d",type:"agentMessage",phase:"final_answer",text:"final"};
const turn=(items)=>({id:"t",status:"inProgress",startedAt:t/1000,items});
const draft={scope:"p1",turnId:"t",client:"cu",prompt:"same",names:[],after:"b",previous:["a"],index:1,at:t+14000};
const read=x=>x.text;
test("seconds, milliseconds, ISO and high precision timestamp inputs",()=>{
 for(const input of [t/1000, t, t*1e3,t*1e6,String(t/1000),new Date(t).toISOString()])assert.equal(epoch(input),t);
 for(const input of ["",null,undefined,"x",NaN,0,Number.MAX_VALUE])assert.equal(epoch(input),null);
});
test("Shanghai midnight, date rollover and seconds",()=>{
 assert.equal(clockText(t,t),"00:44:14");
 assert.equal(clockText(t,t+86400000),"12-13 00:44:14");
 assert.equal(clockText(Date.parse("2026-12-12T16:00:00Z"),t),"00:00:00");
 assert.equal(clockText(t,t,true),"2026-12-13 00:44:14 · 北京时间");
});
test("start time restored from duration instead of stale tail timestamp",()=>{
 const h={...turn([]),completedAt:t/1000,startedAt:t+326,durationMs:35000};
 assert.equal(startOf(h),t-35000);
 assert.equal(replyTime(answer,h,true),t);
 assert.equal(replyTime({...answer,completedAt:t-1000},h,true),t-1000);
});
test("first, follow-up and older missing times are not conflated",()=>{
 assert.equal(sentTime(first,turn([first]),true,null),t);
 assert.equal(sentTime(steer,turn([]),false,null),null);
 assert.equal(sentTime(steer,turn([]),false,draft.at),draft.at);
 assert.equal(sentTime({...steer,sentAt:t+21000},turn([]),false,draft.at),t+21000);
});
test("steer always follows earlier operations, even after a summary that groups user messages",()=>{
 const receipt=remembered(draft,steer);
 const local=projectTurn(turn([first,work]),[],[draft],read);
 const event=projectTurn(turn([first,work,steer]),[],[draft],read);
 const after=projectTurn(turn([first,steer,work,answer]),[receipt],[],read);
 for(const blocks of [local,event,after]){
   assert.equal(blocks.length,2);
   assert.equal(blocks[0][1].id,"b");
   assert.equal(blocks[1][0].displayId,"cu");
   assert.equal(blocks[1][0].displayTime,draft.at);
 }
 assert.equal(after[1][1].id,"d");
});
test("same prompt twice remains two real posts, a sparse echo remains one",()=>{
 const prev=turn([first,work,steer]);
 assert.equal(locateSteer([first,work],draft,read),undefined);
 assert.equal(locateSteer([first,work,steer],draft,read),steer);
 assert.deepEqual(mergeConversationTurnState(prev,turn([first,steer,answer])).items.map(i=>i.id),["a","b","c","d"]);
 assert.deepEqual(mergeConversationTurnState(prev,turn([first,work,answer])).items.map(i=>i.id),["a","b","c","d"]);
 assert.equal(mergeConversationTurnState(turn([first]),turn([{...first,id:"echo"}])).items.length,1);
});
test("identical prompts on two clients and two guidance sends remain separate",()=>{
 const users=[{...first,clientUserMessageId:"one"},{...steer,clientUserMessageId:"two"}];
 assert.equal(mergeConversationTurnState(turn([users[0]]),turn(users)).items.length,2);
 const pair=projectTurn(turn([first,work]),[],[draft,{...draft,index:2,client:"next",at:t+20000}],read);
 assert.deepEqual(pair.slice(1).map(group=>group[0].displayId),["cu","next"]);
});
test("storage is scoped and records no message text",()=>{
 let value=null;
 globalThis.localStorage={getItem:()=>value,setItem:(k,v)=>value=v};
 const book=messageReceipts();
 book.record(draft.scope,"t",remembered(draft,steer));
 assert(!value.includes("same"));
 assert.equal(messageReceipts().forTurn("p1","t")[0].at,draft.at);
 assert.equal(messageReceipts().forTurn("p2","t").length,0);
 delete globalThis.localStorage;
});
