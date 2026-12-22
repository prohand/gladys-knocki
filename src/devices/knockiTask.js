// -----------------------------------------------------------------------------
// Device type: KNOCKI TASK
//
// What Gladys sees of a Knocki: not the sensor itself, but each TASK set up in
// the Knocki app (a tap pattern on a surface bound to a "Home Assistant"
// action). Like the Home Assistant integration, one task is one device, so a
// scene can wait for "this gesture" without knowing which sensor carries it.
//
// The task has one read-only `button` / `click` feature: every tap publishes
// a click, which drives the standard "device state" scene trigger, and the
// `knock_detected` scene trigger carries the details (task name, sensor).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'knocki-task';

export const FEATURE = { KNOCK: 'knock' };

// Gladys' value of a single click on a `button` feature (BUTTON_STATUS.CLICK
// in the Gladys core, not exported by the SDK).
export const CLICK = 1;

/**
 * Stable platform id of a task: the Knocki sensor id and the task id, the
 * pair Home Assistant keys its entities on. Characters outside a safe set are
 * replaced, since `:` separates the parts of a Gladys external id.
 */
export function taskPlatformId(task) {
  return `${task.knockiDevice}-${task.triggerId}`.replace(/[^A-Za-z0-9_.-]/g, '_');
}

export function taskExternalIds(gladys, task) {
  return gladys.externalIds(DEVICE_TYPE, taskPlatformId(task));
}

/** Discovery payload of one task. */
export function buildTaskDevice(gladys, task) {
  const ids = taskExternalIds(gladys, task);
  return {
    name: task.name,
    external_id: ids.device,
    // Event-driven (the Knocki WebSocket): nothing to poll.
    should_poll: false,
    params: [{ name: 'knocki_device', value: task.knockiDevice }],
    features: [
      {
        name: 'Knock',
        external_id: ids.feature(FEATURE.KNOCK),
        category: DEVICE_FEATURE_CATEGORIES.BUTTON,
        type: DEVICE_FEATURE_TYPES.BUTTON.CLICK,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
  };
}
