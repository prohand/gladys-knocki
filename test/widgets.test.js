import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { KNOCKI_EVENTS } from '../src/knocki.js';
import { MESSAGES } from '../src/messages.js';
import { KNOCKI_STATUS_ACTIONS, KNOCKI_STATUS_WIDGET, WIDGETS } from '../src/widgets.js';
import { CONFIG, TASKS, createService, flush } from './helpers.js';

const widget = WIDGETS[KNOCKI_STATUS_WIDGET];
const getContent = (service) =>
  widget.get(service, { settings: {}, language: 'en', units: 'metric' });
const ofType = (content, type) => content.components.filter((c) => c.type === type);

test('the connected content is rendered exactly as sent', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  client.stream.handlers.onEvent({ type: KNOCKI_EVENTS.TRIGGERED, task: TASKS[1] });
  await flush();

  const content = await getContent(service);
  // [] = nothing the core would drop, truncate or trim to the content budget.
  assert.deepEqual(validateWidgetContent(content), []);
  const [knocks, tasks] = ofType(content, 'value');
  assert.equal(knocks.value, 1);
  assert.equal(tasks.value, 2);
  const [list] = ofType(content, 'card-list');
  assert.equal(list.items[0].title, 'Good night', 'the last knocked task comes first');
  assert.ok(list.items[0].date, 'with the date of its knock');
  assert.equal(list.items[1].date, undefined);
  assert.equal(ofType(content, 'status')[0].items[0].color, 'success');
  assert.equal(ofType(content, 'button').length, 1);
  service.stop();
});

test('every state of the connection renders a valid content', async () => {
  const gladys = createFakeGladys();
  for (const [config, clientOptions, color] of [
    [{ email: '', password: '' }, {}, 'neutral'],
    [{ ...CONFIG, password: 'wrong' }, {}, 'danger'],
    [CONFIG, { tasks: [] }, 'success'],
  ]) {
    const { service } = createService(gladys, clientOptions);
    await service.start(config);
    const content = await getContent(service);
    assert.deepEqual(validateWidgetContent(content), []);
    assert.equal(ofType(content, 'status')[0].items[0].color, color);
    service.stop();
  }
});

test('an account without task explains how to add one', async () => {
  const gladys = createFakeGladys();
  const { service } = createService(gladys, { tasks: [] });
  await service.start(CONFIG);
  const [text] = ofType(await getContent(service), 'text');
  assert.match(text.text.en, /Home Assistant/);
  service.stop();
});

test('the list keeps to the 8 rows of a card-list', async () => {
  const gladys = createFakeGladys();
  const tasks = Array.from({ length: 12 }, (_, i) => ({
    knockiDevice: 'kn-001',
    triggerId: `${i}`,
    name: `Task ${i}`,
  }));
  const { service } = createService(gladys, { tasks });
  await service.start(CONFIG);
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(ofType(content, 'card-list')[0].items.length, 8);
  service.stop();
});

test('the refresh button re-reads the tasks and answers a short toast', async () => {
  const gladys = createFakeGladys();
  const { service, client } = createService(gladys);
  await service.start(CONFIG);
  client.tasks = [TASKS[0]];
  const message = await widget.action(service, {
    actionKey: KNOCKI_STATUS_ACTIONS.REFRESH,
    params: {},
    settings: {},
  });
  for (const text of Object.values(message)) {
    assert.ok(text.length <= 200, 'a toast holds 200 characters at most');
  }
  assert.equal(message.en, '1 task');
  assert.equal(service.tasks.length, 1);
  await assert.rejects(widget.action(service, { actionKey: 'nope', params: {}, settings: {} }));
  service.stop();

  assert.deepEqual(
    await widget.action(service, { actionKey: KNOCKI_STATUS_ACTIONS.REFRESH, params: {} }),
    MESSAGES.notConnected,
  );
});
