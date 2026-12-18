import type { AuthContext } from "../middleware/authenticate.js";

declare global {
  namespace Express {
    interface Request {
      /** Set by the authentication middleware once a Firebase ID token is verified. */
      auth?: AuthContext;
    }
  }
}

export {};
