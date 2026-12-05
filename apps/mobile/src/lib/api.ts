import type { ApiErrorResponse, ApiResponse } from "@docera/shared-types";
import * as SecureStore from "expo-secure-store";

const ACCESS_KEY = "docera_mobile_access";
const REFRESH_KEY = "docera_mobile_refresh";

export function getMobileApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL || "http://10.0.2.2:8000/api/v1";
}

export function getMobileWsBaseUrl(): string {
  return process.env.EXPO_PUBLIC_WS_URL || "ws://10.0.2.2:8000/api/v1";
}

export class MobileApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function saveMobileTokens(access: string, refresh: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_KEY, access);
  await SecureStore.setItemAsync(REFRESH_KEY, refresh);
}

export async function getMobileAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_KEY);
}

export async function clearMobileTokens(): Promise<void> {
  await SecureStore.deleteItemAsync(ACCESS_KEY);
  await SecureStore.deleteItemAsync(REFRESH_KEY);
}

export function generateIdempotencyKey(): string {
  return `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function tryRefreshTokens(): Promise<string | null> {
  const refresh = await SecureStore.getItemAsync(REFRESH_KEY);
  if (!refresh) return null;
  const resp = await fetch(`${getMobileApiBaseUrl()}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!resp.ok) {
    await clearMobileTokens();
    return null;
  }
  const payload = (await resp.json()) as ApiResponse<{
    access_token: string;
    refresh_token: string;
  }>;
  await saveMobileTokens(payload.data.access_token, payload.data.refresh_token);
  return payload.data.access_token;
}

export async function mobileApiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    idempotencyKey?: string;
    skipAuth?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, idempotencyKey, skipAuth = false } = options;

  const exec = async (token: string | null) => {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token && !skipAuth) headers.Authorization = `Bearer ${token}`;
    if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

    return fetch(`${getMobileApiBaseUrl()}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let token = skipAuth ? null : await getMobileAccessToken();
  let response = await exec(token);

  if (response.status === 401 && !skipAuth) {
    const refreshed = await tryRefreshTokens();
    if (refreshed) {
      token = refreshed;
      response = await exec(token);
    }
  }

  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const err = (json as ApiErrorResponse | null)?.error;
    throw new MobileApiError(
      err?.message || `Request failed (${response.status})`,
      err?.code || "HTTP_ERROR",
      response.status,
    );
  }
  return (json as ApiResponse<T>).data;
}
