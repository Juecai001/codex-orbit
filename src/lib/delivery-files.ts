import { api } from "$lib/api";

export { resolveDeliveryPath, extractDeliveryFiles } from "./file-paths";

export async function downloadDeliveryFile(path: string) {
  try {
    const { blob } = await api.downloadEditableFile(path);
    const name = path.split("/").at(-1) || "download";
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    // Use the known path basename, preserving Chinese filenames regardless of header encoding.
    anchor.download = name;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return { name, size: blob.size };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/not exist|not found|404/iu.test(message)) throw new Error("文件尚未生成、已移动或已删除，请确认完整路径。");
    if (/too large|413/iu.test(message)) throw new Error("超过网关的文件大小限制，请拆分后下载。");
    if (/not a file/iu.test(message)) throw new Error("这是文件夹，请先打包成 ZIP 等文件后下载。");
    if (/permission denied|403|requires an admin/iu.test(message)) throw new Error("下载需要管理员登录，且服务器进程需要具有该文件的读取权限。");
    if (/authentication|401/iu.test(message)) throw new Error("登录已过期，请重新登录网页后下载。");
    throw new Error("下载失败：" + message);
  }
}
