import "server-only";

const DEFAULT_BACKEND_URL = "http://localhost:8080";

export function getBackendBaseUrl(): string {
  const configured = process.env.BACKEND_BASE_URL?.trim();
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new Error("BACKEND_BASE_URL is required for the public server in production");
  }

  return (configured || DEFAULT_BACKEND_URL).replace(/\/$/, "");
}
