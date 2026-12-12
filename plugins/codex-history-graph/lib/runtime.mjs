import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import manifest from '../plugin.json' with { type: 'json' };

export const version = manifest.version;

// Keep user state outside the checkout and versioned plugin cache. The skill,
// MCP server and manually launched copy must resolve to the same location.
export function dataRoot(env = process.env, home = homedir(), platform = process.platform) {
  if (env.CODEX_GRAPH_DATA) return resolve(env.CODEX_GRAPH_DATA);
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'Codex History Graph');
  if (platform === 'win32') return join(env.LOCALAPPDATA || home, 'Codex History Graph');
  return join(env.XDG_DATA_HOME || join(home, '.local', 'share'), 'codex-history-graph');
}
