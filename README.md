# Knocki

Knocki tap sensor: trigger Gladys scenes by tapping on a surface.

_Capteur Knocki : déclenchez des scènes Gladys en tapotant une surface._

Each task of the Knocki account (a gesture bound to a "Home Assistant" action in
the Knocki app) becomes a Gladys device that receives a click on every tap, in
real time, through the Knocki cloud. Scene triggers, scene actions and a
dashboard widget come with it.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-knocki/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Knocki** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-knocki · Open in a codespace: https://codespaces.new/prohand/gladys-knocki

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-knocki:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
