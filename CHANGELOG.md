# Changelog

## 0.5.2

- Fix sessions remaining in an old project after a move in Codex. The graph checks thread metadata even when the list and timestamp are unchanged.
- Keep overview, search and pinned-node context aligned. Discard file-check indicators tied to the old workspace. No layout or native project changes.

## 0.5.1

- Pin turns across active chats independently of favorites. The top area disappears when empty and scrolls separately after at most three rows.
- Drag to reorder, hover for context and click to revisit a turn. Use P to toggle visibility. The order and visibility survive restarts.

## 0.5.0

- Keep related active conversations in one tree. Show pending forks, highlight the selected path and retain the viewport and manual folds when switching branches.
- Verify the parent and turn boundary after a fork. Reopen the same chat if the desktop cannot confirm navigation.
- Carry project assignments to new forks. Preview and confirm repairs for unassigned older branches.
- Resolve missing parent IDs from thread details, remove the 24-chat cap and reuse unchanged turn summaries during refresh.

## 0.4.0

- Show Codex project names in the overview and picker. Resolve older sessions by matching their working directory to the most specific project root.
- Search project names, paths, session names and saved node titles across sessions with ⌘K or Ctrl+K. Select a matching title to focus its turn in the graph.

## 0.3.1

- Install from a Git marketplace or an extracted folder. The installed package contains all runtime files and has no dependency on the developer checkout.
- Keep metadata, private URLs and generated macOS files outside the plugin. Start on an available loopback port, reuse a running listener, and stop it with `--stop`.
- Include English and Chinese guides, illustrated sample sessions and a reproducible clean-profile installation test.

## 0.3.0

- Group sessions by working directory and switch between an overview and individual conversation graphs.
- Add an optional macOS floating window and MCP App entrypoint declarations.

## 0.2.0

- Move navigation to a minimal graph and keep follow-up prompts in the Codex composer.
