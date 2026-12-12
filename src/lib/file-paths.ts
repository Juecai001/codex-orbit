export function resolveDeliveryPath(value: string, cwd = ""): string | null {
  let path = value.trim().replace(/^<|>$/gu, "");
  if (!path) return null;
  if (path.startsWith("sandbox:/")) path = path.slice("sandbox:".length);
  if (/^[a-z][a-z0-9+.-]*:/iu.test(path) || path.startsWith("//") || /[\0\r\n]/u.test(path)) return null;
  try { path = decodeURIComponent(path); } catch { /* A literal percent can be part of a filename. */ }
  if (/[\0\r\n]/u.test(path) || path.startsWith("//")) return null;
  path = path.replace(/#L\d+(?:C\d+)?(?:-L?\d+(?:C\d+)?)?$/u, "");
  if (!path.startsWith("/")) {
    if (!cwd.startsWith("/")) return null;
    path = cwd.replace(/\/$/u, "") + "/" + path;
  }
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop(); else parts.push(part);
  }
  if (!parts.length || value.trim().endsWith("/")) return null;
  return "/" + parts.join("/");
}

export function extractDeliveryFiles(text: string, cwd = ""): string[] {
  const clean = text.replace(/```[\s\S]*?```/gu, "").replace(/~~~[\s\S]*?~~~/gu, "");
  const found = new Set<string>();
  const add = (raw: string, explicit = false) => {
    const path = resolveDeliveryPath(raw, cwd);
    // Explicit file links also include dotfiles and extensionless files, anywhere on the server.
    // Ordinary prose still requires an extension to avoid offering every mentioned directory.
    if (path && (explicit || /\.[^/]+$/u.test(path.split("/").at(-1) ?? "")) && found.size < 50) found.add(path);
  };
  // Explicit links and inline-code paths support spaces and Chinese filenames.
  for (const match of clean.matchAll(/\[[^\]]*\]\((<[^>]+>|[^)]+)\)/gu)) {
    const target = match[1].replace(/\s+["'][^"']*["']$/u, "").replace(/^<|>$/gu, "");
    if (/^(?:sandbox:)?\/|^\.\.?\//u.test(target)) add(target, true);
  }
  for (const match of clean.matchAll(/`([^`\n]+)`/gu)) {
    if (/^(?:sandbox:)?\/|^\.\.?\//u.test(match[1])) add(match[1], true);
  }
  // Remove link/code spans before detecting plain absolute paths to avoid partial duplicates.
  const plain = clean.replace(/\[[^\]]*\]\([^)]+\)/gu, "").replace(/`[^`\n]+`/gu, "");
  for (const match of plain.matchAll(/(?:^|[\s（(：:])((?:sandbox:)?\/(?!\/)[^\s`<>"'，。；、）)\]】]+)/gu)) {
    add(match[1].replace(/[.,;:!?]+$/u, ""));
  }
  return [...found];
}
