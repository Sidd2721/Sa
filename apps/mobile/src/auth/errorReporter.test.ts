import assert from 'node:assert/strict';
import test from 'node:test';
import { reportMobileError, scrubMobileErrorText } from './errorReporter.js';

test('scrubMobileErrorText strips card values, names, emails, phones, and tokens', () => {
  const raw = 'Save failed for full_name="Arjuna Das" email=arjuna@example.com phone=+91-9876543210 payload={"sleep":"22:30","chanting":16,"seva_note":"Temple kitchen"} Bearer tok123';
  const scrubbed = scrubMobileErrorText(raw);
  assert.doesNotMatch(scrubbed, /Arjuna Das|arjuna@example\.com|9876543210|22:30|Temple kitchen|tok123/);

  let captured: Record<string, unknown> | undefined;
  const report = reportMobileError(new Error(raw), {
    appVersion: '1.0.4',
    supportCode: 'ABCD1234',
    source: 'mobile.window.error',
    transport: (r) => { captured = r; },
  });
  assert.equal(report.appVersion, '1.0.4');
  assert.equal(report.supportCode, 'ABCD1234');
  assert.doesNotMatch(report.message, /Arjuna Das|22:30|Temple kitchen|arjuna@example\.com/);
  assert.equal(captured?.supportCode, 'ABCD1234');
});
