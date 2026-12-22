import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  backoff,
  KnockiAuthError,
  KnockiClient,
  KnockiConnectionError,
  KNOCKI_EVENTS,
  parseEvent,
  parseTask,
} from '../src/knocki.js';
import { FakeWebSocket, fakeFetch, flush, jsonResponse } from './helpers.js';

const LOGIN_OK = {
  data: [{ type: 'tokens', attributes: { id: 'tok-abc' } }],
  included: [{ attributes: { id: 'user-1' } }],
};

test('login sends the JSON:API body and keeps the token for the next calls', async () => {
  const { fetch, requests } = fakeFetch({
    'POST tokens': () => jsonResponse(200, LOGIN_OK),
    'GET actions/homeassistant': () =>
      jsonResponse(200, [{ device: 'kn-1', details: { id: 7, name: 'Lights' } }]),
  });
  const client = new KnockiClient({ fetch });
  assert.equal(await client.login('me@example.com', 'pw'), 'tok-abc');
  assert.deepEqual(requests[0].body, {
    data: [
      { type: 'tokens', attributes: { email: 'me@example.com', password: 'pw', type: 'auth' } },
    ],
  });
  assert.equal(requests[0].headers.Authorization, undefined, 'no token before the login');

  const tasks = await client.getTasks();
  assert.deepEqual(tasks, [{ knockiDevice: 'kn-1', triggerId: '7', name: 'Lights' }]);
  assert.equal(requests[1].headers.Authorization, 'Bearer tok-abc');
});

test('refused credentials are an auth error, whatever the status Knocki answers', async () => {
  for (const status of [200, 400, 401, 422]) {
    const { fetch } = fakeFetch({
      'POST tokens': () => jsonResponse(status, { errors: [{ title: 'Invalid credentials' }] }),
    });
    await assert.rejects(new KnockiClient({ fetch }).login('a@b.c', 'bad'), KnockiAuthError);
  }
});

test('a network failure, a 5xx or a non-JSON answer is a connection error', async () => {
  const failing = [
    async () => {
      throw new TypeError('fetch failed');
    },
    async () => jsonResponse(502, { errors: [{}] }),
    async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }),
  ];
  for (const fetch of failing) {
    await assert.rejects(new KnockiClient({ fetch }).login('a@b.c', 'pw'), KnockiConnectionError);
  }
});

test('link posts to the Home Assistant relay of the account', async () => {
  const { fetch, requests } = fakeFetch({
    'POST accounts/homeassistant/v1/link': () => jsonResponse(200, {}),
  });
  await new KnockiClient({ fetch }).link();
  assert.equal(requests[0].path, 'accounts/homeassistant/v1/link');
});

test('parseTask keeps only well-formed tasks and names unnamed ones', () => {
  assert.equal(parseTask(null), null);
  assert.equal(parseTask({ device: 'kn-1' }), null);
  assert.equal(parseTask({ details: { id: 1 } }), null);
  assert.deepEqual(parseTask({ device: 'kn-1', details: { id: 3, name: '  ' } }), {
    knockiDevice: 'kn-1',
    triggerId: '3',
    name: 'Knocki 3',
  });
});

test('parseEvent understands the four task events and ignores the rest', () => {
  const payload = { device: 'kn-1', details: { id: 5, name: 'Door' } };
  for (const type of Object.values(KNOCKI_EVENTS)) {
    const event = parseEvent(JSON.stringify({ event: type, payload }));
    assert.equal(event.type, type);
    assert.equal(event.task.name, 'Door');
  }
  assert.equal(parseEvent('not json'), null);
  assert.equal(parseEvent(JSON.stringify({ event: 'somethingElse', payload })), null);
  assert.equal(parseEvent(JSON.stringify({ event: 'actionTriggered', payload: {} })), null);
});

test('backoff doubles from 1 s and caps at 60 s', () => {
  assert.deepEqual([1, 2, 3, 4, 7, 20].map(backoff), [1000, 2000, 4000, 8000, 60_000, 60_000]);
});

test('the event stream relays the events and reconnects after a close', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  FakeWebSocket.instances = [];
  const client = new KnockiClient({ WebSocket: FakeWebSocket });
  client.token = 'tok/abc';
  const events = [];
  const closes = [];
  let opens = 0;
  const stream = client.openEventStream({
    onEvent: (event) => events.push(event),
    onOpen: () => (opens += 1),
    onClose: (info) => closes.push(info),
  });

  const [first] = FakeWebSocket.instances;
  assert.match(first.url, /\?token=tok%2Fabc$/, 'the token is URL-encoded');
  first.open();
  first.receive(
    JSON.stringify({
      event: 'actionTriggered',
      payload: { device: 'kn-1', details: { id: 5, name: 'Door' } },
    }),
  );
  first.receive('garbage');
  assert.equal(opens, 1);
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'actionTriggered');

  // A connection that lived reconnects at once.
  t.mock.timers.tick(10 * 60_000);
  first.serverClose();
  assert.deepEqual(closes, [{ opened: true }]);
  t.mock.timers.tick(0);
  await flush();
  assert.equal(FakeWebSocket.instances.length, 2);

  // A failed attempt backs off: 1 s, then 2 s.
  FakeWebSocket.instances[1].serverClose();
  assert.deepEqual(closes.at(-1), { opened: false });
  t.mock.timers.tick(999);
  await flush();
  assert.equal(FakeWebSocket.instances.length, 2);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(FakeWebSocket.instances.length, 3);

  stream.close();
  assert.equal(FakeWebSocket.instances[2].closed, true);
  t.mock.timers.tick(120_000);
  await flush();
  assert.equal(FakeWebSocket.instances.length, 3, 'no reconnection once closed');
});

test('the event stream asks for a re-login hook with the failure count', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  FakeWebSocket.instances = [];
  const client = new KnockiClient({ WebSocket: FakeWebSocket });
  client.token = 'tok';
  const seen = [];
  const stream = client.openEventStream({
    onEvent: () => {},
    beforeReconnect: async (failures) => seen.push(failures),
  });
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    FakeWebSocket.instances.at(-1).serverClose();
    t.mock.timers.tick(backoff(attempt));
    await flush();
  }
  assert.deepEqual(seen, [1, 2, 3]);
  stream.close();
});
