import { readEnv } from "./env.js";
import { corsHeaders, handleAsk, handleCheckout, handleConfirm, handleDemoChat, handleInstallCheck, handlePortal, handlePreviewChat, handleScrape, handleSetupNudges, handleSetupReminder, handleUnsubscribeNudges, handleWebhook, handleWidgetChat, handleWidgetHeader, handleWidgetLead, type RequestContext } from "./handlers.js";

type NodeRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: Record<string, unknown> | string;
  on?: (event: string, listener: (chunk: Buffer) => void) => void;
};

type NodeResponse = {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
  status?: (code: number) => NodeResponse;
  json?: (body: unknown) => void;
};

function applyCors(res: NodeResponse) {
  for (const [key, value] of Object.entries(corsHeaders)) res.setHeader(key, value);
}

async function readRaw(req: NodeRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req as unknown as AsyncIterable<Buffer>) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export function jsonRoute(handler: (env: ReturnType<typeof readEnv>, req: RequestContext) => Promise<{ status: number; body: Record<string, unknown> }>) {
  return async function route(req: NodeRequest, res: NodeResponse) {
    applyCors(res);
    if (req.method === "OPTIONS") {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: "Use POST." }));
      return;
    }
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      const result = await handler(readEnv(), { method: req.method, body, headers: req.headers });
      res.statusCode = result.status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(result.body));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong.";
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: message }));
    }
  };
}

export function cronRoute() {
  return async function route(req: NodeRequest, res: NodeResponse) {
    if (req.method !== "GET" && req.method !== "POST") {
      res.statusCode = 405;
      res.end(JSON.stringify({ error: "Use GET." }));
      return;
    }
    try {
      const result = await handleSetupNudges(readEnv(), { method: req.method, body: {}, headers: req.headers });
      res.statusCode = result.status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(result.body));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Reminder run failed.";
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: message }));
    }
  };
}

export function webhookRoute() {
  return async function route(req: NodeRequest, res: NodeResponse) {
    applyCors(res);
    if (req.method !== "POST") {
      res.statusCode = 405;
      res.end(JSON.stringify({ error: "Use POST." }));
      return;
    }
    try {
      const rawBody = await readRaw(req);
      const result = await handleWebhook(readEnv(), {
        method: "POST",
        body: {},
        headers: req.headers,
        rawBody,
      });
      res.statusCode = result.status;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(result.body));
    } catch (error) {
      const message = error instanceof Error ? error.message : "Webhook failed.";
      res.statusCode = 500;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ error: message }));
    }
  };
}

export const selfServiceRoute = jsonRoute(async (env, req) => {
  switch (req.body.action) {
    case "preview-chat": return handlePreviewChat(env, req);
    case "install-check": return handleInstallCheck(env, req);
    case "setup-reminder": return handleSetupReminder(env, req);
    default: return { status: 400, body: { error: "Unknown action." } };
  }
});


export const routes = {
  "/api/checkout": jsonRoute(handleCheckout),
  "/api/portal": jsonRoute(handlePortal),
  "/api/billing/confirm": jsonRoute(handleConfirm),
  "/api/stripe/webhook": webhookRoute(),
  "/api/onboarding/scrape": jsonRoute(handleScrape),
  "/api/widget/header": jsonRoute(handleWidgetHeader),
  "/api/widget/chat": jsonRoute(handleWidgetChat),
  "/api/widget/lead": jsonRoute(handleWidgetLead),
  "/api/widget/preview-chat": jsonRoute(handlePreviewChat),
  "/api/widget/install-check": jsonRoute(handleInstallCheck),
  "/api/setup-reminder": jsonRoute(handleSetupReminder),
  "/api/self-service": selfServiceRoute,
  "/api/nudges/unsubscribe": jsonRoute(handleUnsubscribeNudges),
  "/api/cron/setup-reminders": cronRoute(),
  "/api/ask": jsonRoute(handleAsk),
  "/api/demo/chat": jsonRoute(handleDemoChat),
};

