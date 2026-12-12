export type ErrorExplanation = {
  summary: string;
  action: string;
  details: string;
  tone: "warning" | "error";
};

// Keep the original diagnostic available, but never use a JSON envelope as the heading.
function errorText(value: unknown, depth = 0): string {
  if (depth > 6 || value == null) return "";
  if (value instanceof Error) return errorText(value.message, depth + 1);
  if (typeof value === "string") {
    const text = value.trim();
    if (text.startsWith("{")) {
      try { return errorText(JSON.parse(text), depth + 1) || text; } catch { /* Plain diagnostic. */ }
    }
    return text;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    return [record.code, record.status, record.message, record.error, record.detail, record.appServerError]
      .map((entry) => errorText(entry, depth + 1)).filter(Boolean).join(" · ");
  }
  return String(value);
}

export function explainUiError(value: unknown): ErrorExplanation {
  const text = errorText(value);
  let details = text;
  if (value instanceof Error) details = value.message.trim();
  else if (typeof value === "string") details = value.trim();
  else {
    try { details = JSON.stringify(value, null, 2) || text; } catch { /* Circular diagnostics. */ }
  }
  const result = (summary: string, action: string, tone: ErrorExplanation["tone"] = "warning"): ErrorExplanation =>
    ({ summary, action, details, tone });

  if (/authentication required|unauthenticated|unauthorized|not logged in|login required|session expired|\b401\b|登录已过期/iu.test(text))
    return result("登录状态已失效", "请刷新页面并重新登录，再继续刚才的操作。");
  if (/usage.?limit|rate.?limit|quota|too many requests|\b429\b|使用量限制|配额/iu.test(text)) {
    const retry = text.match(/可从[^。]+[。]?/u)?.[0];
    return result("当前账号的使用额度或请求频率已达上限", retry || "请稍等后再试，或在账号设置中查看额度。连续重试不会加快恢复。");
  }
  if (/context.?window|context.?length|too many tokens|上下文.*(?:超|满)/iu.test(text))
    return result("这段对话太长，已达到模型的上下文容量", "请压缩对话，或新建对话并附上需要保留的摘要。");
  if (/forbidden.?role|requires? an? admin|admin role|permission denied|access denied|\bEACCES\b|\bEPERM\b|\b403\b/iu.test(text))
    return result("当前操作缺少所需权限", "请确认使用的是管理员账号；下载文件时还需要服务器进程具有读取该文件的权限。");
  if (/sensitive file|outside.*(?:roots|范围)|editable inside|受保护/iu.test(text))
    return result("该文件的预览或编辑受到限制", "管理员可以在“交付文件”中输入完整路径下载；下载权限与编辑权限分别管理。");
  if (/too large.*download|\b413\b|超过 256 MiB/iu.test(text))
    return result("文件超过单次下载的大小上限", "单个文件最多 256 MiB，请压缩或拆分后下载。");
  if (/not a file|这是文件夹/iu.test(text))
    return result("选择的是文件夹，不是文件", "请先打包为 ZIP 等压缩文件，再下载压缩文件。");
  if (/binary|not valid UTF-8|too large to preview/iu.test(text))
    return result("这个文件不适合直接显示为文本", "请点击下载按钮，在本地使用对应的软件打开。");
  if (/SESSION_NOT_FOUND|thread not found|session not found|no rollout found|会话不存在/iu.test(text))
    return result("这段会话暂时没有加载成功", "请刷新会话列表后重试；若会话已删除，请新建对话。");
  if (/not exist|not found|\bENOENT\b|\b404\b|文件尚未生成/iu.test(text))
    return result("所选文件或内容不存在", "请检查完整路径，确认文件已经生成，且未被移动或删除。");
  if (/queue.*dispatch|already.*(?:running|progress|dispatch)|active turn|busy|\b409\b/iu.test(text))
    return result("当前操作与正在执行的任务冲突", "请等待当前任务结束，或先停止任务后再试。");
  if (/timeout|timed out|\b408\b|\b504\b|超时/iu.test(text))
    return result("服务器响应时间较长，这次请求已超时", "任务可能仍在服务器上运行。请先查看对话进度，再决定是否重试，以免重复提交。");
  if (/fetch failed|failed to fetch|network.?error|load failed|websocket|connection.*(?:closed|lost|reset|refused)|disconnected|stream.*(?:disconnect|closed)|\bECONN\w*\b|\b502\b|\b503\b/iu.test(text))
    return result("与服务器的连接暂时中断", "请检查网络并等待自动重连；仍未恢复时刷新页面。服务器上的任务可能仍在运行。");
  if (/\b500\b|internal server|internal error|panic/iu.test(text))
    return result("服务器处理这次操作时发生错误", "请稍后重试；若反复出现，可展开原始错误并发给助手排查。", "error");
  if (/invalid.*(?:json|response)|unexpected token|syntaxerror|method not found|unknown method|unsupported/iu.test(text))
    return result("网页与服务器的数据或功能暂时不兼容", "请先刷新页面；若仍出现，请展开原始错误并发给助手排查。");
  // Already-readable Chinese messages remain intact, including specific recovery times.
  if (/[\u3400-\u9fff]/u.test(text) && !/[{}]|\b(?:Error|Exception|failed|error|undefined|null)\b/u.test(text))
    return { summary: text, action: "", details: "", tone: "warning" };
  return result("这次操作没有完成", "请检查当前页面状态后重试；若反复出现，可展开原始错误并发给助手排查。");
}
