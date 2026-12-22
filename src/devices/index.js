// -----------------------------------------------------------------------------
// Device registry.
//
// Knocki devices are dynamic: one Gladys device per task of the Knocki account
// (see knockiTask.js). This module turns the task list into the discovery
// payload and maps a Gladys device back to its task.
// -----------------------------------------------------------------------------

import { buildTaskDevice, taskExternalIds } from './knockiTask.js';

// Scene triggers fired by the integration (see src/service.js): each one must
// be declared in the manifest `scene_triggers` field, or the core answers 404.
export const SCENE_TRIGGERS = {
  KNOCK_DETECTED: 'knock_detected',
  TASK_CHANGED: 'task_changed',
  CLOUD_CONNECTION_CHANGED: 'cloud_connection_changed',
};

export const SCENE_TRIGGER_KEYS = Object.values(SCENE_TRIGGERS);

/** Discovery payload: one device per Knocki task. */
export function buildDiscoveredDevices(gladys, tasks) {
  return tasks.map((task) => buildTaskDevice(gladys, task));
}

/** The task behind a Gladys device external_id, or undefined. */
export function findTaskByExternalId(gladys, tasks, externalId) {
  return tasks.find((task) => taskExternalIds(gladys, task).device === externalId);
}
