<p align="center">
  <img src="static/icon-192.png" width="84" height="84" alt="Codex Orbit">
</p>

<h1 align="center">Codex Orbit · 中文对话工作台</h1>

<p align="center">为手机和桌面设计的 Codex WebUI 前端。让回复留在视线里，把命令收进时间线。</p>
<p align="center">Svelte 5 · SvelteKit · TypeScript · Tailwind CSS</p>

**这是一个独立的前端仓库**，从 [seo-rii/codex-webui](https://github.com/seo-rii/codex-webui/tree/2619d78c55c6095aa8b9a7a1412fd0c7abf5e564) 的界面衍生而来。它需要兼容的网关提供身份验证、会话、模型与 WebSocket 事件。这里不包含网关、模型服务或任何登录数据，也不是 OpenAI 官方客户端。

## 使用体验

- **手机与桌面**：小屏使用抽屉和底部面板，大屏保留侧栏与居中会话区。支持浅色、深色、跟随系统和减少动态效果。
- **模型控制**：在输入框直接调整模型、思考程度、上下文长度、快速模式和持续模式。实际可用选项以模型和网关为准。
- **紧凑对话**：时间戳贴近消息，按北京时间显示。支持附件、数学公式、代码高亮、复制与会话搜索。
- **拍照搜题**：点击输入框旁的相机，拍照、选图或粘贴截图。拖动四角时有局部放大镜，支持旋转和重选。可选「详细讲解」「只给提示」或「直接答案」，也可以补充题号或解法要求。
- **过程时间线**：折叠连续操作，展示网关提供的公开进度、摘要及结果。合并流式响应与历史详情时保留引导消息的顺序，避免重复显示同一条回复。
- **按需维护**：资源统计、永久删除和独立版 CLI 更新均为可选项，默认关闭。

拍照搜题需要支持图片输入的模型和兼容的附件接口。照片在浏览器内预览、裁剪，确认后只上传选区生成的 JPEG，不附带原文件名、EXIF 或聊天草稿。当前会话正在回复时，题目会进入队列。浏览器未开放相机权限时，可以直接选图。

## 本地开发

准备 Git、Node.js 22.18+ 和 pnpm 10。使用 Git 克隆，构建信息和测试会读取当前提交。

```sh
git clone https://github.com/Juecai001/codex-orbit.git
cd codex-orbit
pnpm install --frozen-lockfile
```

在本机另行启动兼容网关。假设网关监听 `127.0.0.1:4173`，且部署在根路径：

```sh
ORBIT_DEV_GATEWAY_PORT=4173 pnpm dev
```

打开 Vite 打印的本地地址。开发代理仅把 `/api/` 和 `/ws` 转到指定的本机端口；也可以在 `.env.local` 中配置。不指定端口时不会自动连接其他服务器。请使用独立的开发账号和数据目录，避免操作真实会话。

## 构建和部署

```sh
pnpm test
pnpm check
pnpm build
pnpm verify:static-build
```

产物在 `build/static/`，无需在本仓库编译 Rust。默认构建保留 `/__CODEX_WEBUI_BASE__` 占位符，供网关在响应时替换。将**目录内容**作为兼容网关的 `build/static/` 使用；先备份旧目录，并在测试实例验证登录、收发消息和刷新后的会话恢复。

若使用自己的同源反向代理，在构建时指定实际前缀，例如 `CODEX_WEBUI_BUILD_BASE_PATH=/chat pnpm build`（根路径用 `/`）。在该前缀下同时提供静态资源、`/api/` 和支持升级连接的 `/ws`。单独托管静态页面不具备对话能力。

## 可选部署配置

在构建前按需设置，示例见 [`.env.example`](.env.example)。**所有 `VITE_*` 值对浏览器可见**，请勿填入令牌、密码或私密路径。网关必须自行校验身份、角色和文件访问范围；前端开关不替代权限检查。

| 变量 | 启用条件 |
| --- | --- |
| `VITE_ORBIT_STORAGE=1` | 网关实现 `diagnostics/storage` 时显示磁盘占用。 |
| `VITE_ORBIT_RAM_FILE` | 指向网关管理员可读的内存采样文件，格式为一行 `Unix时间戳(秒) 已用字节 总字节`。超过 60 秒的样本不显示。采样服务由部署者提供。 |
| `VITE_ORBIT_DELETE=1` | 网关支持 `session/delete` 时启用永久删除，操作需再次确认。未开启时仍可归档。 |
| `VITE_ORBIT_CODEX_BIN` | 仅适用于支持 `codex update` 的 Linux 独立安装。须为以 `/bin/codex` 结尾的绝对路径，与网关配置及解析结果一致。依赖所有者终端接口、`flock`、`timeout` 和 `nice`。仅在空闲且所有者确认后执行。 |

不同版本的网关能力可能不同。接口约定见 [api.ts](src/lib/api.ts)、[ws-client.ts](src/lib/ws-client.ts) 和 [types.ts](src/lib/types.ts)。

## 许可

- **本项目新增的原创代码、图标和文档**使用 [0BSD](LICENSE)。可商用、修改、再发布，无需为这些原创贡献另行署名。
- **继承的上游代码和资源**沿用 [MIT](LICENSES/MIT.txt)。分发包含上游代码的完整项目或其实质部分时，应保留上游版权及许可声明。0BSD 不替代这些条款。
- 第三方依赖各自遵循原许可。请连同构建目录中的许可文件一起分发。

**English** · Codex Orbit is a mobile-first Simplified Chinese chat frontend for a compatible Codex WebUI gateway. This repository contains the client only. Original contributions are offered under 0BSD; upstream code retains its MIT notice.
