import type {CodexItem, CodexTurn} from "./types";
import {sentTime} from "./message-time.ts";

type Receipt = {at:number; after:string|null; index:number; client:string; item:string};
export type PendingSteer = {
  scope:string; turnId:string; client:string; prompt:string; names:string[];
  after:string|null; at:number; index:number; previous:string[];
};
export const userClientId=(item:CodexItem)=>String(item.clientUserMessageId || item.client_user_message_id || item.clientId || "");
const normalized=(v:string)=>v.replace(/\s+/gu," ").trim();

// No prompts, output or file names are stored. Each receipt belongs to one
// profile, session, turn and message; only the most recent receipts are kept.
const storeKey="codex-webui.receipts.v1";
export function messageReceipts() {
  const entries=new Map<string,Receipt[]>();
  try {
    const saved=JSON.parse(localStorage.getItem(storeKey) || "[]");
    if (Array.isArray(saved)) for(const [key,list] of saved.slice(-128)) {
      if(typeof key==="string" && Array.isArray(list))entries.set(key,list.filter(r=>r && Number.isSafeInteger(r.at) && typeof r.client==="string" && typeof r.item==="string").slice(-48));
    }
  } catch { /* Private browsing may disable storage. */ }
  const key=(scope:string,turn:string)=>JSON.stringify([scope,turn]);
  return {
    forTurn:(scope:string,id:string)=>entries.get(key(scope,id)) ?? [],
    record(scope:string,id:string,receipt:Receipt) {
      const k=key(scope,id);
      const list=(entries.get(k) ?? []).filter(r=>r.client!==receipt.client);
      entries.delete(k);
      entries.set(k,[...list,receipt].slice(-48));
      while(entries.size>128)entries.delete(entries.keys().next().value!);
      try { localStorage.setItem(storeKey,JSON.stringify([...entries])); } catch { /* Keep the in-memory copy. */ }
    }
  };
}

export function locateSteer(items:CodexItem[],draft:PendingSteer,read:(item:CodexItem)=>string) {
  const users=items.filter(i=>i.type==="userMessage");
  const direct=users.find(i=>userClientId(i)===draft.client || i.id===draft.client);
  if(direct)return direct;
  // Matching a previous identical user message would swallow a second steer.
  const prompt=normalized(draft.prompt);
  return users.find((item,i)=>{
    if(i<draft.index || draft.previous.includes(item.id) || userClientId(item))return false;
    const text=normalized(read(item));
    return !!prompt && (text===prompt || text.endsWith(" "+prompt));
  });
}

export function remembered(draft:PendingSteer,item:CodexItem):Receipt {
  return {at:draft.at,after:draft.after,index:draft.index,client:draft.client,item:item.id};
}

// Keep transient messages in the presentation layer, never in the server's
// transcript cache. An acknowledgement swaps the same bubble in place.
export function projectTurn(turn:CodexTurn, receipts:Receipt[], pending:PendingSteer[], read:(item:CodexItem)=>string) {
  const items=turn.items.slice();
  const stamps=new Map<string,Receipt>();
  for(const receipt of receipts) {
    const item=items.find(i=>i.type==="userMessage" && (i.id===receipt.item || userClientId(i)===receipt.client));
    if(item) stamps.set(item.id,receipt);
  }
  for(const draft of pending) {
    const match=locateSteer(turn.items,draft,read);
    const item=match ?? {id:draft.client,type:"userMessage",clientUserMessageId:draft.client,text:draft.prompt,localFiles:draft.names,localSteer:true};
    if(!match)items.push(item);
    stamps.set(item.id,remembered(draft,item));
  }
  // A snapshot may put all user messages first. Preserve the last observed
  // boundary before the steer instead of letting its echo jump over the work.
  for(const [id,receipt] of stamps){
    if(!receipt.after)continue;
    const from=items.findIndex(i=>i.id===id);
    const anchor=items.findIndex(i=>i.id===receipt.after || userClientId(i)===receipt.after);
    if(from<0 || anchor<0 || anchor===from) continue;
    const [msg]=items.splice(from,1);
    let to=anchor+(from>anchor?1:0);
    while(to<items.length && items[to].type==="userMessage"){
      const older=stamps.get(items[to].id);
      if(!older || older.index>=receipt.index)break;
      to++;
    }
    items.splice(to,0,msg);
  }
  const groups:CodexItem[][]=[];
  let userIndex=0;
  for(const item of items){
    if(!groups.length || item.type==="userMessage")groups.push([]);
    if(item.type!=="userMessage") {groups.at(-1)!.push(item);continue;}
    const stamp=stamps.get(item.id);
    const sent=sentTime(item,turn,userIndex===0 && !stamp?.after,stamp?.at ?? null);
    groups.at(-1)!.push({...item,displayTime:sent,displayId:stamp?.client || userClientId(item) || item.id});
    userIndex++;
  }
  if(!groups.length)groups.push([]);
  return groups;
}
