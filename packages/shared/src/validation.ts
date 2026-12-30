export type ValidationIssue = { field: string; message: string };

export function trimEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function validateEmail(value: string): ValidationIssue[] {
  const email = trimEmail(value);
  if (!email) return [{ field: 'email', message: 'Email is required.' }];
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return [{ field: 'email', message: 'Enter a valid email address.' }];
  }
  return [];
}

export function validatePassword(password: string, confirmation?: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (password.length < 8) issues.push({ field: 'password', message: 'Password must be at least 8 characters.' });
  if (password.length > 128) issues.push({ field: 'password', message: 'Password is too long.' });
  if (confirmation !== undefined && password !== confirmation) {
    issues.push({ field: 'confirmation', message: 'Passwords do not match.' });
  }
  return issues;
}

export function validateFullName(name: string): ValidationIssue[] {
  const value = name.trim();
  if (value.length < 2 || value.length > 80) {
    return [{ field: 'full_name', message: 'Name must be between 2 and 80 characters.' }];
  }
  return [];
}

export function validateBirthDate(value: string): ValidationIssue[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return [{ field: 'birth_date', message: 'Enter a birth date.' }];
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) {
    return [{ field: 'birth_date', message: 'Enter a real birth date.' }];
  }
  if (date > new Date()) return [{ field: 'birth_date', message: 'Birth date cannot be in the future.' }];
  return [];
}

export function computedAge(birthDate: string, today = new Date()): number {
  const birth = new Date(`${birthDate}T00:00:00Z`);
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const month = today.getUTCMonth() - birth.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}
