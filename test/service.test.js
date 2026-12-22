import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { CLICK, FEATURE, taskExternalIds } from '../src/devices/knockiTask.js';
import { KNOCKI_EVENTS } from '../src/knocki.js';
import { MESSAGES } from '../src/messages.js';
import {
  DISCONNECT_GRACE_MS,
  KnockiService,
  LOGIN_RETRY_MS,
  RELOGIN_AFTER_FAILURES,
  SERVICE_STATUS,
} from '../src/service.js';
import { createStateStore } from '../src/state.js';
import { CONFIG, FakeKnockiClient, TASKS, createService, flush } from './helpers.js';

const [LIGHTS, NIGHT] = TASKS;

test('start logs in, links the account, publishes one device per task and listens', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);

  assert.deepEqual(client.calls, ['login', 'link', 'getTasks', 'openEventStream']);
  assert.equal(service.status, SERVICE_STATUS.CONNECTED);
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((device) => device.name),
    ['Lights off', 'Good night'],
  );
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  assert.ok(gladys.fake.widgetRefreshes.includes('knocki_status'));
});

test('missing credentials are reported, nothing is called', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start({ email: '', password: '' });
  assert.equal(service.status, SERVICE_STATUS.NOT_CONFIGURED);
  assert.deepEqual(client.calls, []);
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: MESSAGES.notConfigured,
  });
});

test('refused credentials are reported and not retried', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start({ ...CONFIG, password: 'wrong' });
  assert.equal(service.status, SERVICE_STATUS.AUTH_ERROR);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.invalidCredentials);
  t.mock.timers.tick(LOGIN_RETRY_MS * 2);
  await flush();
  assert.equal(client.calls.filter((call) => call === 'login').length, 1);
});

test('an unreachable cloud is reported and retried later', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys, { failWith: 'network' });
  await service.start(CONFIG);
  assert.equal(service.status, SERVICE_STATUS.UNREACHABLE);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.unreachable);

  client.failWith = null;
  t.mock.timers.tick(LOGIN_RETRY_MS);
  await flush();
  await flush();
  assert.equal(service.status, SERVICE_STATUS.CONNECTED);
  service.stop();
});

test('a tap publishes a click and fires knock_detected with the task details', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys, {}, { now: () => 1_700_000_000_000 });
  await service.start(CONFIG);

  client.stream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: { ...LIGHTS } });
  await flush();

  const ids = taskExternalIds(gladys, LIGHTS);
  assert.equal(gladys.fake.lastState(ids.feature(FEATURE.KNOCK)), CLICK);
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: 'knock_detected',
      data: { device: ids.device, task_name: 'Lights off', knocki_device: 'kn-001' },
    },
  ]);
  assert.equal(service.knocksLastDay(), 1);
  assert.deepEqual(service.lastKnock(), { task: LIGHTS, at: 1_700_000_000_000 });
});

test('a tap on a task unknown so far adds its device', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const fresh = { knockiDevice: 'kn-002', triggerId: '40', name: 'Door' };
  client.stream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: fresh });
  await flush();
  assert.equal(gladys.fake.discoveredDevices.length, 3);
  assert.equal(gladys.fake.sceneEvents[0].data.task_name, 'Door');
});

test('task changes re-publish the devices and fire task_changed', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const send = async (type, task) => {
    client.stream.handlers.onEvent({ type, task });
    await flush();
  };

  await send(KNOCKI_EVENTS.CREATED, { knockiDevice: 'kn-001', triggerId: '13', name: 'Movie' });
  await send(KNOCKI_EVENTS.UPDATED, { ...NIGHT, name: 'Sleep' });
  await send(KNOCKI_EVENTS.DELETED, LIGHTS);

  assert.deepEqual(gladys.fake.discoveredDevices.map((device) => device.name).sort(), [
    'Movie',
    'Sleep',
  ]);
  assert.deepEqual(
    gladys.fake.sceneEvents.map(({ key, data }) => [key, data.change, data.task_name]),
    [
      ['task_changed', 'added', 'Movie'],
      ['task_changed', 'updated', 'Sleep'],
      ['task_changed', 'removed', 'Lights off'],
    ],
  );
});

test('a short stream outage stays silent', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const { handlers } = client.stream;
  handlers.onOpen();
  await flush();

  handlers.onClose({ opened: true });
  t.mock.timers.tick(DISCONNECT_GRACE_MS - 1);
  handlers.onOpen();
  await flush();
  t.mock.timers.tick(DISCONNECT_GRACE_MS);
  await flush();

  assert.deepEqual(gladys.fake.sceneEvents, []);
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  service.stop();
});

test('a long outage is reported once, and the recovery too', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const { handlers } = client.stream;
  handlers.onOpen();
  await flush();

  handlers.onClose({ opened: true });
  handlers.onClose({ opened: false });
  t.mock.timers.tick(DISCONNECT_GRACE_MS);
  await flush();
  handlers.onClose({ opened: false });
  t.mock.timers.tick(DISCONNECT_GRACE_MS * 3);
  await flush();
  assert.deepEqual(gladys.fake.connectionStatus, {
    connected: false,
    message: MESSAGES.streamLost,
  });

  handlers.onOpen();
  await flush();
  await flush();
  assert.deepEqual(
    gladys.fake.sceneEvents.map(({ key, data }) => [key, data.status]),
    [
      ['cloud_connection_changed', 'disconnected'],
      ['cloud_connection_changed', 'connected'],
    ],
  );
  assert.deepEqual(gladys.fake.connectionStatus, { connected: true });
  // The tasks are re-read after a reconnection.
  assert.equal(client.calls.filter((call) => call === 'getTasks').length, 2);
  service.stop();
});

test('repeated stream failures log in again; a refused login stops the service', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const { beforeReconnect } = client.stream.handlers;

  await beforeReconnect(1);
  assert.equal(client.calls.filter((call) => call === 'login').length, 1);
  await beforeReconnect(RELOGIN_AFTER_FAILURES);
  assert.equal(client.calls.filter((call) => call === 'login').length, 2);

  client.password = 'changed-on-knocki';
  await assert.rejects(beforeReconnect(RELOGIN_AFTER_FAILURES * 2));
  assert.equal(service.status, SERVICE_STATUS.AUTH_ERROR);
  assert.equal(client.stream.closed, true);
  assert.deepEqual(gladys.fake.connectionStatus.message, MESSAGES.invalidCredentials);
});

test('a restart ignores the events of the previous stream', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const oldStream = client.stream;
  await service.start(CONFIG);
  assert.equal(oldStream.closed, true);
  oldStream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: LIGHTS });
  await flush();
  assert.deepEqual(gladys.fake.sceneEvents, []);
});

test('resync restarts on new credentials, re-publishes otherwise', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  const logins = () => client.calls.filter((call) => call === 'login').length;

  await service.resync({ ...CONFIG });
  assert.equal(logins(), 1, 'same account: no new login');
  assert.equal(gladys.fake.discoveredDevices.length, 2);

  client.password = 'new';
  await service.resync({ ...CONFIG, password: 'new' });
  assert.equal(logins(), 2, 'new password: restarted');
  service.stop();
});

test('testConnection reports the task count, or why it failed', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  assert.deepEqual(await service.testConnection(), MESSAGES.notConfigured);

  service.config = { ...CONFIG, password: 'wrong' };
  assert.deepEqual(await service.testConnection(), MESSAGES.invalidCredentials);

  service.config = CONFIG;
  assert.match((await service.testConnection()).en, /2 tasks found/);
  client.tasks = [LIGHTS];
  assert.match((await service.testConnection()).fr, /1 tâche trouvée/);
  service.stop();
});

test('the knock history survives a restart through the state file', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'knocki-'));
  const path = join(dir, 'state.json');
  try {
    const gladys = createFakeGladys();
    const first = new KnockiService(gladys, {
      createClient: () => new FakeKnockiClient(),
      store: createStateStore(path),
      now: () => Date.parse('2026-12-22T08:00:00Z'),
    });
    await first.start(CONFIG);
    // Awaited directly: the file write takes more than a tick.
    await first.handleEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: NIGHT });
    first.stop();
    assert.ok(JSON.parse(await readFile(path, 'utf8')).lastKnocks);

    const second = new KnockiService(gladys, {
      createClient: () => new FakeKnockiClient(),
      store: createStateStore(path),
      now: () => Date.parse('2026-12-22T09:00:00Z'),
    });
    await second.start(CONFIG);
    assert.equal(second.lastKnock().task.name, 'Good night');
    assert.equal(second.knocksLastDay(), 1);
    second.stop();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
