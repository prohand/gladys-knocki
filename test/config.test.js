import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG, hasCredentials } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig trims the e-mail and keeps the password as typed', () => {
  const config = normalizeConfig({ email: '  me@example.com ', password: ' pa ss ' });
  assert.equal(config.email, 'me@example.com');
  assert.equal(config.password, ' pa ss ');
});

test('normalizeConfig ignores values that are not strings', () => {
  const config = normalizeConfig({ email: 42, password: null });
  assert.equal(config.email, '');
  assert.equal(config.password, '');
});

test('hasCredentials needs both the e-mail and the password', () => {
  assert.equal(hasCredentials(normalizeConfig()), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c' })), false);
  assert.equal(hasCredentials(normalizeConfig({ email: 'a@b.c', password: 'x' })), true);
});
