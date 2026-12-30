import test from 'node:test';
import assert from 'node:assert/strict';
const mod = await import('../src/validation.ts');

test('normalizes email and validates matching passwords', () => {
  assert.equal(mod.trimEmail('  USER@Example.COM '), 'user@example.com');
  assert.equal(mod.validateEmail('bad').length, 1);
  assert.equal(mod.validatePassword('password', 'different').length, 1);
  assert.equal(mod.validatePassword('password', 'password').length, 0);
});

test('rejects empty or overlong names', () => {
  assert.equal(mod.validateFullName(' ').length, 1);
  assert.equal(mod.validateFullName('A valid name').length, 0);
  assert.equal(mod.validateFullName('x'.repeat(81)).length, 1);
});
