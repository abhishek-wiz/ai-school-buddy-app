import { SafeAuthEventName } from "@/lib/auth/types";

type AuthEventPayload = {
  event: SafeAuthEventName;
  occurredAt: string;
  tenantId?: string;
  actorId?: string;
  role?: string;
  action?: string;
  resource?: string;
  requestId?: string;
  outcome: "success" | "failure" | "denied";
  reason?: string;
};

export function emitAuthEvent(payload: AuthEventPayload): void {
  // Structured JSON logs keep data machine-parseable and audit-ready.
  console.info(JSON.stringify(payload));
}
