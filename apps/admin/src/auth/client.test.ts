import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { toTotpQrDataUrl } from './client.js';

describe('TOTP QR formatting', () => {
  it('converts raw SVG into a data URL and preserves existing data URLs', () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>';
    const encoded = toTotpQrDataUrl(svg);
    assert.ok(encoded.startsWith('data:image/svg+xml;utf-8,'));
    assert.equal(toTotpQrDataUrl(encoded), encoded);
  });
});
