// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `knocki_status` puts the essentials of the integration on the dashboard:
// knocks of the last 24 hours, number of tasks, the tasks with the date of
// their last knock (the core formats the date in the viewer's language and
// time zone), the state of the Knocki cloud connection, and a "Refresh"
// button that re-reads the task list.
//
// Each entry of WIDGETS is keyed by the widget `key` declared in the manifest
// and exposes:
//   - get(service, { settings, language, units }): the content, registered by
//     index.js with `gladys.onWidgetGet(key, ...)`;
//   - action(service, { actionKey, params, settings }): a tapped `button`,
//     registered with `gladys.onWidgetAction`.
// The service nudges the widget (requestWidgetRefresh) on every knock, task
// change and connection change: the TTL is only a safety net.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { MESSAGES, refreshedMessage } from './messages.js';

const logger = createLogger({ name: 'widgets' });

export const KNOCKI_STATUS_WIDGET = 'knocki_status';
export const WIDGET_KEYS = [KNOCKI_STATUS_WIDGET];

export const KNOCKI_STATUS_ACTIONS = { REFRESH: 'refresh' };

// A `list` card-list shows 8 rows at most.
const MAX_LISTED_TASKS = 8;

const TEXT = {
  knocks: {
    en: 'Knocks (24 h)',
    fr: 'Gestes (24 h)',
    de: 'Klopfen (24 Std.)',
    es: 'Toques (24 h)',
  },
  tasks: { en: 'Tasks', fr: 'Tâches', de: 'Aufgaben', es: 'Tareas' },
  cloud: { en: 'Knocki cloud', fr: 'Cloud Knocki', de: 'Knocki-Cloud', es: 'Nube de Knocki' },
  lastKnock: { en: 'Last knock', fr: 'Dernier geste', de: 'Letztes Klopfen', es: 'Último toque' },
  noKnock: {
    en: 'No knock yet',
    fr: 'Aucun geste encore',
    de: 'Noch kein Klopfen',
    es: 'Ningún toque todavía',
  },
  noTask: {
    en: 'No task yet. In the Knocki app, bind a gesture to a "Home Assistant" action: it shows up here.',
    fr: 'Aucune tâche. Dans l’app Knocki, associez un geste à une action « Home Assistant » : elle apparaîtra ici.',
    de: 'Noch keine Aufgabe. Verknüpfen Sie in der Knocki-App eine Geste mit einer „Home Assistant“-Aktion: Sie erscheint hier.',
    es: 'Ninguna tarea. En la app Knocki, asocie un gesto a una acción «Home Assistant»: aparecerá aquí.',
  },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
};

const STATUS = {
  connected: {
    value: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
    color: WIDGET_COLORS.SUCCESS,
  },
  reconnecting: {
    value: {
      en: 'Reconnecting…',
      fr: 'Reconnexion…',
      de: 'Wiederverbindung…',
      es: 'Reconectando…',
    },
    color: WIDGET_COLORS.WARNING,
  },
  connecting: {
    value: { en: 'Connecting…', fr: 'Connexion…', de: 'Verbindung…', es: 'Conectando…' },
    color: WIDGET_COLORS.INFO,
  },
  not_configured: {
    value: {
      en: 'Not configured',
      fr: 'Non configuré',
      de: 'Nicht eingerichtet',
      es: 'Sin configurar',
    },
    color: WIDGET_COLORS.NEUTRAL,
  },
  auth_error: {
    value: {
      en: 'Invalid credentials',
      fr: 'Identifiants refusés',
      de: 'Ungültige Zugangsdaten',
      es: 'Credenciales no válidas',
    },
    color: WIDGET_COLORS.DANGER,
  },
  unreachable: {
    value: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
    color: WIDGET_COLORS.DANGER,
  },
};

/** How the connection reads in the status row. */
export function connectionStatus(service) {
  switch (service.status) {
    case 'connected':
      return service.disconnectAnnounced ? STATUS.reconnecting : STATUS.connected;
    case 'not_configured':
    case 'auth_error':
    case 'unreachable':
      return STATUS[service.status];
    default:
      return STATUS.connecting;
  }
}

/** Tasks, most recently knocked first, then never knocked ones by name. */
function sortedTasks(service) {
  return service.taskSummaries().sort((a, b) => {
    if (a.lastKnockAt && b.lastKnockAt) return b.lastKnockAt.localeCompare(a.lastKnockAt);
    if (a.lastKnockAt || b.lastKnockAt) return a.lastKnockAt ? -1 : 1;
    return a.task.name.localeCompare(b.task.name);
  });
}

export const WIDGETS = {
  [KNOCKI_STATUS_WIDGET]: {
    async get(service) {
      logger.debug(`onWidgetGet <- ${KNOCKI_STATUS_WIDGET}`);
      const tasks = sortedTasks(service);
      const components = [
        { type: 'value', label: TEXT.knocks, icon: 'activity', value: service.knocksLastDay() },
        { type: 'value', label: TEXT.tasks, icon: 'list', value: tasks.length },
      ];
      if (tasks.length > 0) {
        components.push({
          type: 'card-list',
          display: 'list',
          items: tasks
            .slice(0, MAX_LISTED_TASKS)
            .map(({ task, lastKnockAt }) =>
              lastKnockAt
                ? { title: task.name, subtitle: TEXT.lastKnock, date: lastKnockAt }
                : { title: task.name, subtitle: TEXT.noKnock },
            ),
        });
      } else if (service.status === 'connected') {
        components.push({ type: 'text', variant: 'body', text: TEXT.noTask });
      }
      components.push({
        type: 'status',
        items: [{ label: TEXT.cloud, icon: 'cloud', ...connectionStatus(service) }],
      });
      if (service.status === 'connected') {
        components.push({
          type: 'button',
          label: TEXT.refresh,
          icon: 'refresh-cw',
          style: 'secondary',
          action: { key: KNOCKI_STATUS_ACTIONS.REFRESH },
        });
      }
      return { ttl_seconds: 300, components };
    },

    // Resolves the toast; after it the core refetches the content.
    async action(service, { actionKey }) {
      logger.info(`onWidgetAction <- ${KNOCKI_STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== KNOCKI_STATUS_ACTIONS.REFRESH) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      if (service.status !== 'connected') {
        return MESSAGES.notConnected;
      }
      const tasks = await service.refreshTasks();
      return refreshedMessage(tasks.length);
    },
  },
};
