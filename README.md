<p align="center">
  <img src="static/icon-192.png" width="84" height="84" alt="Codex Orbit">
</p>

<h1 align="center">Codex Orbit</h1>

<p align="center"><strong>Linux 服务器上的 Codex CLI 中文 Web 面板</strong></p>
<p align="center">用手机或电脑浏览器远程操作 Codex，写代码、修 Bug、切换模型、管理会话、查看任务进度。</p>

Codex CLI 在你的 Linux 服务器上运行，网页是操作面板。你可以在电脑上发起编程任务，出门后用手机查看进度、补充要求、检查结果。

**使用前提**：在 Linux 服务器上配置好 Codex CLI 和兼容的 [Codex WebUI 网关](https://github.com/seo-rii/codex-webui)。本仓库仅提供前端，不包含网关或模型服务，非 OpenAI 官方客户端。

## 能做什么

- **远程编程**：告诉 Codex 要改什么，或粘贴报错让它排查。它在服务器的项目目录里工作，你可以在网页里查看进度和结果。
- **跨设备继续对话**：手机和电脑连接同一网关、使用同一账号，就能查找历史会话、继续追问，或在任务进行时补充要求。
- **查看服务器状态**：配置对应接口后，可以查看 Linux 服务器的内存和磁盘占用。所有者还可在空闲时确认更新独立安装的 Codex CLI。
- **拍照解题**：拍下试卷、选择图片或粘贴截图，拖动四角框选一道题。可以选「详细讲解」「只给提示」或「直接答案」，也可以指定“只讲第 2 问”。

## 界面与设置

- **手机与桌面**：小屏使用抽屉和底部面板，大屏保留侧栏与居中会话区。支持浅色、深色、跟随系统和减少动态效果。
- **模型控制**：在输入框直接调整模型、思考程度、上下文长度、快速模式和持续模式。实际可用选项以模型和网关为准。
- **紧凑对话**：时间戳贴近消息，按北京时间显示。支持附件、数学公式、代码高亮、复制与会话搜索。
- **过程时间线**：折叠连续操作，展示网关提供的公开进度、摘要及结果。合并流式响应与历史详情时保留引导消息的顺序，避免重复显示同一条回复。
- **按需维护**：资源统计、永久删除和独立版 CLI 更新均为可选项，默认关闭。

## 拍照搜题

点击输入框旁的相机，选择照片后可旋转图片、拖动四角框题。拖动时会出现放大镜，方便对准公式和题号。确认后点击「发送解题」；如果当前会话正在回复，则选择「加入解题队列」。

照片在浏览器内预览、裁剪，确认后只上传选区生成的 JPEG，不附带原文件名、EXIF 或聊天草稿。此功能需要支持图片输入的模型和兼容的附件接口。

## 本地开发

前端使用 Svelte 5、SvelteKit、TypeScript 和 Tailwind CSS。准备 Git、Node.js 22.18+ 和 pnpm 10。使用 Git 克隆，构建信息和测试会读取当前提交。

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

## 来源与许可

本项目基于 [seo-rii/codex-webui 的前端](https://github.com/seo-rii/codex-webui/tree/2619d78c55c6095aa8b9a7a1412fd0c7abf5e564) 开发。

- **本项目新增的原创代码、图标和文档**使用 [0BSD](LICENSE)。可商用、修改、再发布，无需为这些原创贡献另行署名。
- **继承的上游代码和资源**沿用 [MIT](LICENSES/MIT.txt)。分发包含上游代码的完整项目或其实质部分时，应保留上游版权及许可声明。0BSD 不替代这些条款。
- 第三方依赖各自遵循原许可。请连同构建目录中的许可文件一起分发。

**English** · Codex Orbit is a Simplified Chinese web panel for Codex CLI running on a Linux server. Start coding tasks, manage sessions and check progress from a phone or desktop browser. This frontend requires a compatible Codex WebUI gateway. Original contributions are offered under 0BSD; upstream code retains its MIT notice.
