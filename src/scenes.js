// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Each action declared in the manifest `scene_actions` field is handled here,
// keyed by that same `key`; index.js registers every entry with
// `gladys.onSceneAction(key, ...)`. The handler receives the RESOLVED fields
// and resolves the declared `outputs` (scalars only).
//
// Scene TRIGGERS are the other direction ("a gesture was tapped"): they are
// fired by src/service.js when the Knocki cloud reports the event. No action
// here fires one, so a scene can never loop through the integration.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Re-read the task list (a gesture added in the Knocki app shows up as a
  // new device) and tell how many tasks the account has.
  async refresh_tasks(service) {
    logger.info('Scene action refresh_tasks');
    const tasks = await service.refreshTasks();
    return { task_count: tasks.length };
  },

  // When was a task (or any task) last knocked? A scene gates on the outputs:
  // "if seconds_since_knock < 10, …". Never knocked → has_knocked false and
  // seconds_since_knock -1.
  async get_last_knock(service, { fields }) {
    logger.info(`Scene action get_last_knock <- ${fields.device ?? 'any task'}`);
    const last = service.lastKnock(fields.device || undefined);
    if (!last) {
      return { has_knocked: false, task_name: '', seconds_since_knock: -1 };
    }
    return {
      has_knocked: true,
      task_name: last.task.name,
      seconds_since_knock: Math.max(0, Math.round((service.now() - last.at) / 1000)),
    };
  },
};
