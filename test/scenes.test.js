import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { taskExternalIds } from '../src/devices/knockiTask.js';
import { KNOCKI_EVENTS } from '../src/knocki.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { CONFIG, TASKS, createService, flush } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);

function assertDeclaredOutputs(key, outputs) {
  const declared = keysOf(declarationOf('scene_actions', key).outputs);
  for (const [output, value] of Object.entries(outputs)) {
    assert.ok(declared.includes(output), `output "${output}" is not declared`);
    assert.ok(value === null || typeof value !== 'object', `output "${output}" is a scalar`);
  }
}

test('every scene event the service fires only carries keys its trigger declares', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const { handlers } = client.stream;
  handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: TASKS[0] });
  handlers.onEvent({ type: KNOCKI_EVENTS.DELETED, task: TASKS[1] });
  handlers.onClose({ opened: true });
  t.mock.timers.tick(60_000);
  await flush();
  await flush();
  service.stop();

  const fired = new Set(gladys.fake.sceneEvents.map((event) => event.key));
  assert.deepEqual([...fired].sort(), keysOf(manifest.scene_triggers).sort());
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    // The core keeps the `fields` keys (filters) and the `variables` keys;
    // any other key would be silently dropped.
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.ok(value === null || typeof value !== 'object', `${key}: data.${name} primitive`);
    }
    // A multi_select filter only matches its declared options.
    for (const field of trigger.fields.filter((f) => f.options)) {
      assert.ok(
        field.options.some((option) => option.value === data[field.key]),
        `${key}: data.${field.key} "${data[field.key]}" is not an option`,
      );
    }
  }
  // A `"source": "devices"` filter stores a device external_id.
  const knock = gladys.fake.sceneEvents.find((event) => event.key === 'knock_detected');
  assert.equal(knock.data.device, taskExternalIds(gladys, TASKS[0]).device);
});

test('refresh_tasks re-reads the tasks and returns their count', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  client.tasks = [...TASKS, { knockiDevice: 'kn-001', triggerId: '99', name: 'Party' }];

  const outputs = await SCENE_ACTIONS.refresh_tasks(service, { fields: {} });
  assert.deepEqual(outputs, { task_count: 3 });
  assertDeclaredOutputs('refresh_tasks', outputs);
  assert.equal(gladys.fake.discoveredDevices.length, 3, 'the new task is published');
  service.stop();
});

test('refresh_tasks fails the action while disconnected', async () => {
  const gladys = createFakeGladys();
  const { service } = createService(gladys);
  await assert.rejects(SCENE_ACTIONS.refresh_tasks(service, { fields: {} }));
});

test('get_last_knock reports the last knock of a task or of any task', async () => {
  let now = Date.parse('2026-12-22T10:00:00Z');
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys, {}, { now: () => now });
  await service.start(CONFIG);

  const none = await SCENE_ACTIONS.get_last_knock(service, { fields: {} });
  assert.deepEqual(none, { has_knocked: false, task_name: '', seconds_since_knock: -1 });
  assertDeclaredOutputs('get_last_knock', none);

  client.stream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: TASKS[0] });
  await flush();
  now += 30_000;
  client.stream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: TASKS[1] });
  await flush();
  now += 12_000;

  const any = await SCENE_ACTIONS.get_last_knock(service, { fields: {} });
  assert.deepEqual(any, { has_knocked: true, task_name: 'Good night', seconds_since_knock: 12 });
  assertDeclaredOutputs('get_last_knock', any);

  const first = await SCENE_ACTIONS.get_last_knock(service, {
    fields: { device: taskExternalIds(gladys, TASKS[0]).device },
  });
  assert.deepEqual(first, { has_knocked: true, task_name: 'Lights off', seconds_since_knock: 42 });
  service.stop();
});
