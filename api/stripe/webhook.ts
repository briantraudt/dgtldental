import { routes } from "../../server/http";

export const config = { api: { bodyParser: false } };

export default routes["/api/stripe/webhook"];
