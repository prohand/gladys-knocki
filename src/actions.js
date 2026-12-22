// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen, keyed by the
// action `key` declared in the manifest `actions` field. The resolved
// multi-language message is shown under the button.
// -----------------------------------------------------------------------------

export const ACTIONS = {
  test_connection: (service) => service.testConnection(),
};
