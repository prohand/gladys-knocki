# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-22

### Added

- First version of the Knocki integration, created from the Gladys JavaScript template.
- Connection to the Knocki cloud with the e-mail and password of the Knocki account, and a "Test the connection" button.
- One device per Knocki task (a gesture bound to a "Home Assistant" action in the Knocki app), with a `Knock` button feature that receives a click on every tap, in real time.
- Scene triggers: `knock_detected` (a gesture was tapped), `task_changed` (a task was added, renamed or removed) and `cloud_connection_changed` (the real-time link to Knocki was lost for over a minute, or came back).
- Scene actions: `refresh_tasks` (re-read the tasks, outputs their count) and `get_last_knock` (when a task was last tapped).
- Dashboard widget `knocki_status`: knocks over 24 hours, tasks with their last knock, cloud connection and a Refresh button.
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).
- The manifest declares the `cloud` transport only: Knocki has no local API.

### Removed

- The example devices, the Open-Meteo weather driver and the demo scene trigger, scene action and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-knocki/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-knocki/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-knocki/releases/tag/v1.1.0
