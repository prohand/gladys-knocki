// -----------------------------------------------------------------------------
// Knocki cloud client.
//
// Knocki has no local API: the sensor talks to the Knocki cloud, and the
// gestures bound to a "Home Assistant" action in the Knocki app are relayed to
// third parties through:
//   - a REST API (production.knocki.com, JSON:API style) to log in, link the
//     account and list the tasks (the gestures and their actions);
//   - a WebSocket (AWS API Gateway) that pushes the task events in real time:
//     actionTriggered (a gesture was tapped), actionCreated, actionUpdated,
//     actionDeleted.
// The endpoints and payloads mirror the `knocki` Python library used by the
// Home Assistant integration.
//
// Network access is injectable (`fetch`, `WebSocket`) so the tests never touch
// the network. Never log the token: it travels in the WebSocket URL.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'knocki-cloud' });

export const KNOCKI_API_URL = 'https://production.knocki.com';
export const KNOCKI_WEBSOCKET_URL =
  'wss://gso8jm7sri.execute-api.us-west-2.amazonaws.com/production';

// The Knocki API serves the mobile app: it is the client identity it expects.
const USER_AGENT = 'com.knocki.mobileapp';

export const KNOCKI_EVENTS = {
  CREATED: 'actionCreated',
  UPDATED: 'actionUpdated',
  DELETED: 'actionDeleted',
  TRIGGERED: 'actionTriggered',
};

/** The Knocki account refused the credentials (or the token expired). */
export class KnockiAuthError extends Error {
  constructor(message = 'Invalid Knocki credentials') {
    super(message);
    this.name = 'KnockiAuthError';
  }
}

/** The Knocki cloud could not be reached or answered something unexpected. */
export class KnockiConnectionError extends Error {
  constructor(message = 'Knocki cloud unreachable') {
    super(message);
    this.name = 'KnockiConnectionError';
  }
}

/**
 * Normalize one task of the Knocki API (`{ device, details: { id, name } }`).
 * Returns `null` for a payload that does not describe a task.
 */
export function parseTask(raw) {
  const knockiDevice = raw?.device;
  const triggerId = raw?.details?.id;
  if (
    (typeof knockiDevice !== 'string' && typeof knockiDevice !== 'number') ||
    `${knockiDevice}` === '' ||
    (typeof triggerId !== 'string' && typeof triggerId !== 'number') ||
    `${triggerId}` === ''
  ) {
    return null;
  }
  const name = typeof raw.details.name === 'string' ? raw.details.name.trim() : '';
  return {
    knockiDevice: `${knockiDevice}`,
    triggerId: `${triggerId}`,
    name: name || `Knocki ${triggerId}`,
  };
}

/**
 * Parse one WebSocket message (`{ event, payload }`). Returns `null` for a
 * message that is not a known task event (forward compatibility: ignore it).
 */
export function parseEvent(text) {
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Object.values(KNOCKI_EVENTS).includes(message?.event)) {
    return null;
  }
  const task = parseTask(message.payload);
  return task ? { type: message.event, task } : null;
}

export class KnockiClient {
  /**
   * @param {object} [options]
   * @param {typeof fetch} [options.fetch]
   * @param {typeof WebSocket} [options.WebSocket]
   * @param {number} [options.timeoutMs] REST request timeout
   */
  constructor({
    fetch = globalThis.fetch,
    WebSocket = globalThis.WebSocket,
    timeoutMs = 10_000,
    apiUrl = KNOCKI_API_URL,
    websocketUrl = KNOCKI_WEBSOCKET_URL,
  } = {}) {
    this.fetch = fetch;
    this.WebSocket = WebSocket;
    this.timeoutMs = timeoutMs;
    this.apiUrl = apiUrl;
    this.websocketUrl = websocketUrl;
    this.token = null;
  }

  async request(path, { method = 'GET', body } = {}) {
    const headers = { 'User-Agent': USER_AGENT, Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    let response;
    try {
      response = await this.fetch(`${this.apiUrl}/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (err) {
      throw new KnockiConnectionError(`Knocki cloud unreachable (${err.name ?? 'error'})`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new KnockiAuthError();
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new KnockiConnectionError(`Unexpected Knocki answer (HTTP ${response.status})`);
    }
    let data;
    try {
      data = await response.json();
    } catch {
      throw new KnockiConnectionError(`Unreadable Knocki answer (HTTP ${response.status})`);
    }
    // JSON:API errors: a refused login answers `{ errors: [...] }`.
    if (data && typeof data === 'object' && Array.isArray(data.errors)) {
      if ([200, 400, 422].includes(response.status)) {
        throw new KnockiAuthError();
      }
      throw new KnockiConnectionError(`Knocki cloud error (HTTP ${response.status})`);
    }
    if (response.status !== 200) {
      throw new KnockiConnectionError(`Unexpected Knocki answer (HTTP ${response.status})`);
    }
    return data;
  }

  /** Log in with the Knocki account; keeps the token for the next calls. */
  async login(email, password) {
    this.token = null;
    const data = await this.request('tokens', {
      method: 'POST',
      body: {
        data: [{ type: 'tokens', attributes: { email, password, type: 'auth' } }],
      },
    });
    const token = data?.data?.[0]?.attributes?.id;
    if (typeof token !== 'string' || token === '') {
      throw new KnockiAuthError();
    }
    this.token = token;
    return token;
  }

  /**
   * Link the account to the "Home Assistant" relay of the Knocki cloud: the
   * gestures bound to a Home Assistant action are then sent to the WebSocket.
   */
  async link() {
    await this.request('accounts/homeassistant/v1/link', { method: 'POST' });
  }

  /** The tasks (gesture → Home Assistant action) of the account. */
  async getTasks() {
    const data = await this.request('actions/homeassistant');
    if (!Array.isArray(data)) {
      throw new KnockiConnectionError('Unexpected Knocki task list');
    }
    return data.map(parseTask).filter(Boolean);
  }

  /**
   * Open the real-time event stream, reconnected for life with an
   * exponential backoff (1 s → 60 s) until `close()`.
   *
   * The AWS gateway closes idle connections after 10 minutes and any
   * connection after 2 hours: a close is routine, the stream reconnects at
   * once when the connection had lived, and backs off when it fails to open.
   *
   * @param {object} handlers
   * @param {(event: {type: string, task: object}) => void} handlers.onEvent
   * @param {() => void} [handlers.onOpen]
   * @param {(info: {opened: boolean}) => void} [handlers.onClose] called on
   *   every close, `opened: false` for an attempt that never connected
   * @param {(failures: number) => Promise<void>} [handlers.beforeReconnect]
   *   called before a reconnection with the number of consecutive failed
   *   attempts (e.g. to log in again when the token expired)
   */
  openEventStream({ onEvent, onOpen = () => {}, onClose = () => {}, beforeReconnect }) {
    let socket = null;
    let closed = false;
    let failures = 0;
    let retryTimer = null;

    const scheduleReconnect = (delay) => {
      retryTimer = setTimeout(async () => {
        retryTimer = null;
        if (closed) return;
        try {
          await beforeReconnect?.(failures);
        } catch (err) {
          logger.warn(`Reconnection preparation failed: ${err.message}`);
        }
        if (!closed) connect();
      }, delay);
    };

    const connect = () => {
      let opened = false;
      let openedAt = 0;
      try {
        socket = new this.WebSocket(`${this.websocketUrl}?token=${encodeURIComponent(this.token)}`);
      } catch (err) {
        failures += 1;
        logger.warn(`Knocki event stream could not start: ${err.message}`);
        onClose({ opened: false });
        scheduleReconnect(backoff(failures));
        return;
      }
      socket.addEventListener('open', () => {
        opened = true;
        openedAt = Date.now();
        failures = 0;
        logger.info('Knocki event stream connected');
        onOpen();
      });
      socket.addEventListener('message', (message) => {
        const event = parseEvent(typeof message.data === 'string' ? message.data : '');
        if (event) {
          onEvent(event);
        } else {
          logger.debug('Ignored an unknown Knocki message');
        }
      });
      socket.addEventListener('error', () => {
        // The close event follows: the reconnection is handled there.
        logger.debug('Knocki event stream error');
      });
      socket.addEventListener('close', () => {
        socket = null;
        if (closed) return;
        onClose({ opened });
        // A connection that lived reconnects at once; a failed one backs off.
        const lived = opened && Date.now() - openedAt >= 30_000;
        if (!lived) failures += 1;
        const delay = lived ? 0 : backoff(failures);
        logger.info(`Knocki event stream closed, reconnecting in ${Math.round(delay / 1000)} s`);
        scheduleReconnect(delay);
      });
    };

    connect();

    return {
      close() {
        closed = true;
        clearTimeout(retryTimer);
        retryTimer = null;
        try {
          socket?.close();
        } catch {
          // Already closing: nothing to do.
        }
        socket = null;
      },
    };
  }
}

/** Reconnection delay after `failures` consecutive failed attempts. */
export function backoff(failures) {
  return Math.min(1000 * 2 ** Math.max(failures - 1, 0), 60_000);
}
