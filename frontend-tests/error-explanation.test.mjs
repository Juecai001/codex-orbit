import assert from "node:assert/strict";
import test from "node:test";
import { explainUiError } from "../src/lib/error-explanation.ts";

test("JSON envelopes are explained in Chinese while retaining the literal diagnostic", () => {
  const raw = '{"error":"Authentication required."}';
  const result = explainUiError(new Error(raw));
  assert.equal(result.summary, "登录状态已失效");
  assert.match(result.action, /重新登录/);
  assert.equal(result.details, raw);
});
test("connection and timeout guidance does not encourage duplicate task submissions", () => {
  for (const raw of ["Failed to fetch", "WebSocket connection closed", "request timed out", "502 Bad Gateway"]) {
    const result = explainUiError(raw);
    assert.match(result.summary, /连接|超时/);
    assert.match(result.action, /仍在.*运行/);
    assert.equal(result.tone, "warning");
  }
});
test("file errors distinguish missing files, folders, size limits and permissions", () => {
  for (const [message, summary] of [
    ["The selected path is not a file.", /文件夹/],
    ["The selected file does not exist.", /不存在/],
    ["The selected file is too large to download.", /大小上限/],
    ["Permission denied (os error 13)", /权限/],
    ["This file is blocked by the sensitive file policy.", /预览或编辑/]
  ]) assert.match(explainUiError(message).summary, summary);
});
test("rate limits retain localized retry times and context limits explain compression", () => {
  assert.match(explainUiError("已达到使用量限制。可从 18:30 起再次发送消息。").action, /18:30/);
  assert.match(explainUiError({ code: "CONTEXT_WINDOW_EXCEEDED" }).action, /压缩对话/);
});
test("unrecognized errors and circular values never become opaque headings", () => {
  const circular = {}; circular.error = circular;
  for (const value of [undefined, null, "strange_internal_failure", { error: { message: "odd failure" } }, circular]) {
    assert.equal(explainUiError(value).summary, "这次操作没有完成");
  }
  assert.equal(explainUiError("请输入文件的完整路径。").summary, "请输入文件的完整路径。");
});
