const reasonText: Record<string, string> = {
  "session-required":
    "Your session is missing or expired. Sign in to continue to your school's workspace.",
  CredentialsSignin:
    "We could not verify your credentials. Double-check your email and password and try again.",
};

const defaultGuidance =
  "Sign in with your school credentials to access tenant-protected features.";

export function getSignInGuidance(reason?: string, error?: string): string {
  if (reason && reasonText[reason]) {
    return reasonText[reason];
  }

  if (error && reasonText[error]) {
    return reasonText[error];
  }

  return defaultGuidance;
}
