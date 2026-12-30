# Privacy and storage · 隐私和存储

## What is read · 读取范围

History Graph uses the local Codex app-server to list chats for the current account and resolve project names from project IDs and root paths. Search uses these details and saved node titles without fetching every chat’s messages. It reads chat metadata to detect workspace moves and resolve missing fork parents and caches shortened turn summaries for the selected tree in memory. Project repair updates native project assignments only after confirmation. For file checks it reads the selected conversation's turn records, including tool events. The UI receives shortened questions and answer excerpts. It excludes private reasoning items. Demo mode uses a separate in-memory conversation fixture and its own metadata database.

插件通过本机 Codex 服务读取项目名称、项目根目录、当前账户可见的会话目录、选中会话家族的问答摘要和文件检查所需的工具记录。为核对会话目录变动并补齐缺失的分支关系，插件可读取活动会话的元数据，在内存中缓存所选树的问答摘要。修复旧分支归属会在确认后更新原生项目。跨会话搜索使用这些会话元数据和本地自定义标题，无需逐一读取聊天正文。演示模式使用独立虚构数据，不读取真实会话。文档配图通过脚本绘制，不读取屏幕内容。

Pins store ordered node IDs and a visibility preference. To show previews, the local service reads turn summaries from active chats with pins and caches the pinned excerpts in memory. Hiding the shelf skips these extra reads.

钉住区仅持久化节点标识、排列顺序和显隐状态。展示预览时，本地服务读取带有钉住节点的活动会话摘要，将对应片段缓存在内存中。收起时跳过这部分额外读取。

## Where data lives · 数据目录

| Platform | Default location |
| --- | --- |
| macOS | `~/Library/Application Support/Codex History Graph/` |
| Linux | `$XDG_DATA_HOME/codex-history-graph/` or `~/.local/share/codex-history-graph/` |
| Windows | `%LOCALAPPDATA%\Codex History Graph\` |

Only macOS supports the complete window integration. Set `CODEX_GRAPH_DATA` to an absolute private directory to override the default. Keep this directory outside checkouts and shared drives. The v0.3.0 developer copy used a project-local directory. This release does not import or erase it.

本机 SQLite 保存节点标题、收藏、关联、分支标识及检查时得到的文件路径和散列。目录还可能包含日志、浏览器本地访问凭据、上次打开的会话标识、悬浮窗程序和 Swift 编译缓存。窗口偏好也会保存到 macOS 应用偏好设置。v0.5.2 不会导入或清除旧开发版的数据。

The browser server listens only on 127.0.0.1 and uses a random port unless `CODEX_GRAPH_PORT` is set. The printed URL contains a private token. The graph stores that token in browser session storage and removes it from the address bar. Treat the complete URL, logs and data directory as private. No bundled analytics or external asset requests. Codex and its host still have their own network and data handling policies.

请勿把完整链接、数据目录、日志或个人会话截图发到 GitHub。图谱没有内置分析服务。账号、会话同步以及真实分支仍受 Codex 客户端及工作区的策略影响。

## File checks · 文件检查

Selecting an old turn or requesting a check compares later recorded changes and observed SHA-256 fingerprints. In Git it checks tracked files and non-ignored untracked files. In other directories it walks the working directory. A scan is limited to 4,000 files, 2 MiB each and 64 MiB total. It skips common build directories and symbolic links. Shell commands can change files without an explicit file event. Without a completion-time baseline, an unchanged observation cannot prove historical consistency.

选择旧节点或手动检查时，插件读取工作区文件以计算指纹，不会保存文件副本或回退工作区。Git 项目检查已跟踪文件和未忽略的新文件，普通目录递归检查，跳过常见依赖目录和符号链接。每次最多检查 4,000 个文件，单文件上限 2 MiB，总计 64 MiB。工具操作可能没有显式变更记录。缺少完成时基线时，即使两次检查结果相同，也不能证明和过去一致。

## Cleanup · 清理

Follow [the stop and uninstall steps](installation.md). Removing the plugin leaves its data directory in place. If you also want to erase local labels, favorites, references, fingerprints and caches, first check the configured location and back up anything you need, then move only that directory to the Trash. This does not undo real Codex forks, renames or archives.

先停止服务与悬浮窗，再卸载。需要清除本地记录时，核对数据目录和自定义路径，备份所需内容后，仅将该目录移入废纸篓。清理图谱数据不会撤销已在 Codex 创建的分支、改名或归档。
