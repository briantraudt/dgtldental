const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

const RETIRED_MESSAGE = "This chat is no longer available. Visit the practice website for office information.";

// Intentionally accepts only the request method. The former request payload is not read.
export function retiredChat(req: Pick<Request, "method">): Response {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  return new Response(
    req.method === "HEAD" ? null : JSON.stringify({ error: RETIRED_MESSAGE }),
    { status: 410, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } },
  );
}
