import { browser } from "$app/environment";
import { get, writable } from "svelte/store";

import { getLocale, getTextDirection, setLocale, overwriteGetLocale, type Locale } from "$lib/paraglide/runtime.js";

export const localeSignal = writable(0);
overwriteGetLocale(() => "zh-Hans");
export const activeLocale = writable<Locale>("zh-Hans");

export const localeOptions = [
  { value: "zh-Hans", label: "简体中文" }
] as const satisfies ReadonlyArray<{ value: Locale; label: string }>;

function applyLocaleToDocument(locale: Locale) {
  if (!browser) {
    return;
  }

  document.documentElement.lang = locale;
  document.documentElement.dir = getTextDirection(locale);
}

export function syncLocale(locale?: string | null) {
  const nextLocale = "zh-Hans" as Locale;
  activeLocale.set(nextLocale);
  applyLocaleToDocument(nextLocale);
  localeSignal.update((value) => value + 1);
}

export function getClientLocale() {
  return get(activeLocale);
}

export function updateLocale(locale: Locale) {
  void setLocale("zh-Hans", { reload: false });
  syncLocale(locale);
}

/** Translate display-only status values; never change protocol values. */
export function translateStatus(value: string | null | undefined): string {
  if (!value) return "—";
  const labels: Record<string, string> = {
    idle: "空闲", running: "运行中", starting: "启动中", completed: "已完成",
    complete: "已完成", failed: "失败", error: "错误", stopped: "已停止",
    interrupted: "已中断", pending: "待处理", queued: "排队中", paused: "已暂停",
    inProgress: "进行中", in_progress: "进行中", waiting: "等待中",
    connected: "已连接", connecting: "连接中", disconnected: "已断开", ready: "就绪",
    active: "活动中", archived: "已归档", cancelled: "已取消", canceled: "已取消",
    clean: "无更改", modified: "已修改", added: "已添加", deleted: "已删除",
    renamed: "已重命名", copied: "已复制", untracked: "未跟踪", unchanged: "未更改",
    success: "成功", done: "已完成", open: "开放中", closed: "已关闭", merged: "已合并"
  };
  return labels[value] ?? value;
}
