import "./lib/error-capture";

import { consumeLastCapturedError, describeError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { cacheBlocker, cacheKey, copyState, FRAME_ANCESTORS, isCacheableRequest, MemoryPages } from "./lib/edge-cache";

/** Set by vite.config.ts at build time; empty when missing, which turns the edge copies off. */
const BUILD_ID: string = typeof __VA_BUILD_ID__ === "string" ? __VA_BUILD_ID__ : "";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

/** Item 37: keep a copy of server crashes in app_errors (admin panel). Never throws. */
async function logServerError(error: unknown, request: Request) {
  // The visitor closed the page mid-load ("Error: aborted"): not a crash, so keep it out of the admin list.
  if (request.signal?.aborted || /^(Error: )?aborted$/i.test(String((error as Error)?.message ?? error))) return;
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const text = describeError(error);
    await supabaseAdmin.rpc("log_app_error", {
      _kind: "server", _message: text.split("\n")[0]!.slice(0, 500), _stack: text.slice(0, 4000),
      _path: new URL(request.url).pathname, _ua: (request.headers.get("user-agent") ?? "").slice(0, 300),
    });
  } catch { /* logging must never break the error page */ }
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response, request: Request): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const error = consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`);
  console.error(error);
  await logServerError(error, request);
  return new Response(renderErrorPage(), {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Retry-After": "120", "Cache-Control": "no-store" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

/**
 * A render error inside the page (the root error screen, «الصفحة ما حمّلتش») used to go out as a normal 200 page,
 * and Google kept it as the page's content. Such pages now answer 503 «try again later» with noindex: search engines
 * keep the last good copy and come back. Only HTML pages are read; everything else streams as before.
 */
async function markFailedRender(response: Response): Promise<Response> {
  if (response.status !== 200 || !(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const body = await response.text();
  const headers = new Headers(response.headers);
  // <!--$!--> is React's mark for a part that failed on the server and is left to the browser (which may fail too).
  if (!body.includes('data-va-failed="1"') && !body.includes("<!--$!-->")) return new Response(body, { status: 200, statusText: response.statusText, headers });
  headers.set("X-Robots-Tag", "noindex");
  headers.set("Retry-After", "120");
  headers.set("Cache-Control", "no-store");
  return new Response(body, { status: 503, headers });
}

type WaitCtx = { waitUntil?: (p: Promise<unknown>) => void };

/**
 * Kept pages live in this server instance's memory. (Cloudflare's own cache is not available on this hosting —
 * live it answered «Cache API is not yet supported for dynamically-loaded workers» — so it is not used.)
 */
const memory = new MemoryPages();

/** Every HTML page: who may frame it (clickjacking). */
function withFrameRule(response: Response): Response {
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const headers = new Headers(response.headers);
  if (!headers.has("content-security-policy")) headers.set("Content-Security-Policy", FRAME_ANCESTORS);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function render(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  const handler = await getServerEntry();
  const response = await handler.fetch(request, env, ctx);
  return markFailedRender(await normalizeCatastrophicSsrResponse(response, request));
}

/** Renders the page and keeps a copy when it may be kept. Returns what the visitor gets. */
async function renderAndStore(key: string, request: Request, env: unknown, ctx: unknown): Promise<Response> {
  const response = await render(request, env, ctx);
  // Gone for good: drop the old copy. (A 503 «try again» keeps it: an older page beats an error.)
  if (response.status === 404 || response.status === 410) { memory.delete(key); return response; }
  // markFailedRender has already read HTML 200 pages into memory, so this read costs nothing extra.
  if (response.status !== 200 || !(response.headers.get("content-type") ?? "").includes("text/html")) return response;
  const body = await response.text();
  // e.g. a listing that was hidden or deleted now renders «غير متاح» (noindex): the old copy must not live on.
  if (cacheBlocker(response.status, response.headers, body)) memory.delete(key);
  else memory.set(key, { body, headers: [...response.headers.entries()], at: Date.now() });
  const headers = new Headers(response.headers);
  headers.set("x-va-cache", "MISS");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

async function serve(request: Request, env: unknown, ctx: unknown): Promise<Response> {
  if (!BUILD_ID || !isCacheableRequest(request)) return render(request, env, ctx);

  const key = cacheKey(request.url, BUILD_ID);
  const copy = memory.get(key);
  const state = copy ? copyState(copy.at) : "expired";
  if (!copy || state === "expired") return renderAndStore(key, request, env, ctx);

  if (state === "stale") {
    const waitUntil = (ctx as WaitCtx | null)?.waitUntil?.bind(ctx);
    // Serve the copy now and render the update for the next visitor; without background work, render now.
    if (!waitUntil) return renderAndStore(key, request, env, ctx);
    waitUntil(renderAndStore(key, request.clone(), env, ctx).catch(() => {}));
  }
  const headers = new Headers(copy.headers);
  // Browsers always ask again (the server's copy is what's fast); same as before for them.
  headers.set("Cache-Control", "no-cache, must-revalidate, max-age=0");
  headers.set("x-va-cache", state === "fresh" ? "HIT" : "STALE");
  return new Response(copy.body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      return withFrameRule(await serve(request, env, ctx));
    } catch (error) {
      console.error(error);
      await logServerError(error, request);
      return new Response(renderErrorPage(), {
        status: 503,
        headers: { "content-type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Retry-After": "120", "Cache-Control": "no-store" },
      });
    }
  },
};
