import type { CodexItem, CodexTurn } from "./types";

// Runtime events can use seconds, the history reader milliseconds or ISO 8601.
export function epoch(value: unknown): number | null {
  if (typeof value==="string") {
    const text=value.trim();
    if (/^\d+(\.\d+)?$/.test(text)) value=Number(text);
    else if (/^\d{4}-\d\d-\d\dT/.test(text)) value=Date.parse(text);
  }
  if (typeof value!=="number" || !Number.isFinite(value) || value<=0) return null;
  const ms=value>=1e17 ? value/1e6 : value>=1e14 ? value/1000 : value<1e10 ? value*1000 : value;
  return ms<=8640000000000000 ? Math.trunc(ms) : null;
}

function uuidTime(id:string) {
  // A composite history id starts with the *turn's* UUID, not the item's.
  if (!/^[a-f\d]{8}-[a-f\d]{4}-7[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(id)) return null;
  const n=parseInt(id.slice(0,8)+id.slice(9,13),16);
  return n>=1e12 && n<1e13 ? n : null;
}

export function startOf(turn:CodexTurn) {
  const began=epoch(turn.startedAt), end=epoch(turn.completedAt);
  const fromId=uuidTime(turn.id);
  const duration=turn.durationMs;
  if (end && duration && duration>0 && duration<end) {
    const measured=end-duration;
    // A truncated rollout can report its last event as the start of the turn.
    if (!began || Math.abs(measured-began)>2000) {
      return fromId && Math.abs(fromId-measured)<2000 ? fromId : measured;
    }
  }
  return began ?? fromId;
}

export function endOf(turn:CodexTurn) {
  const end=epoch(turn.completedAt);
  if (end) return end;
  const start=startOf(turn);
  return start && turn.durationMs && turn.durationMs>0 && turn.status!=="inProgress" ? start+turn.durationMs : null;
}

export function itemTime(item:CodexItem) {
  for (const name of ["sentAt","sentAtMs","sent_at","createdAt","createdAtMs","created_at","timestamp","timestampMs","timestamp_ms","startedAt","started_at"]) {
    const ms=epoch(item[name]);
    if(ms) return ms;
  }
  return null;
}
export function sentTime(item:CodexItem, turn:CodexTurn, first:boolean, local:number|null) {
  return itemTime(item) ?? local ?? uuidTime(item.id) ?? (first ? startOf(turn) : null);
}
export function replyTime(item:CodexItem,turn:CodexTurn,last:boolean) {
  return epoch(item.completedAt) ?? epoch(item.completedAtMs) ?? epoch(item.completed_at) ?? epoch(item.sentAt) ??
    (last ? endOf(turn) : null) ?? itemTime(item);
}

// This installation uses the same Shanghai calendar on desktop, phone and server.
const zone="Asia/Shanghai";
const stamp=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hourCycle:"h23",hour:"2-digit",minute:"2-digit",second:"2-digit"});
const date=new Intl.DateTimeFormat("sv-SE",{timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"});
export function clockText(ms:number|null, now:number, full=false, short=false) {
  if (!ms || !Number.isFinite(ms) || ms>8640000000000000) return "";
  const day=date.format(ms),today=date.format(now);
  const time=stamp.format(ms);
  if (full) return day+" "+time+" · 北京时间";
  if(day===today) return short?time.slice(0,5):time;
  const prefix=day.slice(0,4)===today.slice(0,4) ? day.slice(5) : day;
  return short?prefix.replaceAll("-","/"):prefix+" "+time;
}
