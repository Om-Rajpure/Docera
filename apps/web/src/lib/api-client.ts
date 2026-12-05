import type { ApiErrorResponse, ApiResponse } from "@docera/shared-types";

export class ApiClientError extends Error {
  code: string;
  status: number;
  details: Record<string, unknown>;
  requestId: string;

  constructor(
    message: string,
    code: string,
    status: number,
    details: Record<string, unknown> = {},
    requestId = "",
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
}

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
}

export function getWsBaseUrl(): string {
  return process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000/api/v1";
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  idempotencyKey?: string;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, idempotencyKey, method = "GET", ...rest } = options;

  const reqHeaders = new Headers(headers);
  if (body !== undefined && !reqHeaders.has("Content-Type")) {
    reqHeaders.set("Content-Type", "application/json");
  }
  if (idempotencyKey) {
    reqHeaders.set("Idempotency-Key", idempotencyKey);
  }
  const csrfToken = getCookie("docera_csrf");
  if (csrfToken && method !== "GET" && method !== "HEAD") {
    reqHeaders.set("X-CSRF-Token", csrfToken);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    credentials: "include",
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const err = (payload as ApiErrorResponse | null)?.error;
    throw new ApiClientError(
      err?.message || `Request failed with status ${response.status}`,
      err?.code || "HTTP_ERROR",
      response.status,
      err?.details || {},
      err?.request_id || "",
    );
  }

  return (payload as ApiResponse<T>).data;
}
