---
name: history-graph
description: Open the local Codex conversation graph in the right panel or its floating macOS window. Use for History Graph, 对话图谱, session 总览, and graph navigation requests.
---

Run `node <plugin-root>/launch.mjs` using the plugin root two directories above this file. Node.js 24+ and a signed-in Codex CLI are required. The launcher reuses the local server and reads CODEX_THREAD_ID. Use `--thread=<thread-id>` for a requested conversation, `--all` for the project overview, or `--demo` for explicitly requested samples.

For a requested floating window use `node <plugin-root>/launch.mjs --float`, optionally with `--all`. It opens a macOS panel with a menu bar control. The first build requires the Swift command-line tools. The shortcut ⌥⌘G toggles visibility while the helper is running and the shortcut is available.

For the docked graph, pass the printed URL to `mcp__codex_app__open_in_codex`, placement `right`, browser target. Reuse an already open graph tab when possible. Keep the local URL private. Do not open an external browser by default.

G toggles the session overview. Click a project to fold it, a session to expand its turns, or a turn to open its native chat. Right-click empty space for the floating window and navigation. The MCP App offers a global overview and a per-chat entrypoint where supported. The floating window can follow explicit graph navigation, not arbitrary clicks in the native Codex sidebar.

Right-click a turn and choose 钉在顶部 to pin it independently of favorites. Pins appear across active sessions in up to three rows. Press P to toggle them. Drag to reorder and use 定位原节点 to focus a turn in the graph without opening the native chat.

Related active chats share a tree. The 待追问 marker reopens a fork without new turns. Use 打开已有分支 if navigation is uncertain. Right-click empty space for 修复分支项目归属, preview the changes and confirm with the user before applying them.

Right-click a completed turn to fork at that exact boundary, then type in Codex. Clicking a turn only opens the containing conversation. Use 复制定位片段 and search in the native chat for the exact text. A file check on old turns never restores files and may report an unknown baseline. Never create branches, change history, or send prompts merely to open the graph.

When the user asks to stop or uninstall, run `node <plugin-root>/launch.mjs --stop` and `node <plugin-root>/launch.mjs --demo --stop` before removing the plugin. The menu bar helper has a separate 退出悬浮窗 command. Keep user data unless the user explicitly requests deletion.
