import { Container, getContainer } from "@cloudflare/containers";

export interface Env {
  MIND_TRACE_BACKEND: DurableObjectNamespace<MindTraceBackendContainer>;
  // Non-secret runtime vars
  DATABASE_BACKEND: string;
  AI_PROVIDER: string;
  GEMINI_ENABLED: string;
  GEMINI_D04_APPROVED: string;
  IMAGE_STORAGE: string;
  SKIP_STARTUP_DDL: string;
  PAYMENTS_ENABLED: string;
  PAYMENT_SIMULATION_ENABLED: string;
  BACKEND_CORS_ORIGINS: string;
  // Secrets configured via `wrangler secret put` (NEVER hard-coded)
  DATABASE_URL: string;
  SECRET_KEY: string;
  FIELD_ENCRYPTION_KEY: string;
  BLIND_INDEX_KEY: string;
  ANALYTICS_SECRET: string;
  CURSOR_SIGNING_KEY: string;
  GEMINI_API_KEY: string;
  GEMINI_API_KEYS?: string;
  CLOUDINARY_CLOUD_NAME: string;
  CLOUDINARY_API_KEY: string;
  CLOUDINARY_API_SECRET: string;
  CLOUDINARY_FOLDER: string;
}

export class MindTraceBackendContainer extends Container<Env> {
  defaultPort = 8000;
  sleepAfter = "10m";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.envVars = {
      DATABASE_BACKEND: env.DATABASE_BACKEND || "postgresql",
      DATABASE_URL: env.DATABASE_URL || "",
      SECRET_KEY: env.SECRET_KEY || "",
      FIELD_ENCRYPTION_KEY: env.FIELD_ENCRYPTION_KEY || "",
      BLIND_INDEX_KEY: env.BLIND_INDEX_KEY || "",
      ANALYTICS_SECRET: env.ANALYTICS_SECRET || "",
      CURSOR_SIGNING_KEY: env.CURSOR_SIGNING_KEY || "",
      AI_PROVIDER: env.AI_PROVIDER || "gemini",
      GEMINI_API_KEY: env.GEMINI_API_KEY || "",
      GEMINI_API_KEYS: env.GEMINI_API_KEYS || env.GEMINI_API_KEY || "",
      GEMINI_ENABLED: env.GEMINI_ENABLED || "true",
      GEMINI_D04_APPROVED: env.GEMINI_D04_APPROVED || "true",
      IMAGE_STORAGE: env.IMAGE_STORAGE || "cloudinary",
      CLOUDINARY_CLOUD_NAME: env.CLOUDINARY_CLOUD_NAME || "",
      CLOUDINARY_API_KEY: env.CLOUDINARY_API_KEY || "",
      CLOUDINARY_API_SECRET: env.CLOUDINARY_API_SECRET || "",
      CLOUDINARY_FOLDER: env.CLOUDINARY_FOLDER || "AI_MIND_TRACE",
      BACKEND_CORS_ORIGINS: env.BACKEND_CORS_ORIGINS || "[]",
      SKIP_STARTUP_DDL: env.SKIP_STARTUP_DDL || "true",
      PAYMENTS_ENABLED: env.PAYMENTS_ENABLED || "false",
      PAYMENT_SIMULATION_ENABLED: env.PAYMENT_SIMULATION_ENABLED || "false",
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Lightweight edge ping without waking container
    if (url.pathname === "/edge-ping") {
      return Response.json({ status: "ok", worker: "mind-trace-api" });
    }

    // Route all API & health/readiness traffic to the FastAPI container instance
    const container = getContainer(env.MIND_TRACE_BACKEND, "primary");
    return container.fetch(request);
  },
};
