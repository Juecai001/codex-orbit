type TitleSnapshot = {
  name?: string | null;
  preview?: string | null;
  updatedAt?: number | null;
};

function normalize(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/gu, " ").trim();
}

function placeholder(value: string) {
  return !value || /^(new thread|new chat|新会话|新建会话|新建 Codex 会话|未命名会话)$/iu.test(value);
}

function fallback(name: string, previews: Array<string | null | undefined>) {
  const stem = name.replace(/(?:\.{3}|…)$/u, "").trim();
  return placeholder(name) || previews.some(value => {
    const preview = normalize(value);
    return !!preview && (name === preview ||
      (stem.length >= 40 && stem !== name && preview.startsWith(stem)));
  });
}

function timestamp(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return value < 1e12 ? value * 1000 : value;
}

/** Snapshots may be stale or carry a preview-derived placeholder, not a rename. */
export function mergeThreadTitle(current: TitleSnapshot, incoming: TitleSnapshot, explicitRename = false): string | null {
  const previous = normalize(current.name);
  const next = normalize(incoming.name);
  if (placeholder(next)) return placeholder(previous) ? null : previous;
  if (explicitRename) return next;
  if (placeholder(previous)) return next;
  const previews = [current.preview, incoming.preview];
  if (!fallback(previous, previews) && fallback(next, previews)) return previous;
  const oldTime = timestamp(current.updatedAt);
  const nextTime = timestamp(incoming.updatedAt);
  if (oldTime && nextTime && nextTime < oldTime) return previous;
  return next;
}
