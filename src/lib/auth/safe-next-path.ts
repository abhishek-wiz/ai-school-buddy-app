export function sanitizeNextPath(rawNext: string | undefined): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/app";
  }

  return rawNext;
}
