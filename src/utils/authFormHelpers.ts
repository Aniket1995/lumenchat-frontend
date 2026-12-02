/**
 * Shared form validation and error-extraction helpers for authentication forms.
 */

import { ApiClientError } from "../api/client";

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Seeded backend demo credentials for one-click login testing. */
export const DEMO_ACCOUNT_CREDENTIALS = {
  email: "demo@example.com",
  password: "DemoPass123!",
} as const;

/**
 * Validate and normalize an email string, returning an error message or `null`.
 */
export function validateEmailInput(rawEmail: string): string | null {
  const trimmed = rawEmail.trim();
  if (!trimmed) {
    return "Email is required.";
  }
  if (!EMAIL_FORMAT_REGEX.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return null;
}

/**
 * Extract a user-facing error message from an `ApiClientError` or unknown error.
 */
export function extractErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    return error.detail || fallback;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return fallback;
}
