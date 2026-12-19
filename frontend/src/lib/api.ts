const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, payload: unknown) {
    const message =
      typeof payload === "object" && payload !== null && "detail" in payload
        ? String(payload.detail)
        : "The request could not be completed.";
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

async function csrfToken() {
  const response = await fetch(`${API_BASE}/api/auth/csrf/`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new ApiError(response.status, await response.json());
  const data = (await response.json()) as { csrfToken: string };
  return data.csrfToken;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (!new Set(["GET", "HEAD", "OPTIONS", "TRACE"]).has(method)) {
    headers.set("X-CSRFToken", await csrfToken());
  }
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
  });
  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload);
  return payload as T;
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (typeof error.payload === "object" && error.payload !== null) {
      const entries = Object.entries(error.payload as Record<string, unknown>);
      const first = entries.find(([key]) => key !== "detail")?.[1];
      if (Array.isArray(first)) return String(first[0]);
      if (typeof first === "string") return first;
    }
    return error.message;
  }
  return error instanceof Error
    ? error.message
    : "Something went wrong. Try again.";
}
