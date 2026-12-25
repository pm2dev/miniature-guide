/** bcrypt ignores everything after this many bytes, so longer passwords are refused. */
const MAX_PASSWORD_BYTES = 72;

/** What is wrong with a new password, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters for your password.";
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return "That password is too long. Use 72 characters or fewer.";
  }
  return null;
}
