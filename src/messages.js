// -----------------------------------------------------------------------------
// User-facing texts shown by the code (connection status, action results,
// widget). Multi-language objects: Gladys picks the user's language, with
// English as the fallback.
// -----------------------------------------------------------------------------

export const MESSAGES = {
  notConfigured: {
    en: 'Enter the e-mail and password of your Knocki account.',
    fr: 'Saisissez l’e-mail et le mot de passe de votre compte Knocki.',
    de: 'Geben Sie die E-Mail-Adresse und das Passwort Ihres Knocki-Kontos ein.',
    es: 'Introduzca el correo y la contraseña de su cuenta Knocki.',
  },
  invalidCredentials: {
    en: 'Knocki refused the e-mail or the password.',
    fr: 'Knocki a refusé l’e-mail ou le mot de passe.',
    de: 'Knocki hat die E-Mail-Adresse oder das Passwort abgelehnt.',
    es: 'Knocki ha rechazado el correo o la contraseña.',
  },
  unreachable: {
    en: 'Knocki cloud unreachable, new attempt in a few minutes.',
    fr: 'Cloud Knocki injoignable, nouvel essai dans quelques minutes.',
    de: 'Knocki-Cloud nicht erreichbar, neuer Versuch in wenigen Minuten.',
    es: 'Nube de Knocki inaccesible, nuevo intento en unos minutos.',
  },
  streamLost: {
    en: 'Real-time connection to Knocki lost, reconnecting…',
    fr: 'Connexion temps réel à Knocki perdue, reconnexion…',
    de: 'Echtzeitverbindung zu Knocki verloren, Wiederverbindung…',
    es: 'Conexión en tiempo real con Knocki perdida, reconectando…',
  },
  notConnected: {
    en: 'Not connected to the Knocki cloud.',
    fr: 'Non connecté au cloud Knocki.',
    de: 'Nicht mit der Knocki-Cloud verbunden.',
    es: 'No conectado a la nube de Knocki.',
  },
};

/** "Connected: N tasks found", in every language. */
export function connectedMessage(count) {
  return {
    en: `Connected to Knocki: ${count} task${count === 1 ? '' : 's'} found.`,
    fr: `Connecté à Knocki : ${count} tâche${count > 1 ? 's' : ''} trouvée${count > 1 ? 's' : ''}.`,
    de: `Mit Knocki verbunden: ${count} Aufgabe${count === 1 ? '' : 'n'} gefunden.`,
    es: `Conectado a Knocki: ${count} tarea${count === 1 ? '' : 's'} encontrada${count === 1 ? '' : 's'}.`,
  };
}

/** Toast of the widget "Refresh" button. */
export function refreshedMessage(count) {
  return {
    en: `${count} task${count === 1 ? '' : 's'}`,
    fr: `${count} tâche${count > 1 ? 's' : ''}`,
    de: `${count} Aufgabe${count === 1 ? '' : 'n'}`,
    es: `${count} tarea${count === 1 ? '' : 's'}`,
  };
}
