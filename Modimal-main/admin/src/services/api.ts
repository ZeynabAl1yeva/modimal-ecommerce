import axios from "axios";
import type { Result } from "../types";
let csrfToken = "";
export const setCsrf = (value: string) => {
  csrfToken = value;
};
export const client = axios.create({
  baseURL: "/api/admin",
  withCredentials: true,
  timeout: 30000,
});
client.interceptors.request.use((config) => {
  config.headers.set("X-Admin-Request", "modimal-dashboard");
  if (!["get", "head", "options"].includes(config.method || "get"))
    config.headers.set("X-CSRF-Token", csrfToken);
  return config;
});
client.interceptors.response.use(
  (r) => r,
  (e) => {
    if (e.response?.status === 401 && !e.config?.url?.includes("/auth/login"))
      window.dispatchEvent(new Event("session-expired"));
    return Promise.reject(e);
  },
);
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<Result<T>> {
  if (/^\/products\/(undefined|null|new)(?:\/|\?|$)/.test(path))
    throw new Error("A valid product ID is required");
  return (await client.request({ url: path, method, data: body, signal })).data;
}
export function message(error: unknown): string {
  if (!axios.isAxiosError(error))
    return error instanceof Error ? error.message : "Something went wrong";
  const data = error.response?.data;
  const requestId =
    data?.requestId || error.response?.headers?.["x-request-id"];
  const text =
    data?.message ||
    (error.response?.status === 503
      ? "The database is temporarily unavailable. Try again shortly."
      : error.code === "ECONNABORTED"
        ? "The API did not respond in time. Please try again."
        : "Unable to reach the API. Check that the backend is running.");
  return (
    text +
    (typeof requestId === "string" && /^[a-f0-9-]{36}$/i.test(requestId)
      ? " Request ID: " + requestId
      : "")
  );
}
export async function allTaxonomy(kind: string, signal?: AbortSignal) {
  const rows = [];
  for (let page = 1; ; page++) {
    const r = await api<import("../types").Taxonomy[]>(
      "/" + kind + "?limit=100&page=" + page,
      "GET",
      undefined,
      signal,
    );
    rows.push(...r.data);
    if (page >= (r.pagination?.totalPages || 0)) break;
    if (page >= 1000)
      throw new Error("Catalog pagination exceeded the safety limit");
  }
  return rows;
}
