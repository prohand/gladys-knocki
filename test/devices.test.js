import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices, findTaskByExternalId } from '../src/devices/index.js';
import { taskExternalIds, taskPlatformId } from '../src/devices/knockiTask.js';
import { TASKS } from './helpers.js';

const gladys = createFakeGladys();

test('one device per task, named after the task', () => {
  const devices = buildDiscoveredDevices(gladys, TASKS);
  assert.deepEqual(
    devices.map((device) => device.name),
    TASKS.map((task) => task.name),
  );
  for (const device of devices) {
    assert.equal(device.features.length, 1);
    const [feature] = device.features;
    assert.equal(feature.category, DEVICE_FEATURE_CATEGORIES.BUTTON);
    assert.equal(feature.type, DEVICE_FEATURE_TYPES.BUTTON.CLICK);
    assert.equal(feature.read_only, true);
    assert.equal(device.should_poll, false, 'event-driven, never polled');
  }
});

test('Gladys accepts the discovery payload', async () => {
  // The SDK fake checks the payload like the host API does: external_id
  // prefix, known category/type, the feature columns... A refusal is a 400
  // for the WHOLE list, so no device would show up in the Discovery tab.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, TASKS));
  assert.equal(fresh.fake.discoveredDevices.length, TASKS.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  // NOT NULL columns without a default: a missing one fails only when the
  // user clicks "Add" (HTTP 422 "t_device_feature.min cannot be null").
  for (const device of buildDiscoveredDevices(gladys, TASKS)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('external ids come from the Knocki ids, never from the task name', () => {
  // External ids are forever: renaming a task in the Knocki app must keep the
  // same Gladys device, its history and its scenes.
  const renamed = { ...TASKS[0], name: 'Another name' };
  assert.equal(taskExternalIds(gladys, renamed).device, taskExternalIds(gladys, TASKS[0]).device);
  assert.equal(
    taskExternalIds(gladys, TASKS[0]).device,
    'ext:test-integration:knocki-task:kn-001-11',
  );
});

test('platform ids never carry the external id separator', () => {
  const task = { knockiDevice: 'AA:BB:CC', triggerId: '7', name: 'x' };
  assert.equal(taskPlatformId(task), 'AA_BB_CC-7');
});

test('findTaskByExternalId maps a Gladys device back to its task', () => {
  const externalId = taskExternalIds(gladys, TASKS[1]).device;
  assert.equal(findTaskByExternalId(gladys, TASKS, externalId), TASKS[1]);
  assert.equal(findTaskByExternalId(gladys, TASKS, 'ext:other'), undefined);
});
