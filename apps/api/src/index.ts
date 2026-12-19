import { app } from "./app";

// Required on Cloudflare Workers: code generation is only allowed at startup.
export default app.compile();
