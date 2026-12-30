/** Tokens travel in a header, not the URL, so they stay out of logs and browser history. */
export function getBearerToken(req: Request): string | null {
  return req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? null;
}
