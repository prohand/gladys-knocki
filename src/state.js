// -----------------------------------------------------------------------------
// Small persistent state: when each task was last knocked, and the knocks of
// the last 24 hours. Kept so the dashboard widget and the `get_last_knock`
// scene action survive a restart of the container.
//
// The container rootfs is read-only: the file lives under /data, the one
// writable volume. Persistence is best effort — a failed write only loses the
// history, never a knock.
// -----------------------------------------------------------------------------

import { readFile, writeFile, rename } from 'node:fs/promises';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'knocki-state' });

export const DEFAULT_STATE_FILE = '/data/knocki-state.json';

export function emptyState() {
  return { lastKnocks: {}, recentKnocks: [] };
}

/**
 * @param {string|null} path file to persist to, `null` to keep it in memory
 *   only (the tests)
 */
export function createStateStore(path = process.env.KNOCKI_STATE_FILE ?? DEFAULT_STATE_FILE) {
  return {
    async load() {
      if (!path) return emptyState();
      try {
        const raw = JSON.parse(await readFile(path, 'utf8'));
        return {
          lastKnocks:
            raw.lastKnocks && typeof raw.lastKnocks === 'object' && !Array.isArray(raw.lastKnocks)
              ? Object.fromEntries(
                  Object.entries(raw.lastKnocks).filter(([, at]) => typeof at === 'string'),
                )
              : {},
          recentKnocks: Array.isArray(raw.recentKnocks)
            ? raw.recentKnocks.filter((at) => Number.isFinite(at))
            : [],
        };
      } catch (err) {
        if (err.code !== 'ENOENT') {
          logger.warn(`Ignoring an unreadable state file: ${err.message}`);
        }
        return emptyState();
      }
    },

    async save(state) {
      if (!path) return;
      try {
        // Write then rename: a crash mid-write never leaves a truncated file.
        await writeFile(`${path}.tmp`, JSON.stringify(state));
        await rename(`${path}.tmp`, path);
      } catch (err) {
        logger.warn(`Could not save the state: ${err.message}`);
      }
    },
  };
}
