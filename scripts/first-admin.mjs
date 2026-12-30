#!/usr/bin/env node

const required = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'FIRST_ADMIN_USER_ID'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`BLOCKED: set ${missing.join(', ')} in the deployment environment; never commit them.`);
  process.exitCode = 2;
} else {
  console.error('NOT RUN: this script requires an owner-approved TEST project and explicit execution.');
  process.exitCode = 3;
}
