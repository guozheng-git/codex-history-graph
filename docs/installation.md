# Installation · 安装与卸载

[English home](../README.md) · [中文主页](../README.zh-CN.md) · [使用指南](usage.md)

## Requirements · 环境检查

```sh
git --version
node --version
codex --version
codex plugin add --help
```

Use Node.js 24+ and a recent Codex CLI. Sign in to the account whose local conversations you want to see. The macOS build was tested with Node 24.22.3 and Codex CLI 0.177.1. The UI uses Simplified Chinese. The native opener and floating window target macOS. Linux CI exercises the Node code only.

使用 Node.js 24 或更新版本，并确认终端能直接找到 Git、Node.js 和 Codex CLI。使用真实会话时，请在桌面端和 CLI 登录同一账户。只想看演示可使用 Node.js 运行下方演示命令。macOS 悬浮窗需要在终端运行 `xcode-select -p` 能找到开发工具。缺少时用 `xcode-select --install` 安装。

## GitHub

Replace `OWNER` with the repository owner. For the exact release, keep `--ref v0.3.1` after the tag has been published. Omit it to track the default branch.

把 `OWNER` 改为实际仓库所有者。以下命令适用于已发布 v0.3.1 标签的仓库。若希望跟随默认分支，去掉 `--ref v0.3.1`。与下面 ZIP 方式二选一。

```sh
codex plugin marketplace add OWNER/codex-history-graph --ref v0.3.1
codex plugin add codex-history-graph@history-graph
codex plugin list --marketplace history-graph --json
```

<a id="zip"></a>
## ZIP

Extract the entire archive, including the hidden `.agents` directory. Keep the extracted folder in a stable location. In Terminal, change to the directory containing this repository's README, then run the commands below. The working directory matters.

解压完整压缩包，保留隐藏的 `.agents` 目录，将解压目录放到长期保留的位置。终端进入包含 README 的仓库根目录，运行以下命令。请勿只复制插件子目录。

```sh
codex plugin marketplace add "$PWD"
codex plugin add codex-history-graph@history-graph
codex plugin list --marketplace history-graph --json
```

## First launch · 首次打开

Check that the plugin is installed and enabled. Restart the desktop app, open a local conversation, and ask it to use `$history-graph` to open the graph on the right. The launcher prints a private loopback URL. Only open it on your own computer.

确认列表里出现 `installed: true` 与 `enabled: true`。重启桌面端，在本地聊天输入“请用 $history-graph 在右侧打开对话图谱”。原生入口的显示位置取决于客户端。也可以在仓库根目录直接运行以下命令之一。

| Goal · 用途 | Command · 命令 |
| --- | --- |
| Sample data · 演示 | `node plugins/codex-history-graph/launch.mjs --demo` |
| All sessions · 总览 | `node plugins/codex-history-graph/launch.mjs --all` |
| Floating window · 悬浮窗 | `node plugins/codex-history-graph/launch.mjs --float` |
| Specific chat · 指定会话 | `node plugins/codex-history-graph/launch.mjs --thread=THREAD_ID` |

## Updating · 更新

Quit the floating helper and stop the service first. For a Git marketplace following the default branch, refresh it and install the updated plugin. For ZIP installations, replace the extracted source in the same location and run the install command again. A pinned tag stays pinned. To change tags, remove the old registration as shown below, then register the desired tag.

先退出悬浮窗并停止服务。跟随默认分支安装的用户可更新市场并重新安装。用 ZIP 的用户可在原位置替换解压后的源目录，再执行安装命令。指定标签安装的用户要切换版本时，先按下方步骤移除旧注册，再用新标签安装。

```sh
codex plugin marketplace upgrade history-graph
codex plugin add codex-history-graph@history-graph
```

## Stopping and uninstalling · 停止与卸载

Right-click the menu bar icon and choose **退出悬浮窗**. Ask the installed skill to stop both listeners before removal, or run the first two commands from a checkout. The last two commands remove the plugin and its marketplace. Local user data is retained.

右键菜单栏图标，选择“退出悬浮窗”。卸载前让技能停止真实与演示服务，或在仓库根目录执行前两条命令。后两条命令移除插件与市场。用户数据保留，清理说明见[隐私文档](privacy.md)。

```sh
node plugins/codex-history-graph/launch.mjs --stop
node plugins/codex-history-graph/launch.mjs --demo --stop
codex plugin remove codex-history-graph@history-graph
codex plugin marketplace remove history-graph
```

## Troubleshooting · 排查问题

- **No sessions / 没有会话** — Check the CLI account and local host. Archived conversations have a separate picker. 核对 CLI 账户、本机工作目录和归档列表。
- **Command not found / 找不到命令** — The process launching the plugin needs Node and Codex on PATH. Set `CODEX_BIN` to the CLI executable if needed. 桌面端与终端的 PATH 可能不同，修改后重启客户端。
- **Link expired / 链接失效** — Reopen from the skill to get a new authenticated URL. 重新打开图谱，旧地址不会跨服务重启保持有效。
- **No floating panel / 悬浮窗未启动** — Check Swift and codesign on macOS. The first build takes longer. 首次编译可能需要一分钟，可先使用右侧面板。
- **Restricted environments / 受限环境** — Local listeners, subprocesses and desktop integration depend on host permissions. Follow the host's prompts. 插件不会修改沙箱设置。

[Codex plugin packaging](https://developers.openai.com/plugins/build/plugins) · [Desktop-only plugins](https://developers.openai.com/plugins/deploy/desktop-only)
