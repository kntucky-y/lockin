// An address that isn't set up yet adds nothing, so the app still builds before Neon exists.
const origin = (url: string | undefined) => (url ? new URL(url).origin : null);

// Next inlines its own bootstrap scripts, so script-src needs 'unsafe-inline' unless every page is
// rendered per request with a nonce. No page renders user input as HTML, so static pages win here.
export function contentSecurityPolicy(options: {
  isDev: boolean;
  storageEndpoint?: string;
  authBaseUrl?: string;
}): string {
  const { isDev } = options;
  const directives = [
    ["default-src", "'self'"],
    // PDF.js decodes some images with WebAssembly.
    ["script-src", "'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", isDev && "'unsafe-eval'"],
    ["style-src", "'self'", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:"],
    ["font-src", "'self'"],
    ["connect-src", "'self'", origin(options.storageEndpoint), isDev && "ws:"],
    ["worker-src", "'self'", "blob:"],
    ["form-action", "'self'", origin(options.authBaseUrl), "https://accounts.google.com"],
    ["base-uri", "'self'"],
    ["object-src", "'none'"],
    ["frame-ancestors", "'none'"],
  ];
  return directives.map((parts) => parts.filter(Boolean).join(" ")).join("; ");
}
