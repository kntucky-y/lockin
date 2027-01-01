export function sameOrigin(request: Request): boolean {
  const host = request.headers.get("host");
  try {
    // Throws for a missing or "null" Origin too, and lowercases the host.
    return new URL(request.headers.get("origin") ?? "").host === host?.toLowerCase();
  } catch {
    return false;
  }
}
