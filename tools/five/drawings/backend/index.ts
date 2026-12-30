import { DurableObject } from "cloudflare:workers";
import { appBackend } from "./methods";
export const MyApp = appBackend.implement(class extends DurableObject {});
