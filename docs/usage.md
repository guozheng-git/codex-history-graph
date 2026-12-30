# Using the graph · 使用指南

[中文主页](../README.md) · [English](../README.en.md) · [Installation](installation.md)

## First branch · 第一次分支

1. **Open the graph** in a local conversation by asking Codex to use `$history-graph`. Press G to see projects, then click a chat. 打开图谱，按 G 进入总览。会话按所属项目或工作目录分组，单击项目名称可以折叠。单击会话可以展开问答。
2. **Find a turn** by hovering over the nodes. Right-click a completed turn and choose **从这里分支**. 悬停查看摘要。在已完成的问答节点上右键，选择“从这里分支”。
3. **Ask a follow-up in Codex**. The fork includes the chosen turn. It initially shares the existing nodes. A new node appears when the branch adds a turn. 分支包含所选轮次，之后的问答不会带入。插件不会代发问题。首次追问前，点击空心的“待追问”节点可重开新分支。
4. **Compare paths**. Use G to return to the overview. The floating panel can follow navigation initiated from the graph. It does not infer focus from background chat activity. 回到总览可以切换路径，悬浮窗能跟随图谱发起的会话导航，无法可靠感知原生侧栏的手动切换。

![Illustrated example · 分支追问示意](images/walkthrough.gif)

## Moving a chat · 移动会话

After moving a chat in Codex, return to the graph or right-click the empty canvas and choose **刷新图谱**. While visible and idle, the graph also checks locations about once a minute. It keeps each chat’s pins, labels and branch links. If several projects share a root and no assignment is available, the graph groups by directory.

在 Codex 里移动会话后，切回图谱即可核对归属，也可以右键画布空白处选择**刷新图谱**。图谱可见且空闲时约每分钟复核一次。钉住、收藏、自定义标题及分支关系都会保留。多个项目共享同一路径且没有明确项目 ID 时，图谱按目录分组。正常同步无需使用“修复分支项目归属”。

## Controls · 快捷操作

| Command | Result |
| --- | --- |
| P | Toggle pinned turns · 显示或收起钉住区 |
| G | Toggle the project overview · 切换总览 |
| Wheel or pinch · 滚轮或捏合 | Zoom the tree. Use G for the overview · 多分支缩小仍保留整棵树，按 G 看总览 |
| Drag · 拖动 | Pan the graph · 平移 |
| Double-click empty space or 0 | Fit the graph · 双击空白处或按 0 适应画布 |
| + / − | Zoom · 缩放 |
| ↑ / ↓ and Enter | Move the selection and open it · 上下选择，回车打开 |
| ⌘K or right-click → 切换会话 | Search local chats and current turns · 查找会话、收藏、当前节点和归档 |
| Esc | Close a menu or cancel a pending reference · 关闭菜单或取消关联 |
| ⌥⌘G | Toggle the macOS panel while registered · 助手运行且快捷键可用时显隐 |

Give the graph focus before using keyboard shortcuts. When the host handles a shortcut, use the right-click menu. 快捷键冲突时，右键空白处可以使用相同操作。

## Pins · 钉住区

- Right-click a turn and select **钉在顶部**. Drag pins to reorder or choose **向前移 / 向后移**. 右键问答节点选择“钉在顶部”，拖动或用右键菜单调整顺序。钉住区随窗口宽度排列，最多三行，过矮的窗口自动减少行数。
- Click to locate the turn and request its chat in Codex. **定位原节点** only focuses the graph. 单击会请求打开原生会话。只想在图上定位时，右键选择“定位原节点”。悬停查看所属项目、会话和问答摘要。
- **重命名节点** updates the same local label in both places. **取消钉住** keeps the favorite. 右键重命名同步更新原节点标题。收藏和钉住互不影响。归档会话的钉住节点暂时隐藏，恢复会话后重新显示。
- **P** or the canvas menu toggles visibility. Adding a pin reveals the shelf. 按 P 或右键空白处可收起和展开。添加新的钉住节点会自动展开。顺序和显隐状态保存在本机。

## Node menu · 节点菜单

- **复制定位片段** copies a phrase from the selected question. Click the original chat and search with ⌘F. 单击节点只打开会话，不会精确滚动或切换下次提问的上下文。
- **查看文件变化** shows later edits and fingerprint coverage. Orange means a change was observed, gray means uncertain. 橙点代表发现变化，灰点代表无法确认。详见[检查范围](privacy.md)。
- **收藏节点 / 重命名节点 / 折叠后续** organize the graph. Titles and favorites persist locally. 节点改名不修改原始消息。折叠只影响当前视图。
- **关联到其他节点** creates a visual link. Cycles are rejected. 虚线关联不会引入其他分支的模型上下文，不能成环。
- **重命名会话 / 归档会话 / 恢复会话** update the real Codex conversation. 这些操作会修改真实会话。归档后可从切换会话中的“已归档”找到它。

## macOS panel · 悬浮窗

Right-click the blank canvas and choose **在悬浮窗打开**. Move the panel by its title strip and resize by its edges. Its menu offers **始终置顶** (always on top), **贴近窗口时吸附** (snap near accessible window edges) and **仅在 Codex 前台显示** (show while Codex or the panel is active).

右键空白处选择“在悬浮窗打开”。拖动标题栏改变位置，拖边缘改变大小。关闭按钮只隐藏窗口，菜单栏图标可以唤回。退出助手请右键选择“退出悬浮窗”。退出悬浮窗不会关闭仍在使用的图谱服务。

## Branches · 分支与项目修复

- Related active chats share one tree. The highlighted path follows your selection. Zoom, pan and folds are kept per tree while the panel stays open. Press **0** to fit the entire tree. 同源活动会话共用一棵树，选中路径高亮。当前窗口保留每棵树的缩放、位置和折叠状态，按 **0** 查看全树。
- **打开已有分支** reopens the same ID. An accepted navigation request does not prove the desktop has switched chats. **重新核验** checks the saved fork without creating another. 若跳转后仍看到原会话，点“打开已有分支”。核验失败后可重试，不会新建分支。
- New forks use the parent project when available. If both chats share the same directory and it exactly matches a unique project root, that project can fill a missing assignment. Existing forks need explicit confirmation via **修复分支项目归属** on the blank canvas. The preview expires in five minutes. 新分支沿用原项目。旧会话缺少项目 ID 时，仅接受父子目录相同且精确匹配唯一项目根目录的情况。右键空白处预览旧分支，勾选要修改的分支，五分钟内确认。已分配的项目会保留。

## Limits · 边界

The graph shows up to 4,000 turns per conversation. When a historical branch point is unknown, the path may appear separately. 单个会话最多加载 4,000 轮。无法确认旧分支来源时保留独立路径。总览分页读取会话，归档默认隐藏。
