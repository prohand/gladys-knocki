// -----------------------------------------------------------------------------
// Knocki service: the bridge between the Knocki cloud and Gladys.
//
//   start(config)  log in, link the account, list the tasks, publish one
//                  device per task, then listen to the real-time stream;
//   on a tap       publish a click on the task device and fire the
//                  `knock_detected` scene trigger;
//   on a task      created / updated / deleted in the Knocki app: re-publish
//                  the devices and fire `task_changed`;
//   on the stream  lost for more than a minute: report it (connection status,
//                  `cloud_connection_changed`), and again once it is back.
//
// index.js owns the SDK wiring; the scene actions, the widget and the manifest
// action read and drive this service.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials, normalizeConfig } from './config.js';
import { buildDiscoveredDevices, SCENE_TRIGGERS } from './devices/index.js';
import { CLICK, FEATURE, taskExternalIds, taskPlatformId } from './devices/knockiTask.js';
import { KnockiAuthError, KnockiClient, KNOCKI_EVENTS } from './knocki.js';
import { MESSAGES, connectedMessage } from './messages.js';
import { createStateStore, emptyState } from './state.js';
import { WIDGET_KEYS } from './widgets.js';

const logger = createLogger({ name: 'knocki' });

// The gateway closes the stream every 10 minutes of silence and reconnects at
// once: only a stream down for longer than this is reported to the user.
export const DISCONNECT_GRACE_MS = 60_000;
// Next login attempt after the Knocki cloud could not be reached.
export const LOGIN_RETRY_MS = 2 * 60_000;
// Log in again after this many consecutive failed stream attempts (the token
// may have expired: the gateway refuses the upgrade without saying why).
export const RELOGIN_AFTER_FAILURES = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RECENT_KNOCKS = 1000;

export const SERVICE_STATUS = {
  IDLE: 'idle',
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  NOT_CONFIGURED: 'not_configured',
  AUTH_ERROR: 'auth_error',
  UNREACHABLE: 'unreachable',
};

export const TASK_CHANGES = {
  [KNOCKI_EVENTS.CREATED]: 'added',
  [KNOCKI_EVENTS.UPDATED]: 'updated',
  [KNOCKI_EVENTS.DELETED]: 'removed',
};

export class KnockiService {
  /**
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
   * @param {object} [options]
   * @param {() => KnockiClient} [options.createClient]
   * @param {ReturnType<typeof createStateStore>} [options.store]
   * @param {() => number} [options.now]
   */
  constructor(
    gladys,
    { createClient = () => new KnockiClient(), store = createStateStore(), now = Date.now } = {},
  ) {
    this.gladys = gladys;
    this.createClient = createClient;
    this.store = store;
    this.now = now;

    this.config = normalizeConfig();
    this.status = SERVICE_STATUS.IDLE;
    this.tasks = [];
    this.client = null;
    this.stream = null;
    this.streamConnected = false;
    this.streamOpenedOnce = false;
    this.disconnectTimer = null;
    this.disconnectAnnounced = false;
    this.retryTimer = null;
    // Bumped by every start/stop: an older start that resolves late sees it
    // and gives up, so two quick config saves never leave two streams.
    this.generation = 0;

    this.history = emptyState();
    this.historyLoaded = null;
  }

  // --- Lifecycle -------------------------------------------------------------

  async loadHistory() {
    this.historyLoaded ??= this.store.load().then((history) => {
      this.history = history;
    });
    return this.historyLoaded;
  }

  /** (Re)start with this configuration. Never throws: failures are reported. */
  async start(config) {
    this.stop();
    const generation = this.generation;
    this.config = config;
    await this.loadHistory();

    if (!hasCredentials(config)) {
      this.status = SERVICE_STATUS.NOT_CONFIGURED;
      this.tasks = [];
      await this.publishDevices();
      await this.reportStatus(false, MESSAGES.notConfigured);
      this.refreshWidgets();
      return;
    }

    this.status = SERVICE_STATUS.CONNECTING;
    const client = this.createClient();
    try {
      await client.login(config.email, config.password);
      try {
        await client.link();
      } catch (err) {
        // Best effort, like a link already in place: the task list says more.
        logger.warn(`Knocki account link failed: ${err.message}`);
      }
      const tasks = await client.getTasks();
      if (generation !== this.generation) return;
      this.client = client;
      this.tasks = tasks;
      this.status = SERVICE_STATUS.CONNECTED;
      logger.info(`Connected to Knocki: ${tasks.length} task(s)`);
      await this.publishDevices();
      await this.reportStatus(true);
      this.openStream(generation);
    } catch (err) {
      if (generation !== this.generation) return;
      if (err instanceof KnockiAuthError) {
        this.status = SERVICE_STATUS.AUTH_ERROR;
        logger.error('Knocki refused the credentials');
        await this.reportStatus(false, MESSAGES.invalidCredentials);
      } else {
        this.status = SERVICE_STATUS.UNREACHABLE;
        logger.warn(`Knocki login failed: ${err.message}`);
        await this.reportStatus(false, MESSAGES.unreachable);
        this.retryTimer = setTimeout(() => {
          this.retryTimer = null;
          this.start(this.config);
        }, LOGIN_RETRY_MS);
      }
    }
    this.refreshWidgets();
  }

  /** Close the stream and cancel every timer. */
  stop() {
    this.generation += 1;
    clearTimeout(this.retryTimer);
    clearTimeout(this.disconnectTimer);
    this.retryTimer = null;
    this.disconnectTimer = null;
    this.stream?.close();
    this.stream = null;
    this.client = null;
    this.streamConnected = false;
    this.streamOpenedOnce = false;
    this.disconnectAnnounced = false;
    this.status = SERVICE_STATUS.IDLE;
  }

  /**
   * Gladys (re)connected. A new configuration restarts the service; the same
   * one only re-publishes what Gladys may have missed while disconnected.
   */
  async resync(config) {
    const sameAccount =
      config.email === this.config.email && config.password === this.config.password;
    if (!sameAccount || this.status === SERVICE_STATUS.IDLE) {
      await this.start(config);
      return;
    }
    this.config = config;
    if (this.status === SERVICE_STATUS.CONNECTED) {
      await this.publishDevices();
      if (this.disconnectAnnounced) {
        await this.reportStatus(false, MESSAGES.streamLost);
      } else {
        await this.reportStatus(true);
      }
    }
    this.refreshWidgets();
  }

  // --- Real-time stream ------------------------------------------------------

  openStream(generation) {
    this.stream = this.client.openEventStream({
      onEvent: (event) => {
        if (generation !== this.generation) return;
        this.handleEvent(event).catch((err) => logger.error('Knocki event failed', err));
      },
      onOpen: () => {
        if (generation !== this.generation) return;
        this.onStreamOpen().catch((err) => logger.error('Stream open handling failed', err));
      },
      onClose: () => {
        if (generation !== this.generation) return;
        this.onStreamClose();
      },
      beforeReconnect: async (failures) => {
        if (generation !== this.generation) return;
        if (failures > 0 && failures % RELOGIN_AFTER_FAILURES === 0) {
          await this.relogin(generation);
        }
      },
    });
  }

  async onStreamOpen() {
    this.streamConnected = true;
    clearTimeout(this.disconnectTimer);
    this.disconnectTimer = null;
    const reconnection = this.streamOpenedOnce;
    this.streamOpenedOnce = true;
    if (this.disconnectAnnounced) {
      this.disconnectAnnounced = false;
      await this.reportStatus(true);
      await this.fireSceneEvent(SCENE_TRIGGERS.CLOUD_CONNECTION_CHANGED, { status: 'connected' });
    }
    if (reconnection) {
      // Tasks may have changed while the stream was down: re-read them.
      try {
        await this.refreshTasks();
      } catch (err) {
        logger.warn(`Task refresh after reconnection failed: ${err.message}`);
      }
    }
    this.refreshWidgets();
  }

  onStreamClose() {
    this.streamConnected = false;
    if (this.disconnectTimer || this.disconnectAnnounced) return;
    const generation = this.generation;
    this.disconnectTimer = setTimeout(async () => {
      this.disconnectTimer = null;
      if (generation !== this.generation || this.streamConnected) return;
      this.disconnectAnnounced = true;
      logger.warn('Knocki real-time stream down for more than a minute');
      await this.reportStatus(false, MESSAGES.streamLost);
      await this.fireSceneEvent(SCENE_TRIGGERS.CLOUD_CONNECTION_CHANGED, {
        status: 'disconnected',
      });
      this.refreshWidgets();
    }, DISCONNECT_GRACE_MS);
  }

  async relogin(generation) {
    try {
      await this.client.login(this.config.email, this.config.password);
      logger.info('Logged in to Knocki again');
    } catch (err) {
      if (generation !== this.generation) return;
      if (err instanceof KnockiAuthError) {
        // The password changed on the Knocki side: stop until the user fixes it.
        this.stop();
        this.status = SERVICE_STATUS.AUTH_ERROR;
        await this.reportStatus(false, MESSAGES.invalidCredentials);
        this.refreshWidgets();
      }
      throw err;
    }
  }

  // --- Knocki events ---------------------------------------------------------

  async handleEvent({ type, task }) {
    if (type === KNOCKI_EVENTS.TRIGGERED) {
      await this.onKnock(task);
      return;
    }
    const change = TASK_CHANGES[type];
    if (!change) return;
    const platformId = taskPlatformId(task);
    const others = this.tasks.filter((known) => taskPlatformId(known) !== platformId);
    this.tasks = change === 'removed' ? others : [...others, task];
    logger.info(`Knocki task ${change}: ${task.name}`);
    await this.publishDevices();
    await this.fireSceneEvent(SCENE_TRIGGERS.TASK_CHANGED, { change, task_name: task.name });
    this.refreshWidgets();
  }

  async onKnock(task) {
    const platformId = taskPlatformId(task);
    const known = this.tasks.find((candidate) => taskPlatformId(candidate) === platformId);
    if (!known) {
      // A task created while the stream was down: it exists, show it.
      this.tasks = [...this.tasks, task];
      await this.publishDevices();
    }
    const current = known ?? task;
    const ids = taskExternalIds(this.gladys, current);
    const at = this.now();
    logger.info(`Knock on "${current.name}"`);

    this.history.lastKnocks[platformId] = new Date(at).toISOString();
    this.history.recentKnocks = [
      ...this.history.recentKnocks.filter((time) => at - time < DAY_MS),
      at,
    ].slice(-MAX_RECENT_KNOCKS);
    await this.store.save(this.history);

    try {
      await this.gladys.publishState(ids.feature(FEATURE.KNOCK), CLICK);
    } catch (err) {
      // E.g. the device is not created in Gladys yet: the scene event still goes.
      logger.warn(`Knock state not published: ${err.message}`);
    }
    // One event per tap: a human gesture, far below the 300 events/minute cap.
    await this.fireSceneEvent(SCENE_TRIGGERS.KNOCK_DETECTED, {
      device: ids.device,
      task_name: current.name,
      knocki_device: current.knockiDevice,
    });
    this.refreshWidgets();
  }

  // --- Commands (manifest action, scene actions, widget) ---------------------

  /** Re-read the task list from the Knocki cloud and re-publish the devices. */
  async refreshTasks() {
    if (!this.client || this.status !== SERVICE_STATUS.CONNECTED) {
      throw new Error('Not connected to the Knocki cloud');
    }
    const generation = this.generation;
    const tasks = await this.client.getTasks();
    if (generation !== this.generation) {
      throw new Error('The Knocki connection restarted meanwhile');
    }
    this.tasks = tasks;
    await this.publishDevices();
    this.refreshWidgets();
    return tasks;
  }

  /**
   * Manifest action: check the credentials against the Knocki cloud and say
   * how many tasks were found; (re)start the service when it was not running.
   */
  async testConnection() {
    if (!hasCredentials(this.config)) {
      return MESSAGES.notConfigured;
    }
    if (this.status !== SERVICE_STATUS.CONNECTED) {
      await this.start(this.config);
      if (this.status === SERVICE_STATUS.AUTH_ERROR) return MESSAGES.invalidCredentials;
      if (this.status !== SERVICE_STATUS.CONNECTED) return MESSAGES.unreachable;
      return connectedMessage(this.tasks.length);
    }
    try {
      const tasks = await this.refreshTasks();
      return connectedMessage(tasks.length);
    } catch (err) {
      if (err instanceof KnockiAuthError) return MESSAGES.invalidCredentials;
      return MESSAGES.unreachable;
    }
  }

  // --- Read model (widget, scene actions) ------------------------------------

  /** Tasks with their device external_id and last knock (ISO date or null). */
  taskSummaries() {
    return this.tasks.map((task) => ({
      task,
      externalId: taskExternalIds(this.gladys, task).device,
      lastKnockAt: this.history.lastKnocks[taskPlatformId(task)] ?? null,
    }));
  }

  /**
   * The most recent knock — of one task (its device external_id) or of any —
   * as `{ task, at }` (`at` in ms), or null when none was seen.
   */
  lastKnock(externalId) {
    let latest = null;
    for (const summary of this.taskSummaries()) {
      if (externalId && summary.externalId !== externalId) continue;
      if (!summary.lastKnockAt) continue;
      const at = Date.parse(summary.lastKnockAt);
      if (!latest || at > latest.at) latest = { task: summary.task, at };
    }
    return latest;
  }

  /** Knocks over the last 24 hours. */
  knocksLastDay() {
    const now = this.now();
    return this.history.recentKnocks.filter((time) => now - time < DAY_MS).length;
  }

  // --- Gladys helpers --------------------------------------------------------

  async publishDevices() {
    try {
      await this.gladys.publishDiscoveredDevices(buildDiscoveredDevices(this.gladys, this.tasks));
    } catch (err) {
      logger.error('Publishing the Knocki tasks failed', err);
    }
  }

  async reportStatus(connected, message) {
    try {
      await this.gladys.setConnectionStatus(connected, message);
    } catch (err) {
      logger.warn(`Connection status not reported: ${err.message}`);
    }
  }

  async fireSceneEvent(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.warn(`Scene event ${key} not accepted: ${err.message}`);
    }
  }

  /** Nudge the dashboard widgets: their content changed. */
  refreshWidgets() {
    for (const key of WIDGET_KEYS) {
      try {
        this.gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.debug(`Widget refresh skipped: ${err.message}`);
      }
    }
  }
}
