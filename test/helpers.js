// Test doubles of the Knocki cloud: no test touches the network.

import { KnockiAuthError, KnockiConnectionError } from '../src/knocki.js';
import { createStateStore } from '../src/state.js';
import { KnockiService } from '../src/service.js';

export const TASKS = [
  { knockiDevice: 'kn-001', triggerId: '11', name: 'Lights off' },
  { knockiDevice: 'kn-001', triggerId: '12', name: 'Good night' },
];

/**
 * A KnockiClient stand-in: `login` checks the password, `getTasks` returns
 * `tasks`, `openEventStream` hands the handlers to the test (`stream`).
 */
export class FakeKnockiClient {
  constructor({ tasks = TASKS, password = 'secret', failWith = null } = {}) {
    this.tasks = tasks;
    this.password = password;
    this.failWith = failWith;
    this.token = null;
    this.calls = [];
    this.stream = null;
  }

  async login(email, password) {
    this.calls.push('login');
    if (this.failWith === 'network') throw new KnockiConnectionError();
    if (password !== this.password) throw new KnockiAuthError();
    this.token = 'token-123';
    return this.token;
  }

  async link() {
    this.calls.push('link');
  }

  async getTasks() {
    this.calls.push('getTasks');
    if (this.failWith === 'network') throw new KnockiConnectionError();
    return this.tasks.map((task) => ({ ...task }));
  }

  openEventStream(handlers) {
    this.calls.push('openEventStream');
    const stream = { handlers, closed: false, close: () => (stream.closed = true) };
    this.stream = stream;
    return stream;
  }
}

/** A KnockiService on the fake client, history kept in memory. */
export function createService(gladys, clientOptions = {}, serviceOptions = {}) {
  const client = new FakeKnockiClient(clientOptions);
  const service = new KnockiService(gladys, {
    createClient: () => client,
    store: createStateStore(null),
    ...serviceOptions,
  });
  return { service, client };
}

export const CONFIG = { email: 'me@example.com', password: 'secret' };

/**
 * A WebSocket stand-in, the subset of the WHATWG API the client uses. Every
 * instance is recorded in `FakeWebSocket.instances`.
 */
export class FakeWebSocket extends EventTarget {
  static instances = [];

  constructor(url) {
    super();
    this.url = url;
    this.closed = false;
    FakeWebSocket.instances.push(this);
  }

  open() {
    this.dispatchEvent(new Event('open'));
  }

  receive(data) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }

  serverClose() {
    this.dispatchEvent(new Event('close'));
  }

  close() {
    this.closed = true;
    this.dispatchEvent(new Event('close'));
  }
}

/** A `fetch` stand-in answering from a route table `{ 'POST tokens': fn }`. */
export function fakeFetch(routes) {
  const requests = [];
  const fetch = async (url, init) => {
    const path = url.replace(/^https:\/\/[^/]+\//, '');
    const request = {
      method: init.method,
      path,
      headers: init.headers,
      body: init.body ? JSON.parse(init.body) : undefined,
    };
    requests.push(request);
    const route = routes[`${init.method} ${path}`];
    if (!route) return jsonResponse(404, { errors: [{ status: '404' }] });
    return route(request);
  };
  return { fetch, requests };
}

export function jsonResponse(status, body, contentType = 'application/json; charset=utf-8') {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': contentType } });
}

/** Let the pending promise callbacks run. */
export const flush = () => new Promise((resolve) => setImmediate(resolve));
