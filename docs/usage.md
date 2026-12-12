# Using the graph · 使用指南

[English home](../README.md) · [中文主页](../README.zh-CN.md) · [Installation](installation.md)

## First branch · 第一次分支

1. **Open the graph** in a local conversation by asking Codex to use `$history-graph`. Press G to see projects, then click a chat. 打开图谱，按 G 进入总览。项目按工作目录分组，单击项目名称可以折叠。单击会话可以展开问答。
2. **Find a turn** by hovering over the nodes. Right-click a completed turn and choose **从这里分支**. 悬停查看摘要。在已完成的问答节点上右键，选择“从这里分支”。
3. **Ask a follow-up in Codex**. The fork includes the chosen turn. It initially shares the existing nodes. A new node appears when the branch adds a turn. 分支包含所选轮次，之后的问答不会带入。插件不会代发问题。新分支有了独立问答才会在图上分开。
4. **Compare paths**. Use G to return to the overview. The floating panel can follow navigation initiated from the graph. It does not infer focus from background chat activity. 回到总览可以切换路径，悬浮窗能跟随图谱发起的会话导航，无法可靠感知原生侧栏的手动切换。

![Illustrated example · 分支追问示意](images/walkthrough.gif)

## Controls · 快捷操作

| Command | Result |
| --- | --- |
| G | Toggle the project overview · 切换总览 |
| Wheel or pinch · 滚轮或捏合 | Zoom out to sessions, zoom in over a session to expand it · 缩小看总览，指向会话放大进入 |
| Drag · 拖动 | Pan the graph · 平移 |
| Double-click empty space or 0 | Fit the graph · 双击空白处或按 0 适应画布 |
| + / − | Zoom · 缩放 |
| ↑ / ↓ and Enter | Move the selection and open it · 上下选择，回车打开 |
| ⌘K or right-click → 切换会话 | Search local chats and current turns · 查找会话、收藏、当前节点和归档 |
| Esc | Close a menu or cancel a pending reference · 关闭菜单或取消关联 |
| ⌥⌘G | Toggle the macOS panel while registered · 助手运行且快捷键可用时显隐 |

Give the graph focus before using keyboard shortcuts. When the host handles a shortcut, use the right-click menu. 快捷键冲突时，右键空白处可以使用相同操作。

## Node menu · 节点菜单

- **复制定位片段** copies a phrase from the selected question. Click the original chat and search with ⌘F. 单击节点只打开会话，不会精确滚动或切换下次提问的上下文。
- **查看文件变化** shows later edits and fingerprint coverage. Orange means a change was observed, gray means uncertain. 橙点代表发现变化，灰点代表无法确认。详见[检查范围](privacy.md)。
- **收藏节点 / 重命名节点 / 折叠后续** organize the graph. Titles and favorites persist locally. 节点改名不修改原始消息。折叠只影响当前视图。
- **关联到其他节点** creates a visual link. Cycles are rejected. 虚线关联不会引入其他分支的模型上下文，不能成环。
- **重命名会话 / 归档会话 / 恢复会话** update the real Codex conversation. 这些操作会修改真实会话。归档后可从切换会话中的“已归档”找到它。

## macOS panel · 悬浮窗

Right-click the blank canvas and choose **在悬浮窗打开**. Move the panel by its title strip and resize by its edges. Its menu offers **始终置顶** (always on top), **贴近窗口时吸附** (snap near accessible window edges) and **仅在 Codex 前台显示** (show while Codex or the panel is active).

右键空白处选择“在悬浮窗打开”。拖动标题栏改变位置，拖边缘改变大小。关闭按钮只隐藏窗口，菜单栏图标可以唤回。退出助手请右键选择“退出悬浮窗”。退出悬浮窗不会关闭仍在使用的图谱服务。

## Limits · 边界

The graph shows up to 4,000 turns per conversation and 24 related chats in one family. When a historical branch point is unknown, the path may appear separately. 单个会话最多加载 4,000 轮，同一会话家族最多 24 条会话。无法确认旧分支来源时保留独立路径。总览分页读取会话，归档默认隐藏。
