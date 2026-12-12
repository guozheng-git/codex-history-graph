# Codex History Graph · 对话图谱

简体中文 · [English](README.en.md) · [安装与卸载](docs/installation.md) · [使用指南](docs/usage.md) · [隐私说明](docs/privacy.md) · [版本记录](CHANGELOG.md)

在 Codex 聊天旁边查看对话脉络。每轮问答一个节点，找到想继续的那一轮，从这里分支，再回到 Codex 原生输入框追问。

![主界面示意图，笔记搜索的前缀匹配和模糊匹配分成两条路径](docs/images/main.png)

*图示和动图均使用虚构的笔记应用演示，实际界面随客户端版本和窗口宽度变化。*

## 安装

准备 macOS、Git、Node.js **24 或更新版本**、已登录的 Codex 桌面端与支持插件命令的 Codex CLI。悬浮窗还需要 Xcode 命令行工具。无需安装 npm 依赖。

在终端依次执行以下两条命令。

```sh
codex plugin marketplace add guozheng-git/codex-history-graph
codex plugin add codex-history-graph@history-graph
```

重启桌面端，在本地聊天输入 **“请用 $history-graph 在右侧打开对话图谱。”** 即使客户端没有显示 MCP 入口，也可通过技能打开。下载了 ZIP 的用户请看[本地安装方法](docs/installation.md#zip)。

想先用演示数据体验，可以在解压后的仓库根目录运行以下第一条命令，打开终端打印的完整本地链接。体验完后再运行第二条命令关闭演示服务。请勿分享链接。

```sh
node plugins/codex-history-graph/launch.mjs --demo
node plugins/codex-history-graph/launch.mjs --demo --stop
```

## 第一次分支

按 **G** 查看所有会话。点击一个会话展开问答，右键点击已完成的节点，选择 **从这里分支**。在新会话的原生输入框中追问。分支产生新的问答后，图上就会出现新的节点。

在总览或任一会话中按 **⌘K**，可以跨会话查找右键重命名过的节点。选中结果会在图谱中定位到那一轮，并打开所属的活动会话。提问和回答摘要只在当前图谱内搜索。

![动图演示从项目总览进入笔记搜索会话，在建立标题索引后分支，尝试模糊匹配](docs/images/walkthrough.gif)

| 想做什么 | 如何操作 |
| --- | --- |
| 切换总览和对话 | 按 G |
| 缩放、平移、适应画布 | 滚轮或双指捏合、拖动、双击空白处 |
| 打开节点所属的会话 | 单击问答节点 |
| 查找该轮原文 | 右键复制定位片段，在聊天区按 ⌘F 粘贴 |
| 搜索项目名、路径、会话名或自定义节点标题 | ⌘K 或 Ctrl+K |
| 查看归档 | 右键空白处，选择“切换会话” |
| 收藏、重命名、折叠、关联 | 右键问答节点 |

## 悬浮窗

在画布空白处右键选择 **在悬浮窗打开**。首次启动会在本机编译。悬浮窗默认置顶，记住位置和大小。助手运行时，点击菜单栏图标即可显示或收起；快捷键注册成功后也可按 **⌥⌘G**。

![悬浮窗示意图，窄窗口用缩进表示分支](docs/images/floating.png)

## 数据和限制

- 单击节点可以打开所属会话。精确定位仍需查找原文。图谱不能可靠感知你在原生侧栏里手动切换会话。
- 分支、会话改名、归档和恢复会写入真实 Codex 历史。节点名称、收藏和虚线关联保存在本机。关联不会合并模型上下文。
- 选回旧节点时，插件检查后续文件变更记录与可用指纹。缺少基线就提示无法确认，不做回退。
- 总览覆盖本机当前账户可见的会话，按 Codex 项目名称分组。缺少项目 ID 时按最具体的项目根目录匹配，无法确定时按工作目录分组。已归档会话单独查看。详见[数据目录和隐私说明](docs/privacy.md)。

## 开发

```sh
node --test test/*.test.mjs
node scripts/verify-install.mjs
```

安装验证使用临时用户目录和本地 Git 镜像。详见[发布与复验](docs/releasing.md)。

独立社区项目，采用 [MIT 协议](LICENSE)。
