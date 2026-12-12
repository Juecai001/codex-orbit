import type { CodexItem, CodexTurn } from "./types";

const categories = {
  read: ["阅读文件", "已阅读文件", "阅读"],
  search: ["检索项目", "已检索项目", "检索"],
  web: ["查找资料", "已查找资料", "联网"],
  edit: ["修改文件", "已修改文件", "修改"],
  test: ["运行测试", "已运行测试", "测试"],
  build: ["构建项目", "已运行构建", "构建"],
  inspect: ["检查环境", "已检查环境", "检查"],
  tool: ["使用工具", "已调用工具", "工具"],
  agent: ["协同处理", "已调用协作助手", "协作"],
  compact: ["整理上下文", "已整理上下文", "整理"],
  image: ["查看图片", "已查看图片", "图片"]
} as const;
type Category = keyof typeof categories;
type EventKind = Category | "summary" | "note";
type ActivityRow = { id:string; kind:EventKind; label:string; count:number; failed:boolean; active:boolean; text:string };
const hidden = new Set(["task_complete", "turn_aborted", "turn_started", "turn_completed", "agent_reasoning_section_break"]);
const output = new Set(["imageGeneration","plan","enteredReviewMode","exitedReviewMode","error","warning","userInput","systemError"]);
const toolKind:Record<string,Category> = {
  fileChange:"edit", webSearch:"web", imageView:"image", collabAgentToolCall:"agent", contextCompaction:"compact"
};
function commandKind(item:CodexItem):Category {
  const actions = item.commandActions ?? item.parsedCmd ?? item.parsed_cmd;
  if (Array.isArray(actions)) {
    if (actions.some(x=>["search","listFiles","list_files"].includes(x?.type))) return "search";
    if (actions.some(x=>x?.type==="read")) return "read";
  }
  // Match executable names, never echo arguments, URLs or output in the overview.
  const value = Array.isArray(item.command) ? item.command.join(" ") : String(item.command ?? "");
  const cmd = (value.trim() || String(item.detailPreview ?? ""))
    .slice(0,1024).split(/<<|\n/u,1)[0].replace(/^(?:[^ ]*\/)?(?:ba|z)?sh\s+-\w*c\s+['"]?/u,"");
  if (/(?:^|[;&|\s/])(?:vitest|pytest|jest|playwright|svelte-check|cargo test|go test|node --test|(?:npm|pnpm|yarn) (?:run )?(?:test|check))\b/iu.test(cmd)) return "test";
  if (/\b(?:vite build|npm run build|pnpm (?:run )?build|cargo build|make|build-frontend|tsc)\b/iu.test(cmd)) return "build";
  if (/\b(?:apply_patch|patch|sed -i)\b|(?:^|\s)>{1,2}\s*[^&\s]/u.test(cmd)) return "edit";
  if (/(?:^|[;&|\s/])(?:rg|grep|find|ls|fd|git grep)\b/u.test(cmd)) return "search";
  if (/(?:^|[;&|\s/])(?:cat|head|tail|sed|less|wc|git (?:show|diff))\b/u.test(cmd)) return "read";
  if (/\b(?:systemctl|free|df|ps|uname|uptime|git status)\b|--version/u.test(cmd)) return "inspect";
  return "tool";
}

function publicSummary(item:CodexItem) {
  const parts = Array.isArray(item.summary) ? item.summary : [item.summary];
  return parts.map(part => typeof part === "string" ? part :
    part?.type === "summary_text" && typeof part.text === "string" ? part.text : "").filter(Boolean).join("\n\n").trim();
}

function classify(item:CodexItem, kind:Category):ActivityRow {
  const failed = ["failed","error","declined"].includes(String(item.status)) ||
    (typeof item.exitCode === "number" && item.exitCode !== 0);
  const active = !failed && ["running","inProgress","started","pending"].includes(String(item.status ?? item.lifecycleStatus));
  const label = failed ? categories[kind][0] + "有异常" : active ? "正在" + categories[kind][0] : categories[kind][1];
  return { id:item.id, kind, label, count:1, failed, active, text:"" };
}

export function turnActivity(turn:CodexTurn) {
  const rows:ActivityRow[] = [];
  const counts = new Map<Category, number>();
  const userItems:CodexItem[] = [], records:CodexItem[] = [], results:CodexItem[] = [];
  let latestNote:ActivityRow | undefined;
  let failedCount=0;
  let total=0;
  let finalAgentItem:CodexItem | null=null;
  for (const item of turn.items) {
    const type = item.type;
    if (hidden.has(type)) continue;
    if (type==="userMessage") { userItems.push(item); continue; }
    if (type==="agentMessage" && item.phase!=="commentary") {
      results.push(item);
      finalAgentItem=item;
      continue;
    }
    if (type==="reasoning" || type==="agentMessage") {
      // Only published summaries and explicit progress messages belong in the timeline.
      const text = type==="reasoning" ? publicSummary(item) : String(item.text ?? "").trim();
      if (text && latestNote?.text !== text) {
        latestNote={ id:item.id, kind:type==="reasoning"?"summary":"note", label:type==="reasoning"?"思考摘要":"进度说明",
          text, count:1, active:false, failed:false };
        rows.push(latestNote);
      }
      continue;
    }
    if (output.has(type)) {results.push(item);continue;}
    const kind=type==="commandExecution" ? commandKind(item) : (Object.hasOwn(toolKind,type)?toolKind[type]:"tool");
    const row=classify(item,kind);
    records.push(item);
    counts.set(kind,(counts.get(kind) ?? 0)+1);
    total++;
    if (row.failed) failedCount++;
    const prev=rows.at(-1);
    if(prev && prev.kind===kind && !row.failed && !prev.failed){
      prev.count++;
      prev.active=row.active;
      prev.label=row.label;
    } else {
      rows.push(row);
    }
  }
  const latest=rows.at(-1);
  const lastTool=latest && !latest.text ? latest : null;
  const stats=Array.from(counts,([kind,count])=>({kind,count,name:categories[kind][2]}));
  const hiddenCount=turn.detailState==="summary" ? Math.max(0,turn.hiddenItemCount ?? 0) : 0;
  return {userItems,results,records,finalAgentItem,rows,stats,total,hiddenCount,latestNote,lastTool,failedCount};
}
export type TurnActivity = ReturnType<typeof turnActivity>;

export function elapsedLabel(value:number) {
  const seconds=Math.max(0,Math.floor(value/1000));
  const mins=Math.floor(seconds/60);
  if (mins>=60) return Math.floor(mins/60)+" 小时 "+mins%60+" 分";
  return mins ? mins+" 分 "+seconds%60+" 秒" : seconds+" 秒";
}
