import { epoch, startOf } from "./message-time.ts";
import { userClientId } from "./message-flow.ts";
import { mergeThreadTitle } from "./thread-title.ts";
import type { CodexItem, CodexTurn, SessionDetailPayload, StreamEvent } from "$lib/types";

export type ConversationState = SessionDetailPayload & {
  livePlans: Record<string, { explanation: string | null; plan: Array<{ step: string; status: string }> }>;
  liveDiffs: Record<string, string>;
};

export function normalizeSessionStateProfileId(profileId: string | null | undefined) {
  const normalized = typeof profileId === "string" ? profileId.trim() : "";
  return normalized || "default";
}

export function sessionStateKey(sessionId: string, profileId: string | null | undefined) {
  return `${normalizeSessionStateProfileId(profileId)}\u0000${sessionId}`;
}

function cloneTurn(turn: CodexTurn): CodexTurn {
  return {
    ...turn,
    items: turn.items.map((item) => ({ ...item, type: normalizeItemTypeName(item.type) }))
  };
}

function normalizeItemTypeName(itemType: string) {
  if (itemType === "agent_message" || itemType === "assistant_message" || itemType === "assistantMessage") {
    return "agentMessage";
  }
  if (itemType === "user_message") {
    return "userMessage";
  }
  if (itemType === "command_execution") {
    return "commandExecution";
  }
  if (itemType === "file_change") {
    return "fileChange";
  }
  if (itemType === "mcp_tool_call") {
    return "mcpToolCall";
  }
  if (itemType === "dynamic_tool_call") {
    return "dynamicToolCall";
  }
  if (itemType === "web_search") {
    return "webSearch";
  }
  if (itemType === "context_compaction") {
    return "contextCompaction";
  }
  if (itemType === "image_generation") {
    return "imageGeneration";
  }
  if (itemType === "collab_agent_tool_call") {
    return "collabAgentToolCall";
  }
  return itemType;
}

function isContextCompactionItem(item: CodexItem) {
  return normalizeItemTypeName(item.type) === "contextCompaction";
}

function findContextCompactionItemIndex(items: CodexItem[]) {
  return items.findIndex((item) => isContextCompactionItem(item));
}

function ensureTurn(state: ConversationState, turnId: string, seed?: Partial<CodexTurn>) {
  const currentTurns = state.thread.turns;
  let index = currentTurns.length > 0 && currentTurns[currentTurns.length - 1].id === turnId
    ? currentTurns.length - 1
    : currentTurns.findIndex((turn) => turn.id === turnId);
  const turns = [...currentTurns];
  if (index === -1) {
    turns.push({
      id: turnId,
      items: [],
      status: "inProgress",
      error: null,
      startedAt: null,
      completedAt: null,
      durationMs: null,
      ...seed
    });
    index = turns.length - 1;
  } else {
    turns[index] = cloneTurn(turns[index]);
  }
  return {
    turns,
    turn: turns[index],
    index
  };
}

function upsertItem(turn: CodexTurn, item: CodexItem) {
  const normalizedItem: CodexItem = {
    ...item,
    type: normalizeItemTypeName(item.type)
  };
  let index = turn.items.length > 0 && turn.items[turn.items.length - 1].id === normalizedItem.id
    ? turn.items.length - 1
    : turn.items.findIndex((candidate) => candidate.id === normalizedItem.id);
  if (index === -1 && normalizedItem.type === "userMessage" && userClientId(normalizedItem)) {
    index=turn.items.findIndex(candidate=>candidate.type==="userMessage" && userClientId(candidate)===userClientId(normalizedItem));
  }
  if (index === -1) {
    const contextCompactionIndex = isContextCompactionItem(normalizedItem) ? findContextCompactionItemIndex(turn.items) : -1;
    if (contextCompactionIndex !== -1) {
    const items = [...turn.items];
    items[contextCompactionIndex] = mergeItem(items[contextCompactionIndex], normalizedItem);
    turn.items = items;
      return;
    }
    turn.items = [...turn.items, normalizedItem];
    return;
  }
  const items = [...turn.items];
  items[index] = mergeItem(items[index], normalizedItem);
  turn.items = items;
}

function resolveConversationRunningTurn(state: ConversationState) {
  if (state.activeTurnId && state.thread.turns.some((turn) => turn.id === state.activeTurnId && String(turn.status ?? "") === "inProgress")) {
    return state.activeTurnId;
  }

  const activeTurn = [...state.thread.turns].reverse().find((turn) => String(turn.status ?? "") === "inProgress");
  return activeTurn ? activeTurn.id : null;
}

function pruneLivePlansForRunningTurns(livePlans: ConversationState["livePlans"], turns: CodexTurn[]) {
  const runningTurnIds = new Set(turns.filter((turn) => String(turn.status ?? "") === "inProgress").map((turn) => turn.id));
  const pruned = Object.fromEntries(Object.entries(livePlans).filter(([turnId]) => runningTurnIds.has(turnId)));
  return Object.keys(pruned).length === Object.keys(livePlans).length ? livePlans : pruned;
}

function isLiveThreadStatus(status: string | null | undefined) {
  return status === "running" || status === "active";
}

function realtimeTurnIdForThread(threadId: string) {
  return `realtime:${threadId}`;
}

function isRealtimeTurnId(turnId: string | null | undefined) {
  return String(turnId ?? "").startsWith("realtime:");
}

function hasNonRealtimeTurnActivity(state: ConversationState) {
  return state.thread.turns.some((turn) => {
    if (isRealtimeTurnId(turn.id)) {
      return false;
    }
    if (String(turn.status ?? "") === "inProgress") {
      return true;
    }
    return turn.items.some((item) => normalizeItemTypeName(item.type) !== "userMessage");
  });
}

function withoutRealtimeTurn(state: ConversationState) {
  const lastTurn = state.thread.turns.at(-1);
  if (!isRealtimeTurnId(state.activeTurnId) && !isRealtimeTurnId(lastTurn?.id)) {
    return state;
  }
  const filteredTurns = state.thread.turns.filter((turn) => !isRealtimeTurnId(turn.id));
  if (filteredTurns.length === state.thread.turns.length && !isRealtimeTurnId(state.activeTurnId)) {
    return state;
  }
  return {
    ...state,
    activeTurnId: isRealtimeTurnId(state.activeTurnId) ? null : state.activeTurnId,
    thread: {
      ...state.thread,
      turns: filteredTurns
    }
  };
}

function realtimeItemTypeForRole(role: unknown) {
  const normalized = String(role ?? "").toLowerCase();
  return normalized === "user" || normalized === "human" ? "userMessage" : "agentMessage";
}

function preferProgressiveString(existing: unknown, incoming: unknown) {
  if (typeof incoming !== "string") {
    return typeof existing === "string" ? existing : incoming;
  }
  if (typeof existing !== "string") {
    return incoming;
  }
  if (!incoming) {
    return existing;
  }
  if (!existing) {
    return incoming;
  }
  if (incoming.includes(existing)) {
    return incoming;
  }
  if (existing.includes(incoming)) {
    return existing;
  }
  return incoming.length >= existing.length ? incoming : existing;
}

function summaryParts(input: unknown): string[] {
  const parts = Array.isArray(input) ? input : typeof input === "string" ? [input] : [];
  return parts.map(entry => typeof entry === "string" ? entry :
    entry?.type === "summary_text" && typeof entry.text === "string" ? entry.text : "");
}

function mergeStringArray(existing: unknown, incoming: unknown) {
  const existingEntries = summaryParts(existing);
  const incomingEntries = summaryParts(incoming);
  if (existingEntries.length === 0) {
    return incomingEntries;
  }
  if (incomingEntries.length === 0) {
    return existingEntries;
  }

  const merged: string[] = [];
  const size = Math.max(existingEntries.length, incomingEntries.length);
  for (let index = 0; index < size; index += 1) {
    merged[index] = preferProgressiveString(existingEntries[index], incomingEntries[index]) as string;
  }
  return merged;
}

function preferRicherArray<T>(existing: unknown, incoming: unknown): T[] | undefined {
  const existingEntries = Array.isArray(existing) ? (existing as T[]) : null;
  const incomingEntries = Array.isArray(incoming) ? (incoming as T[]) : null;
  if (!existingEntries?.length) {
    return incomingEntries ?? undefined;
  }
  if (!incomingEntries?.length) {
    return existingEntries;
  }
  return incomingEntries.length >= existingEntries.length ? incomingEntries : existingEntries;
}

function mergeStructuredMetadata(existing: unknown, incoming: unknown): unknown {
  if (incoming === undefined || incoming === null) {
    return existing;
  }
  if (existing === undefined || existing === null) {
    return incoming;
  }
  if (Array.isArray(existing) && Array.isArray(incoming)) {
    return incoming.length >= existing.length ? incoming : existing;
  }
  if (
    typeof existing === "object" &&
    typeof incoming === "object" &&
    !Array.isArray(existing) &&
    !Array.isArray(incoming)
  ) {
    const existingRecord = existing as Record<string, unknown>;
    const incomingRecord = incoming as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...existingRecord };
    for (const [key, value] of Object.entries(incomingRecord)) {
      merged[key] = mergeStructuredMetadata(existingRecord[key], value);
    }
    return merged;
  }
  return incoming;
}

function mergeItem(existingItem: CodexItem | undefined, incomingItem: CodexItem): CodexItem {
  const normalizedIncomingItem: CodexItem = {
    ...incomingItem,
    type: normalizeItemTypeName(incomingItem.type)
  };
  if (!existingItem) {
    return normalizedIncomingItem;
  }
  const normalizedExistingItem: CodexItem = {
    ...existingItem,
    type: normalizeItemTypeName(existingItem.type)
  };

  const merged: CodexItem = {
    ...normalizedExistingItem,
    ...normalizedIncomingItem
  };
  if (normalizedExistingItem.type === "contextCompaction" && normalizedIncomingItem.type === "contextCompaction") {
    merged.id = normalizedExistingItem.id;
  }

  if (normalizedExistingItem.detailState === "loaded" && normalizedIncomingItem.detailState !== "loaded") {
    merged.detailState = "loaded";
  } else if (normalizedExistingItem.detailState === "inline" && normalizedIncomingItem.detailState === "deferred") {
    merged.detailState = "inline";
  }

  merged.detailPreview =
    typeof normalizedIncomingItem.detailPreview === "string" && normalizedIncomingItem.detailPreview.trim()
      ? normalizedIncomingItem.detailPreview
      : (normalizedExistingItem.detailPreview ?? null);
  merged.title =
    typeof normalizedIncomingItem.title === "string" && normalizedIncomingItem.title.trim()
      ? normalizedIncomingItem.title
      : (normalizedExistingItem.title ?? null);

  if (merged.type === "agentMessage" && !normalizedIncomingItem.phase && normalizedExistingItem.phase) {
    merged.phase = normalizedExistingItem.phase;
  }
  if ("text" in normalizedExistingItem || "text" in normalizedIncomingItem) {
    merged.text = preferProgressiveString(normalizedExistingItem.text, normalizedIncomingItem.text);
  }
  if ("aggregatedOutput" in existingItem || "aggregatedOutput" in incomingItem) {
    merged.aggregatedOutput = preferProgressiveString(existingItem.aggregatedOutput, incomingItem.aggregatedOutput);
  }
  if ("summary" in existingItem || "summary" in incomingItem) {
    merged.summary = mergeStringArray(existingItem.summary, incomingItem.summary);
  }
  if ("changes" in existingItem || "changes" in incomingItem) {
    merged.changes = preferRicherArray(existingItem.changes, incomingItem.changes);
  }
  if ("command" in existingItem || "command" in incomingItem) {
    // Command deltas can be strings, while older snapshots contain argv arrays.
    // A missing field or an empty placeholder must not erase the last usable value.
    const old = existingItem.command;
    const next = incomingItem.command;
    if (typeof old === "string" && typeof next === "string") {
      merged.command = preferProgressiveString(old, next);
    } else if (Array.isArray(old) && Array.isArray(next)) {
      merged.command = preferRicherArray(old, next);
    } else {
      merged.command = (typeof next === "string" && next.trim()) || (Array.isArray(next) && next.length) ? next : old;
    }
  }
  if ("diff" in existingItem || "diff" in incomingItem) {
    merged.diff = preferProgressiveString(existingItem.diff, incomingItem.diff);
  }
  if ("original" in existingItem || "original" in incomingItem) {
    merged.original = preferProgressiveString(existingItem.original, incomingItem.original);
  }
  if ("modified" in existingItem || "modified" in incomingItem) {
    merged.modified = preferProgressiveString(existingItem.modified, incomingItem.modified);
  }
  if ("query" in existingItem || "query" in incomingItem) {
    merged.query = preferProgressiveString(existingItem.query, incomingItem.query);
  }
  if ("prompt" in existingItem || "prompt" in incomingItem) {
    merged.prompt = preferProgressiveString(existingItem.prompt, incomingItem.prompt);
  }
  if (incomingItem.invocation !== undefined || existingItem.invocation !== undefined) {
    merged.invocation = incomingItem.invocation ?? existingItem.invocation;
  }
  if (incomingItem.result !== undefined || existingItem.result !== undefined) {
    merged.result = incomingItem.result ?? existingItem.result;
  }
  if (incomingItem.action !== undefined || existingItem.action !== undefined) {
    merged.action = incomingItem.action ?? existingItem.action;
  }
  if (incomingItem.tool !== undefined || existingItem.tool !== undefined) {
    merged.tool = incomingItem.tool ?? existingItem.tool;
  }
  if (incomingItem.lifecycleStatus !== undefined || existingItem.lifecycleStatus !== undefined) {
    const incomingLifecycle = String(incomingItem.lifecycleStatus ?? "");
    const existingLifecycle = String(existingItem.lifecycleStatus ?? "");
    merged.lifecycleStatus =
      existingLifecycle === "completed" && incomingLifecycle === "inProgress"
        ? existingItem.lifecycleStatus
        : (incomingItem.lifecycleStatus ?? existingItem.lifecycleStatus);
  }
  if (incomingItem.status !== undefined || existingItem.status !== undefined) {
    const incomingStatus = String(incomingItem.status ?? "");
    const existingStatus = String(existingItem.status ?? "");
    const existingIsTerminal = ["completed", "failed", "cancelled", "canceled", "aborted"].includes(existingStatus);
    const incomingIsRunning = ["running", "inProgress", "pending"].includes(incomingStatus);
    merged.status = existingIsTerminal && incomingIsRunning ? existingItem.status : (incomingItem.status ?? existingItem.status);
  }
  for (const key of [
    "annotations",
    "memoryCitation",
    "memory_citation",
    "internalChatMessageMetadataPassthrough",
    "internal_chat_message_metadata_passthrough",
    "metadata",
    "_meta"
  ]) {
    if (key in normalizedExistingItem || key in normalizedIncomingItem) {
      merged[key] = mergeStructuredMetadata(normalizedExistingItem[key], normalizedIncomingItem[key]);
    }
  }
  for (const key of ["content", "citations", "citationResults", "results", "sources"]) {
    if (key in normalizedExistingItem || key in normalizedIncomingItem) {
      merged[key] = preferRicherArray(normalizedExistingItem[key], normalizedIncomingItem[key]);
    }
  }

  return merged;
}

function mergeTurnStatus(existingStatus: string | null | undefined, incomingStatus: string | null | undefined) {
  const existing = String(existingStatus ?? "");
  const incoming = String(incomingStatus ?? "");
  if (!existing) {
    return incoming;
  }
  if (!incoming || existing === incoming) {
    return existing || incoming;
  }
  if (existing === "inProgress" && incoming !== "inProgress") {
    return incoming;
  }
  if (incoming === "inProgress" && existing !== "inProgress") {
    return existing;
  }
  return incoming;
}

// Live events, a thread summary and a rollout can assign different item IDs
// to the same final answer. Never equate progress notes or empty stream frames.
function isAnswer(item: CodexItem) {
  return normalizeItemTypeName(item.type) === "agentMessage" &&
    (!item.phase || item.phase === "final_answer" || item.phase === "finalAnswer");
}

function sameAnswer(a: CodexItem, b: CodexItem) {
  if (!isAnswer(a) || !isAnswer(b)) return false;
  if (a.completionLineage && b.completionLineage) return a.completionLineage === b.completionLineage;
  // Preserve meaningful Markdown whitespace (in particular, indentation in code).
  if (typeof a.text !== "string" || typeof b.text !== "string") return false;
  const text = a.text.replace(/\r\n?/g, "\n").trim();
  return !!text && text === b.text.replace(/\r\n?/g, "\n").trim();
}

function mergeAnswer(original: CodexItem, echo: CodexItem): CodexItem {
  const merged = mergeItem(original, echo);
  // Keep the mounted bubble's key, but retain metadata from richer snapshots.
  merged.id = original.id;
  if (original.completionLineage) merged.completionLineage = original.completionLineage;
  return merged;
}

function collapseReplyEchoes(items: CodexItem[]) {
  const result: CodexItem[] = [];
  const answers: number[] = [];
  for (const item of items) {
    if (normalizeItemTypeName(item.type) === "userMessage") answers.length = 0;
    if (isAnswer(item)) {
      const index = answers.find(i => sameAnswer(result[i], item));
      if (index !== undefined) {
        result[index] = mergeAnswer(result[index], item);
        continue;
      }
      answers.push(result.length);
    }
    result.push(item);
  }
  return result;
}

// Also repair snapshots that already contain both IDs, including browser caches.
export function normalizeSnapshotTurn(turn: CodexTurn): CodexTurn {
  const copy = cloneTurn(turn);
  copy.items = collapseReplyEchoes(copy.items);
  return copy;
}

function promptSignature(item:CodexItem) {
  const parts = Array.isArray(item.content) ? item.content.flatMap(entry =>
    entry && typeof entry==="object" ? [entry.text ?? entry.content ?? entry.value ?? entry.path] : []) : [];
  return (parts.length ? parts : [item.text ?? item.message ?? item.value])
    .filter((part):part is string=>typeof part==="string").join(" ").replace(/\s+/gu," ").trim();
}

function mergeTurnItems(existingItems: CodexItem[], incomingItems: CodexItem[]) {
  // A history refresh and live events can contain different subsets of the
  // same turn. Use shared IDs as anchors instead of appending missing messages
  // at the end, which could even put a steer *after* the final answer.
  const merged = existingItems.map(item=>({...item}));
  const known = new Map(existingItems.map((item,i)=>[item.id,i]));
  const existingUsers = existingItems.flatMap((item,i)=>item.type==="userMessage"?[i]:[]);
  const reserved = new Set(incomingItems.map(item=>item.id));
  const answerIndexes = existingItems.flatMap((item,i) => isAnswer(item) ? [i] : []);
  // If a snapshot omits the prompts (e.g. completion tail), it describes the
  // last answer. Do not match past a new or different user/steer boundary.
  let userBoundary: number | undefined = existingUsers.at(-1) ?? -1;
  let nextBoundary = existingItems.length;
  const consumed = new Set<number>();
  const inserts=new Map<number,CodexItem[]>();
  let buffer:CodexItem[]=[];
  const flush=(index:number)=>{
    if (!buffer.length) return;
    const previous=inserts.get(index);
    if(previous)previous.push(...buffer);else inserts.set(index,buffer);
    buffer=[];
  };
  for(const raw of incomingItems){
    const item={...raw,type:normalizeItemTypeName(raw.type)};
    let at=known.get(item.id);
    if(at===undefined && item.type==="userMessage"){
      const client=userClientId(item);
      if(client) at=existingUsers.find(i=>!consumed.has(i) && userClientId(existingItems[i])===client);
      if(at===undefined){
        // Only pair unmatched occurrences across snapshots. Identical messages
        // within either snapshot, or with distinct client IDs, are intentional.
        const text=promptSignature(item);
        if(text) at=existingUsers.find(i=>{
          const old=existingItems[i];
          return !consumed.has(i) && !reserved.has(old.id) && !(client && userClientId(old)) && promptSignature(old)===text;
        });
      }
    }
    if (item.type === "userMessage" && existingUsers.length) {
      userBoundary = at;
      nextBoundary = existingUsers.find(i => i > (at ?? -1)) ?? existingItems.length;
    }
    if (at === undefined && userBoundary !== undefined && isAnswer(item)) {
      const start = userBoundary;
      at = answerIndexes.find(i => i > start && i < nextBoundary && !consumed.has(i) &&
        !reserved.has(existingItems[i].id) && sameAnswer(existingItems[i],item));
    }
    if(at===undefined) {buffer.push(item);continue;}
    consumed.add(at);
    flush(at);
    merged[at]=isAnswer(item) && isAnswer(merged[at])
      ? mergeAnswer(merged[at],item) : mergeItem(merged[at],item);
  }
  flush(merged.length);
  const ordered:CodexItem[]=[];
  const byId=new Map<string,number>();
  const byClient=new Map<string,number>();
  let compaction:number|undefined;
  function add(item:CodexItem){
    const client=item.type==="userMessage"?userClientId(item):"";
    const duplicate=byId.get(item.id) ?? (client?byClient.get(client):undefined) ?? (isContextCompactionItem(item)?compaction:undefined);
    if(duplicate!==undefined) {
      ordered[duplicate]=mergeItem(ordered[duplicate],item);
      return;
    }
    if(client)byClient.set(client,ordered.length);
    if(isContextCompactionItem(item))compaction=ordered.length;
    byId.set(item.id,ordered.length);
    ordered.push(item);
  }
  for(let i=0;i<=merged.length;i++){
    inserts.get(i)?.forEach(add);
    if(i<merged.length)add(merged[i]);
  }
  return collapseReplyEchoes(ordered);
}

function mergeTurn(existingTurn: CodexTurn | undefined, incomingTurn: CodexTurn): CodexTurn {
  if (!existingTurn) {
    return normalizeSnapshotTurn(incomingTurn);
  }

  const status = mergeTurnStatus(existingTurn.status, incomingTurn.status);
  const completedAt = status === "inProgress" ? null : (incomingTurn.completedAt ?? existingTurn.completedAt);
  const durationMs = status === "inProgress" ? null : (incomingTurn.durationMs ?? existingTurn.durationMs);

  return {
    ...existingTurn,
    ...incomingTurn,
    items: mergeTurnItems(existingTurn.items, incomingTurn.items),
    status,
    error: incomingTurn.error ?? existingTurn.error,
    startedAt: earlierStart(existingTurn.startedAt, incomingTurn.startedAt),
    completedAt,
    durationMs,
    detailState:
      existingTurn.detailState === "full" && incomingTurn.detailState !== "full"
        ? "full"
        : (incomingTurn.detailState ?? existingTurn.detailState),
    hiddenItemCount:
      status === "inProgress"
        ? 0
        : incomingTurn.detailState === "full"
          ? Number(incomingTurn.hiddenItemCount ?? 0)
          : Math.max(Number(existingTurn.hiddenItemCount ?? 0), Number(incomingTurn.hiddenItemCount ?? 0))
  };
}

export function mergeConversationTurnState(existingTurn: CodexTurn, incomingTurn: CodexTurn): CodexTurn {
  return mergeTurn(existingTurn, incomingTurn);
}

function earlierStart(a:number|null,b:number|null) {
  const left=epoch(a),right=epoch(b);
  if(!left)return b;
  if(!right)return a;
  // Prefer the more precise millisecond value within the same second.
  return Math.floor(left/1000)===Math.floor(right/1000) ? (left>=right?a:b) : (left<right?a:b);
}

function turnChronologyValue(turn: CodexTurn) {
  return startOf(turn) ?? epoch(turn.completedAt);
}

function normalizeTurnOrder(turns: CodexTurn[]) {
  return turns
    .map((turn, index) => ({
      turn,
      index,
      order: turnChronologyValue(turn)
    }))
    .sort((left, right) => {
      if (left.order !== null && right.order !== null && left.order !== right.order) {
        return left.order - right.order;
      }
      if (left.order !== null && right.order === null) {
        return -1;
      }
      if (left.order === null && right.order !== null) {
        return 1;
      }
      return left.index - right.index;
    })
    .map((entry) => entry.turn);
}

function mergeTurns(existingTurns: CodexTurn[], incomingTurns: CodexTurn[], retainExistingOnly = true) {
  const existingById = new Map(existingTurns.map((turn) => [turn.id, turn] as const));
  const incomingById = new Map(incomingTurns.map((turn) => [turn.id, turn] as const));
  if (!retainExistingOnly) {
    return normalizeTurnOrder(incomingTurns.map((turn) => mergeTurn(existingById.get(turn.id), turn)));
  }
  const merged = existingTurns.map((turn) => {
    const incomingTurn = incomingById.get(turn.id);
    return incomingTurn ? mergeTurn(turn, incomingTurn) : cloneTurn(turn);
  });
  const seenIds = new Set(merged.map((turn) => turn.id));

  for (const turn of incomingTurns) {
    if (seenIds.has(turn.id)) {
      continue;
    }
    merged.push(mergeTurn(existingById.get(turn.id), turn));
    seenIds.add(turn.id);
  }

  return normalizeTurnOrder(merged);
}

function mergePendingRequests(
  existingRequests: SessionDetailPayload["pendingRequests"],
  incomingRequests: SessionDetailPayload["pendingRequests"]
) {
  const existingById = new Map(existingRequests.map((request) => [request.id, request] as const));
  const merged = new Map<string, (typeof incomingRequests)[number]>();
  for (const request of incomingRequests) {
    merged.set(request.id, {
      ...existingById.get(request.id),
      ...request
    });
  }
  return [...merged.values()].sort((left, right) => String(left.createdAt ?? "").localeCompare(String(right.createdAt ?? "")));
}

function mergeQueue(existingQueue: SessionDetailPayload["queue"], incomingQueue: SessionDetailPayload["queue"]) {
  const existingItemCount = Array.isArray(existingQueue.items) ? existingQueue.items.length : 0;
  const incomingItemCount = Array.isArray(incomingQueue.items) ? incomingQueue.items.length : 0;
  if (incomingItemCount === 0 && existingItemCount > 0 && !incomingQueue.resumeRequired) {
    return incomingQueue;
  }

  const existingUpdatedAt = Number(existingQueue.updatedAt ?? 0);
  const incomingUpdatedAt = Number(incomingQueue.updatedAt ?? 0);
  return existingUpdatedAt > incomingUpdatedAt ? existingQueue : incomingQueue;
}

function mergeHydration(
  existingHydration: SessionDetailPayload["hydration"],
  incomingHydration: SessionDetailPayload["hydration"],
  loadedTurns: number
) {
  const totalTurns =
    typeof incomingHydration.totalTurns === "number"
      ? Math.max(incomingHydration.totalTurns, loadedTurns)
      : typeof existingHydration.totalTurns === "number"
        ? Math.max(existingHydration.totalTurns, loadedTurns)
        : null;

  return {
    state: incomingHydration.state,
    loadedTurns: Math.max(incomingHydration.loadedTurns, loadedTurns),
    totalTurns,
    remainingTurns:
      typeof totalTurns === "number"
        ? Math.max(totalTurns - Math.max(incomingHydration.loadedTurns, loadedTurns), 0)
        : incomingHydration.remainingTurns,
    message: incomingHydration.message,
    recovery: incomingHydration.recovery
  } satisfies SessionDetailPayload["hydration"];
}

export function createConversationState(detail: SessionDetailPayload): ConversationState {
  return {
    ...detail,
    thread: {
      ...detail.thread,
      turns: normalizeTurnOrder(detail.thread.turns.map(normalizeSnapshotTurn))
    },
    livePlans: {},
    liveDiffs: {}
  };
}

export function mergeConversationState(
  current: ConversationState,
  detail: SessionDetailPayload,
  retainCurrentOnlyTurns = true
): ConversationState {
  const incoming = createConversationState(detail);
  const incomingSettled = !isLiveThreadStatus(incoming.thread.status) && !incoming.activeTurnId;
  const mergedTurns = mergeTurns(current.thread.turns, incoming.thread.turns, retainCurrentOnlyTurns).map((turn) =>
    incomingSettled && String(turn.status ?? "") === "inProgress"
      ? {
          ...turn,
          status: incoming.thread.status === "failed" || incoming.thread.status === "error" ? "failed" : "completed",
          // A historical refresh is not the time the answer was written.
          completedAt: turn.completedAt ?? null
        }
      : turn
  );
  const hasLiveTurn = mergedTurns.some((turn) => String(turn.status ?? "") === "inProgress");
  const staleIncomingLiveStatus = !hasLiveTurn && isLiveThreadStatus(incoming.thread.status);
  const threadStatus = hasLiveTurn
    ? (isLiveThreadStatus(incoming.thread.status) ? incoming.thread.status : current.thread.status || "running")
    : staleIncomingLiveStatus
      ? current.thread.status
      : incoming.thread.status;
  const activeTurnId = hasLiveTurn
    ? (incoming.activeTurnId && mergedTurns.some((turn) => turn.id === incoming.activeTurnId && turn.status === "inProgress")
        ? incoming.activeTurnId
        : (mergedTurns.find((turn) => turn.status === "inProgress")?.id ?? null))
    : null;
  const livePlans = pruneLivePlansForRunningTurns(current.livePlans, mergedTurns);

  return {
    ...incoming,
    activeTurnId,
    thread: {
      ...current.thread,
      ...incoming.thread,
      name: mergeThreadTitle(current.thread, incoming.thread),
      turns: mergedTurns,
      status: threadStatus,
      updatedAt: Math.max(Number(current.thread.updatedAt ?? 0), Number(incoming.thread.updatedAt ?? 0))
    },
    queue: mergeQueue(current.queue, incoming.queue),
    pendingRequests: mergePendingRequests(current.pendingRequests, incoming.pendingRequests),
    goal: incoming.goal ?? current.goal ?? null,
    tokenUsage: incoming.tokenUsage ?? current.tokenUsage ?? null,
    hydration: mergeHydration(current.hydration, incoming.hydration, mergedTurns.length),
    livePlans,
    liveDiffs: {
      ...current.liveDiffs
    }
  };
}

export function applyStreamEvent(current: ConversationState, event: StreamEvent): ConversationState {
  const next: ConversationState = {
    ...current,
    thread: {
      ...current.thread,
      turns: current.thread.turns
    },
    pendingRequests: [...current.pendingRequests],
    hydration: { ...current.hydration },
    livePlans: { ...current.livePlans },
    liveDiffs: { ...current.liveDiffs }
  };

  if (event.kind === "serverRequest") {
    if (!next.pendingRequests.some((request) => request.id === event.id)) {
      next.pendingRequests.push({
        id: event.id,
        method: event.method,
        params: event.params,
        createdAt: new Date().toISOString()
      });
    }
    return next;
  }

  const { method, params } = event;

  if (method === "serverRequest/resolved") {
    next.pendingRequests = next.pendingRequests.filter((request) => request.id !== String(params.requestId ?? ""));
    return next;
  }

  if (method === "thread/name/updated") {
    const name =
      (params.threadName as string | null | undefined) ??
      (params.thread_name as string | null | undefined) ??
      (params.name as string | null | undefined) ??
      (params.title as string | null | undefined);
    next.thread.name = mergeThreadTitle(next.thread, { name }, true);
    if (typeof name === "string" && name.trim() && next.thread.name === name.trim()) {
      next.thread.updatedAt = Math.max(Number(next.thread.updatedAt ?? 0), Date.now());
    }
    return next;
  }

  if (method === "thread/status/changed") {
    const incomingStatus = typeof params.status === "string" ? params.status : next.thread.status;
    next.thread.status = incomingStatus;
    if (!isLiveThreadStatus(incomingStatus)) {
      const completedAt = Date.now();
      const settledTurnStatus = incomingStatus === "failed" || incomingStatus === "error" ? "failed" : "completed";
      next.thread.turns = next.thread.turns.map((turn) =>
        String(turn.status ?? "") === "inProgress"
          ? {
              ...turn,
              status: settledTurnStatus,
              completedAt: turn.completedAt ?? completedAt
            }
          : turn
      );
      next.activeTurnId = null;
      next.livePlans = pruneLivePlansForRunningTurns(next.livePlans, next.thread.turns);
    }
    return next;
  }

  if (method === "codex-webui/preferencesUpdated") {
    next.preferences = params.preferences as SessionDetailPayload["preferences"];
    return next;
  }

  if (method === "codex-webui/skillsUpdated") {
    next.selectedSkills = Array.isArray(params.selectedSkills) ? (params.selectedSkills as SessionDetailPayload["selectedSkills"]) : [];
    return next;
  }

  if (method === "codex-webui/attachmentsUpdated") {
    next.attachments = Array.isArray(params.attachments) ? (params.attachments as SessionDetailPayload["attachments"]) : [];
    return next;
  }

  if (method === "codex-webui/queueUpdated") {
    next.queue = mergeQueue(next.queue, (params.queue as SessionDetailPayload["queue"]) ?? next.queue);
    return next;
  }

  if (method === "codex-webui/languageBridgeResponseTranslated") {
    const turnId = String(params.turnId ?? "");
    const itemId = String(params.itemId ?? "");
    const translatedText = String(params.text ?? "");
    if (!turnId || !itemId || !translatedText) {
      return next;
    }
    const seeded = ensureTurn(next, turnId);
    const existing =
      seeded.turn.items.find((candidate) => candidate.id === itemId) ??
      ({
        id: itemId,
        type: "agentMessage",
        text: ""
      } satisfies CodexItem);
    upsertItem(seeded.turn, {
      ...existing,
      type: existing.type || "agentMessage",
      originalText: existing.originalText ?? params.originalText ?? existing.text ?? "",
      text: translatedText,
      languageBridgeTranslated: true,
      languageBridgeOutputLanguage: params.language ?? null
    });
    next.thread.turns = seeded.turns;
    return next;
  }

  if (method === "thread/tokenUsage/updated") {
    next.tokenUsage = (params.tokenUsage as SessionDetailPayload["tokenUsage"]) ?? null;
    return next;
  }

  if (method === "thread/goal/updated") {
    next.goal = (params.goal as SessionDetailPayload["goal"]) ?? null;
    return next;
  }

  if (method === "thread/goal/cleared") {
    next.goal = null;
    return next;
  }

  if (method === "codex-webui/sessionHydrationStarted") {
    next.hydration = {
      state: "loading",
      loadedTurns: Number(params.loadedTurns ?? 0),
      totalTurns: typeof params.totalTurns === "number" ? Number(params.totalTurns) : null,
      remainingTurns: typeof params.remainingTurns === "number" ? Number(params.remainingTurns) : next.hydration.remainingTurns,
      message: null,
      recovery: {
        available: false,
        issue: null,
        totalLines: null,
        recoverableLines: null,
        skippedLines: null
      }
    };
    return next;
  }

  if (method === "codex-webui/sessionHydrationChunk") {
    const incomingTurns = Array.isArray(params.turns) ? (params.turns as CodexTurn[]) : [];
    next.thread.turns = mergeTurns(next.thread.turns, incomingTurns.filter((turn) => turn?.id));
    next.hydration = {
      state: "loading",
      loadedTurns: Number(params.loadedTurns ?? next.thread.turns.length),
      totalTurns: typeof params.totalTurns === "number" ? Number(params.totalTurns) : next.hydration.totalTurns,
      remainingTurns: typeof params.remainingTurns === "number" ? Number(params.remainingTurns) : next.hydration.remainingTurns,
      message: null,
      recovery: {
        available: false,
        issue: null,
        totalLines: null,
        recoverableLines: null,
        skippedLines: null
      }
    };
    return next;
  }

  if (method === "codex-webui/sessionHydrationCompleted") {
    next.hydration = {
      state: "complete",
      loadedTurns: Number(params.loadedTurns ?? next.thread.turns.length),
      totalTurns: typeof params.totalTurns === "number" ? Number(params.totalTurns) : next.thread.turns.length,
      remainingTurns: typeof params.remainingTurns === "number" ? Number(params.remainingTurns) : 0,
      message: null,
      recovery: {
        available: false,
        issue: null,
        totalLines: null,
        recoverableLines: null,
        skippedLines: null
      }
    };
    if (typeof params.activeTurnId === "string" || params.activeTurnId === null) {
      next.activeTurnId = (params.activeTurnId as string | null) ?? null;
    }
    if (next.thread.status !== "running" && next.thread.status !== "active") {
      next.activeTurnId = resolveConversationRunningTurn(next);
    }
    next.livePlans = pruneLivePlansForRunningTurns(next.livePlans, next.thread.turns);
    return next;
  }

  if (method === "codex-webui/sessionHydrationFailed") {
    next.hydration = {
      state: "error",
      loadedTurns: next.hydration.loadedTurns,
      totalTurns: next.hydration.totalTurns,
      remainingTurns: next.hydration.remainingTurns,
      message: typeof params.message === "string" ? params.message : "Failed to load session history.",
      recovery:
        params.recovery && typeof params.recovery === "object"
          ? {
              available: Boolean((params.recovery as Record<string, unknown>).available),
              issue:
                typeof (params.recovery as Record<string, unknown>).issue === "string"
                  ? String((params.recovery as Record<string, unknown>).issue)
                  : null,
              totalLines:
                typeof (params.recovery as Record<string, unknown>).totalLines === "number"
                  ? Number((params.recovery as Record<string, unknown>).totalLines)
                  : null,
              recoverableLines:
                typeof (params.recovery as Record<string, unknown>).recoverableLines === "number"
                  ? Number((params.recovery as Record<string, unknown>).recoverableLines)
                  : null,
              skippedLines:
                typeof (params.recovery as Record<string, unknown>).skippedLines === "number"
                  ? Number((params.recovery as Record<string, unknown>).skippedLines)
                  : null
            }
          : next.hydration.recovery
    };
    return next;
  }

  if (method === "turn/plan/updated") {
    const turnId = String(params.turnId ?? "");
    next.livePlans[turnId] = {
      explanation: (params.explanation as string | null | undefined) ?? null,
      plan: Array.isArray(params.plan) ? (params.plan as Array<{ step: string; status: string }>) : []
    };
    return next;
  }

  if (method === "turn/diff/updated") {
    const turnId = String(params.turnId ?? "");
    next.liveDiffs[turnId] = String(params.diff ?? "");
    return next;
  }

  if (method === "thread/realtime/started") {
    if (hasNonRealtimeTurnActivity(next)) {
      return next;
    }
    const turnId = realtimeTurnIdForThread(next.thread.id);
    const seeded = ensureTurn(next, turnId, {
      status: "inProgress",
      startedAt: Date.now(),
      completedAt: null,
      durationMs: null
    });
    next.thread.turns = seeded.turns;
    next.activeTurnId = turnId;
    next.thread.status = "running";
    return next;
  }

  if (method === "thread/realtime/transcript/delta" || method === "thread/realtime/transcript/done") {
    if (hasNonRealtimeTurnActivity(next)) {
      return withoutRealtimeTurn(next);
    }
    const turnId = realtimeTurnIdForThread(next.thread.id);
    const role = String(params.role ?? "assistant");
    const itemId = `${turnId}:${role}`;
    const seeded = ensureTurn(next, turnId, {
      status: "inProgress",
      startedAt: Date.now(),
      completedAt: null,
      durationMs: null
    });
    const existing =
      seeded.turn.items.find((candidate) => candidate.id === itemId) ??
      ({
        id: itemId,
        type: realtimeItemTypeForRole(role),
        text: ""
      } satisfies CodexItem);
    const nextText =
      method === "thread/realtime/transcript/done"
        ? String(params.text ?? existing.text ?? "")
        : `${String(existing.text ?? "")}${String(params.delta ?? "")}`;

    upsertItem(seeded.turn, {
      ...existing,
      type: realtimeItemTypeForRole(role),
      text: nextText
    });
    next.thread.turns = seeded.turns;
    next.activeTurnId = turnId;
    next.thread.status = "running";
    return next;
  }

  if (method === "thread/realtime/error") {
    if (hasNonRealtimeTurnActivity(next)) {
      return withoutRealtimeTurn(next);
    }
    const turnId = realtimeTurnIdForThread(next.thread.id);
    const seeded = ensureTurn(next, turnId, {
      status: "inProgress",
      startedAt: Date.now(),
      completedAt: null,
      durationMs: null
    });
    upsertItem(seeded.turn, {
      id: `${turnId}:error`,
      type: "agentMessage",
      text: `Realtime error: ${String(params.message ?? params.error ?? "Unknown error")}`
    });
    next.thread.turns = seeded.turns;
    next.activeTurnId = turnId;
    next.thread.status = "running";
    return next;
  }

  if (method === "thread/realtime/closed") {
    const turnId = realtimeTurnIdForThread(next.thread.id);
    const seeded = ensureTurn(next, turnId, {
      status: "completed"
    });
    seeded.turn.status = "completed";
    seeded.turn.completedAt = seeded.turn.completedAt ?? Date.now();
    next.thread.turns = seeded.turns;
    if (next.activeTurnId === turnId) {
      next.activeTurnId = null;
    }
    if (!resolveConversationRunningTurn(next)) {
      next.thread.status = "completed";
    }
    return next;
  }

  if (method === "turn/started" || method === "turn/completed") {
    const withoutRealtime = withoutRealtimeTurn(next);
    next.thread.turns = withoutRealtime.thread.turns;
    next.activeTurnId = withoutRealtime.activeTurnId;
    const turn = params.turn as CodexTurn;
    next.thread.turns = mergeTurns(next.thread.turns, [turn]);
    next.activeTurnId = method === "turn/started" ? turn.id : next.activeTurnId === turn.id ? null : next.activeTurnId;
    if (method === "turn/completed") {
      delete next.livePlans[turn.id];
    }
    if (method === "turn/started") {
      next.thread.status = "running";
    }
    if (next.thread.status !== "running" && next.thread.status !== "active") {
      next.activeTurnId = resolveConversationRunningTurn(next);
    }
    if (method === "turn/completed" && !next.activeTurnId && (next.thread.status === "running" || next.thread.status === "active")) {
      next.thread.status = "completed";
    }
    return next;
  }

  if (method === "item/started" || method === "item/completed") {
    const turnId = String(params.turnId ?? "");
    if (!turnId) {
      return next;
    }
    const withoutRealtime = withoutRealtimeTurn(next);
    next.thread.turns = withoutRealtime.thread.turns;
    next.activeTurnId = withoutRealtime.activeTurnId;
    const seeded = ensureTurn(next, turnId, {
      status: isLiveThreadStatus(next.thread.status) ? "inProgress" : "completed"
    });
    const streamItem = (params.item as CodexItem) ?? ({ id: String(params.itemId ?? ""), type: "unknown" } satisfies CodexItem);
    const itemType = normalizeItemTypeName(streamItem.type);
    const lifecycleStatus =
      itemType === "contextCompaction" ? (method === "item/started" ? "inProgress" : "completed") : streamItem.lifecycleStatus;
    upsertItem(seeded.turn, {
      ...streamItem,
      type: itemType,
      lifecycleStatus
    });
    if (itemType === "agentMessage" && method === "item/completed") {
      seeded.turn.items = collapseReplyEchoes(seeded.turn.items);
    }
    next.thread.turns = seeded.turns;
    if (isLiveThreadStatus(next.thread.status) && seeded.turn.status === "inProgress" && !next.activeTurnId) {
      next.activeTurnId = turnId;
    }
    return next;
  }

  if (method === "item/agentMessage/delta" || method === "item/plan/delta") {
    const turnId = String(params.turnId ?? "");
    const itemId = String(params.itemId ?? "");
    if (!turnId) {
      return next;
    }
    const withoutRealtime = withoutRealtimeTurn(next);
    next.thread.turns = withoutRealtime.thread.turns;
    next.activeTurnId = withoutRealtime.activeTurnId;
    const seeded = ensureTurn(next, turnId, {
      status: isLiveThreadStatus(next.thread.status) ? "inProgress" : "completed"
    });
    const type = method === "item/agentMessage/delta" ? "agentMessage" : "plan";
    const existing =
      seeded.turn.items.find((candidate) => candidate.id === itemId) ??
      ({
        id: itemId,
        type,
        text: ""
      } satisfies CodexItem);

    upsertItem(seeded.turn, {
      ...existing,
      text: `${String(existing.text ?? "")}${String(params.delta ?? "")}`
    });
    next.thread.turns = seeded.turns;
    if (isLiveThreadStatus(next.thread.status) && seeded.turn.status === "inProgress" && !next.activeTurnId) {
      next.activeTurnId = turnId;
    }
    return next;
  }

  if (
    method === "item/reasoning/textDelta" ||
    method === "item/reasoning/summaryTextDelta" ||
    method === "item/reasoning/summaryPartAdded"
  ) {
    const turnId = String(params.turnId ?? "");
    const itemId = String(params.itemId ?? "");
    if (!turnId) {
      return next;
    }
    const withoutRealtime = withoutRealtimeTurn(next);
    next.thread.turns = withoutRealtime.thread.turns;
    next.activeTurnId = withoutRealtime.activeTurnId;
    const seeded = ensureTurn(next, turnId, {
      status: isLiveThreadStatus(next.thread.status) ? "inProgress" : "completed"
    });
    const existing =
      seeded.turn.items.find((candidate) => candidate.id === itemId) ??
      ({
        id: itemId,
        type: "reasoning",
        text: "",
        summary: []
      } satisfies CodexItem);

    const summary = summaryParts(existing.summary);
    const summaryIndex = Number(params.summaryIndex ?? 0);

    if (method === "item/reasoning/summaryPartAdded" && summary[summaryIndex] === undefined) {
      summary[summaryIndex] = "";
    }

    if (method === "item/reasoning/summaryTextDelta") {
      summary[summaryIndex] = `${summary[summaryIndex] ?? ""}${String(params.delta ?? "")}`;
    }

    upsertItem(seeded.turn, {
      ...existing,
      text:
        method === "item/reasoning/textDelta"
          ? `${String(existing.text ?? "")}${String(params.delta ?? "")}`
          : String(existing.text ?? ""),
      summary
    });
    next.thread.turns = seeded.turns;
    if (isLiveThreadStatus(next.thread.status) && seeded.turn.status === "inProgress" && !next.activeTurnId) {
      next.activeTurnId = turnId;
    }
    return next;
  }

  if (method === "item/commandExecution/outputDelta") {
    const turnId = String(params.turnId ?? "");
    const itemId = String(params.itemId ?? "");
    if (!turnId) {
      return next;
    }
    const withoutRealtime = withoutRealtimeTurn(next);
    next.thread.turns = withoutRealtime.thread.turns;
    next.activeTurnId = withoutRealtime.activeTurnId;
    const seeded = ensureTurn(next, turnId, {
      status: isLiveThreadStatus(next.thread.status) ? "inProgress" : "completed"
    });
    const existing =
      seeded.turn.items.find((candidate) => candidate.id === itemId) ??
      ({
        id: itemId,
        type: "commandExecution",
        command: "",
        cwd: next.preferences.cwd,
        aggregatedOutput: ""
      } satisfies CodexItem);

    upsertItem(seeded.turn, {
      ...existing,
      aggregatedOutput: `${String(existing.aggregatedOutput ?? "")}${String(params.delta ?? "")}`
    });
    next.thread.turns = seeded.turns;
    if (isLiveThreadStatus(next.thread.status) && seeded.turn.status === "inProgress" && !next.activeTurnId) {
      next.activeTurnId = turnId;
    }
    return next;
  }

  return next;
}
