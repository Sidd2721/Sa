import assert from 'node:assert/strict';
import test from 'node:test';
import { exchangeNativeGoogleToken, type AuthIntent, type NativeGoogleBridge } from './client.js';

test('native Google exchange forwards the raw nonce to Google and Supabase', async () => {
  const intent: AuthIntent = { provider: 'google-native', nonce: 'nonce-for-this-attempt' };
  const calls: Array<Record<string, string>> = [];
  const bridge: NativeGoogleBridge = {
    async signIn(options) {
      calls.push(options);
      return { idToken: 'test-only-google-id-token' };
    },
  };
  let supabaseCall: Record<string, string> | undefined;
  const client = {
    auth: {
      async signInWithIdToken(input: { provider: string; token: string; nonce: string }) {
        supabaseCall = input;
        return { error: null };
      },
    },
  } as never;

  await exchangeNativeGoogleToken(client, bridge, intent, 'test-web-client.apps.googleusercontent.com');

  assert.deepEqual(calls, [{
    serverClientId: 'test-web-client.apps.googleusercontent.com',
    nonce: 'nonce-for-this-attempt',
  }]);
  assert.deepEqual(supabaseCall, {
    provider: 'google',
    token: 'test-only-google-id-token',
    nonce: 'nonce-for-this-attempt',
  });
});

test('native Google exchange fails closed when the Test Web client ID is absent', async () => {
  const intent: AuthIntent = { provider: 'google-native', nonce: 'nonce' };
  const bridge: NativeGoogleBridge = { async signIn() { return { idToken: 'unused' }; } };
  const client = { auth: { signInWithIdToken: async () => ({ error: null }) } } as never;

  await assert.rejects(
    exchangeNativeGoogleToken(client, bridge, intent, ''),
    /GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED/,
  );
});
