# Knocki

Knocki turns any surface (a table, a wall, a door) into a remote control: tap a pattern on it, and a Gladys scene starts. This integration connects Gladys to your Knocki account through the Knocki cloud, and receives each gesture in real time.

## Before you start

- A Knocki sensor, set up in the **Knocki** mobile app.
- In the app, for each gesture Gladys should receive, add a **Home Assistant** action to it (Gladys uses the same relay as Home Assistant). Each such _task_ becomes a device in Gladys, named after the task.
- An Internet connection: Knocki has no local API, every gesture goes through the Knocki cloud.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Knocki** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

1. Open the **Configuration** tab of the integration.
2. Enter the **e-mail** and the **password** of your Knocki account, then save.
3. Click **Test the connection**: the integration says how many tasks it found.

The connection status at the top of the screen tells whether the Knocki cloud accepted the credentials. If the real-time link to Knocki is lost for more than a minute, the status says so until it comes back.

## Devices

Open the **Discovery** tab: each Knocki task is listed as a device with a **Knock** feature (a button). Add the ones you want. Every time someone taps the gesture, the device receives a click: use it in a scene with the standard **Device state** trigger, or with the Knocki triggers below.

A task added in the Knocki app shows up by itself (or after a **Refresh** of the Discovery tab). Renaming a task keeps the same device.

## Scenes and dashboards

Scene triggers:

- **Knocki gesture tapped**: someone tapped a task. Filter on one task, or leave it empty for all. Variables: the task name and the Knocki sensor id.
- **Knocki task changed**: a task was added, renamed or removed in the Knocki app. Filter on the kind of change.
- **Knocki cloud connection changed**: the real-time link to Knocki was lost for more than a minute, or came back.

Scene actions:

- **Refresh the Knocki tasks**: re-reads the task list. Output: the number of tasks.
- **Get the last Knocki knock**: when a task (or any task) was last tapped. Outputs: whether a knock was seen, the task name, and the seconds since the knock (-1 when none).

Dashboard widget **Knocki**: knocks over the last 24 hours, the number of tasks, the tasks with the date of their last knock, the Knocki cloud connection, and a **Refresh** button.

## Privacy

Your Knocki password is only sent to the Knocki cloud, to log in. The date of the last knock of each task is kept in the integration's data volume so the widget survives a restart.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-knocki/issues).
