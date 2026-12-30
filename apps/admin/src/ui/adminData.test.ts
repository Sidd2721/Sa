import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  findDisallowedBodyLinks,
  formatStaffError,
  isTestOnlyPreviewAllowed,
  parseBulkInviteCsv,
  validateHttpsLink,
} from './adminData.js';
import { reportClientError } from '@sadhana/shared';

describe('admin preview guard', () => {
  it('is false when window is absent or in non-preview runtime', () => {
    assert.equal(isTestOnlyPreviewAllowed(), false);
  });
});

describe('announcement link and content validation', () => {
  it('accepts https links and rejects http or javascript links', () => {
    assert.equal(validateHttpsLink('https://example.org/notes?a=1'), 'https://example.org/notes?a=1');
    assert.equal(validateHttpsLink('   '), null);
    assert.throws(() => validateHttpsLink('http://example.org/insecure'), /https:\/\//);
    assert.throws(() => validateHttpsLink('javascript:alert(1)'), /https:\/\//);
  });

  it('allows plain text with https links and blocks HTML or non-https links in body', () => {
    assert.equal(findDisallowedBodyLinks('Join us at https://example.org/meeting at 7 PM IST.'), null);
    assert.match(findDisallowedBodyLinks('See http://example.org/bad') ?? '', /https:\/\//);
    assert.match(findDisallowedBodyLinks('<script>alert(1)</script>') ?? '', /HTML/);
  });
});

describe('CSV bulk invite parser', () => {
  const centers = [{ id: 'c1', name: 'Mumbai Center' }];
  const batches = [
    { id: 'b1', centerId: 'c1', name: 'Batch A', excludeFromAverages: false },
    { id: 'b2', centerId: 'c2', name: 'Other Batch', excludeFromAverages: false },
  ];

  it('skips header row, handles quoted names, normalizes emails, and matches batch in center', () => {
    const csv = [
      'email,center,batch',
      '  Devotee1@Example.ORG , "Mumbai Center", Batch A',
      'bad@example.org, Mumbai Center, Other Batch',
    ].join('\n');
    const rows = parseBulkInviteCsv(csv, centers, batches);
    assert.equal(rows.length, 2);
    assert.equal(rows[0]!.email, 'devotee1@example.org');
    assert.equal(rows[0]!.centerId, 'c1');
    assert.equal(rows[0]!.batchId, 'b1');
    assert.equal(rows[1]!.centerId, 'c1');
    assert.equal(rows[1]!.batchId, null);
  });
});

describe('staff error formatting', () => {
  it('translates backend error codes to plain English', () => {
    assert.match(formatStaffError(new Error('guardian_confirmation_required'), 'fallback'), /under-18/i);
    assert.match(formatStaffError(new Error('cross_center_denied'), 'fallback'), /own center/i);
    assert.match(formatStaffError(new Error('staff_aal2_required'), 'fallback'), /TOTP/i);
  });
});

describe('admin deployment privacy & headers', () => {
  it('includes noindex meta and Vercel security + cache headers', () => {
    const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
    assert.match(html, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*\/>/i);

    const vercelRaw = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
    const vercel = JSON.parse(vercelRaw) as {
      rewrites: Array<{ source: string; destination: string }>;
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    assert.equal(vercel.rewrites[0]?.destination, '/index.html');
    const allHeaders = vercel.headers.flatMap((h) => h.headers);
    assert.ok(allHeaders.some((h) => h.key === 'X-Robots-Tag' && h.value === 'noindex, nofollow'));
    assert.ok(allHeaders.some((h) => h.key === 'X-Frame-Options' && h.value === 'DENY'));
    assert.ok(allHeaders.some((h) => h.key === 'Content-Security-Policy' && h.value.includes("frame-ancestors 'none'")));
    assert.ok(allHeaders.some((h) => h.key === 'Cache-Control' && h.value.includes('no-cache')));
    assert.ok(allHeaders.some((h) => h.key === 'Cache-Control' && h.value.includes('immutable')));
  });
});

describe('admin PII-free error reporting', () => {
  it('wires error and unhandledrejection listeners in main.tsx and scrubs PII', () => {
    const mainSource = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
    assert.match(mainSource, /addEventListener\(['"]error['"]/);
    assert.match(mainSource, /addEventListener\(['"]unhandledrejection['"]/);
    assert.match(mainSource, /reportClientError/);

    const captured: string[] = [];
    reportClientError(new Error('Failed for devotee@example.org +919876543210'), {
      source: 'admin-web',
      appVersion: '1.0.0',
      transport: (r) => captured.push(JSON.stringify(r)),
    });
    assert.equal(captured.length, 1);
    assert.ok(!captured[0]!.includes('devotee@example.org'));
    assert.ok(!captured[0]!.includes('9876543210'));
  });
});
