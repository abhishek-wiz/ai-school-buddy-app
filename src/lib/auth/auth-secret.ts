export function getAuthSecret(): string {
  const configured = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured;
  }

  // Keep local development stable even when env is not configured.
  if (process.env.NODE_ENV !== "production") {
    return "dev-only-auth-secret-change-me";
  }

  throw new Error("AUTH_SECRET or NEXTAUTH_SECRET must be configured in production.");
}
