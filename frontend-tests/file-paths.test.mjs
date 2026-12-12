import assert from "node:assert/strict";
import test from "node:test";
import { extractDeliveryFiles, resolveDeliveryPath } from "../src/lib/file-paths.ts";

test("explicit links support any server directory, dotfiles and extensionless files", () => {
  const text = "[系统文件](/etc/hosts) [配置](/srv/app/.env) `/var/log/app.log` [附件](sandbox:/tmp/中文%20报告.pdf)";
  assert.deepEqual(extractDeliveryFiles(text), ["/etc/hosts", "/srv/app/.env", "/tmp/中文 报告.pdf", "/var/log/app.log"]);
});
test("relative paths resolve against the active conversation directory", () => {
  assert.equal(resolveDeliveryPath("./report.pdf"), null);
  assert.deepEqual(extractDeliveryFiles("[附件](./report.pdf)"), []);
  assert.equal(resolveDeliveryPath("../report.pdf", "/srv/project"), "/srv/report.pdf");
  assert.equal(resolveDeliveryPath("/etc/hosts"), "/etc/hosts");
  assert.equal(resolveDeliveryPath("sandbox:/tmp/a.pdf#L10"), "/tmp/a.pdf");
});
test("web URLs, executable URLs, control characters, roots and directories are excluded", () => {
  for (const path of ["https://example.test/a.pdf", "javascript:alert(1)", "//host/a.pdf", "/tmp/", "/", "/tmp/a%00.pdf", "/tmp/a\n.pdf"])
    assert.equal(resolveDeliveryPath(path), null);
  assert.deepEqual(extractDeliveryFiles("[网页](https://example.test/a.pdf) `/tmp/`"), []);
});
test("paths in code blocks are excluded and explicit links are not partially duplicated", () => {
  const text = "```sh\ncat /tmp/private.txt\n```\n[报告](</srv/中文 报告.pdf>) /var/report.txt";
  assert.deepEqual(extractDeliveryFiles(text), ["/srv/中文 报告.pdf", "/var/report.txt"]);
});
