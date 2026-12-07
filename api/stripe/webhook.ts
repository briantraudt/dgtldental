import { routes } from "../../server/http.ts";

export const config = { api: { bodyParser: false } };

export default routes["/api/stripe/webhook"];
