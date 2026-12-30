import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isTestOnlyPreviewAllowed } from './adminData.js';

describe('admin preview guard', () => {
  it('is false when window is absent or in non-preview runtime', () => {
    assert.equal(isTestOnlyPreviewAllowed(), false);
  });
});
