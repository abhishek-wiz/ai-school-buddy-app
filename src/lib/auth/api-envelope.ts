export const AUTH_ERROR_CODES = {
  unauthenticated: "unauthenticated",
  tenantContextMissing: "tenant_context_missing",
  tenantForbidden: "tenant_forbidden",
  permissionDenied: "PERMISSION_DENIED",
  invalidRequest: "INVALID_REQUEST",
  internalError: "INTERNAL_ERROR",
  generationTimeout: "GENERATION_TIMEOUT",
  checklistTimeout: "CHECKLIST_TIMEOUT",
} as const;

export type AuthErrorCode =
  (typeof AUTH_ERROR_CODES)[keyof typeof AUTH_ERROR_CODES];

export type ApiSuccess<T> = {
  data: T;
  meta: Record<string, unknown>;
};

export type ApiError = {
  error: {
    code: AuthErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
};

export function successEnvelope<T>(
  data: T,
  meta: Record<string, unknown> = {},
): ApiSuccess<T> {
  return { data, meta };
}

export function errorEnvelope(
  code: AuthErrorCode,
  message: string,
  details?: Record<string, unknown>,
): ApiError {
  return { error: { code, message, details } };
}
