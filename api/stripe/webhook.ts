import { routes } from "../../server/http.js";

export const config = { api: { bodyParser: false } };

export default routes["/api/stripe/webhook"];
