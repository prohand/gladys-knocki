# Knocki

Knocki macht jede Oberfläche (einen Tisch, eine Wand, eine Tür) zur Fernbedienung: Klopfen Sie ein Muster darauf, und eine Gladys-Szene startet. Diese Integration verbindet Gladys über die Knocki-Cloud mit Ihrem Knocki-Konto und empfängt jede Geste in Echtzeit.

## Bevor Sie beginnen

- Ein Knocki-Sensor, eingerichtet mit der mobilen **Knocki**-App.
- Fügen Sie in der App jeder Geste, die Gladys empfangen soll, eine **Home Assistant**-Aktion hinzu (Gladys nutzt dasselbe Relais wie Home Assistant). Jede dieser _Aufgaben_ wird ein Gerät in Gladys, benannt nach der Aufgabe.
- Eine Internetverbindung: Knocki hat keine lokale API, jede Geste läuft über die Knocki-Cloud.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store der externen Integrationen.
2. Suchen Sie **Knocki** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

1. Öffnen Sie den Reiter **Konfiguration** der Integration.
2. Geben Sie die **E-Mail-Adresse** und das **Passwort** Ihres Knocki-Kontos ein und speichern Sie.
3. Klicken Sie auf **Verbindung testen**: Die Integration zeigt an, wie viele Aufgaben sie gefunden hat.

Der Verbindungsstatus oben auf dem Bildschirm zeigt, ob die Knocki-Cloud die Zugangsdaten akzeptiert hat. Geht die Echtzeitverbindung zu Knocki länger als eine Minute verloren, zeigt der Status dies an, bis sie zurück ist.

## Geräte

Öffnen Sie den Reiter **Erkennung**: Jede Knocki-Aufgabe erscheint als Gerät mit einer Funktion **Knock** (ein Taster). Fügen Sie die gewünschten hinzu. Jedes Mal, wenn jemand die Geste klopft, erhält das Gerät einen Klick: Nutzen Sie ihn in einer Szene mit dem Standardauslöser **Gerätezustand** oder mit den Knocki-Auslösern unten.

Eine in der Knocki-App hinzugefügte Aufgabe erscheint von selbst (oder nach **Aktualisieren** im Reiter Erkennung). Das Umbenennen einer Aufgabe behält dasselbe Gerät.

## Szenen und Dashboards

Szenenauslöser:

- **Knocki-Geste geklopft**: Jemand hat eine Aufgabe geklopft. Filtern Sie nach einer Aufgabe oder lassen Sie das Feld für alle leer. Variablen: der Name der Aufgabe und die Kennung des Knocki-Sensors.
- **Knocki-Aufgabe geändert**: Eine Aufgabe wurde in der Knocki-App hinzugefügt, umbenannt oder entfernt. Filtern Sie nach der Art der Änderung.
- **Verbindung zur Knocki-Cloud geändert**: Die Echtzeitverbindung zu Knocki war länger als eine Minute getrennt oder ist zurück.

Szenenaktionen:

- **Knocki-Aufgaben aktualisieren**: liest die Aufgabenliste neu ein. Ergebnis: die Anzahl der Aufgaben.
- **Letztes Knocki-Klopfen abrufen**: wann eine Aufgabe (oder irgendeine) zuletzt geklopft wurde. Ergebnisse: ob ein Klopfen erkannt wurde, der Name der Aufgabe und die Sekunden seit dem Klopfen (-1, wenn keines).

Dashboard-Widget **Knocki**: das Klopfen der letzten 24 Stunden, die Anzahl der Aufgaben, die Aufgaben mit dem Datum ihres letzten Klopfens, die Verbindung zur Knocki-Cloud und eine Schaltfläche **Aktualisieren**.

## Datenschutz

Ihr Knocki-Passwort wird nur an die Knocki-Cloud gesendet, um sich anzumelden. Das Datum des letzten Klopfens jeder Aufgabe wird im Datenvolume der Integration gespeichert, damit das Widget einen Neustart übersteht.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-knocki/issues).
