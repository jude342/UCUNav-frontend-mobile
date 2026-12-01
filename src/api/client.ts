import axios, { AxiosError, AxiosRequestConfig, Method } from "axios";
import { Platform } from "react-native";

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === "web"
    ? "http://localhost:8081"
    : "http://10.120.161.99:8080");

export const API_TIMEOUT_MS = 15_000;
let firstRequestPending = false;
let firstRequestStartedAt = 0;
let firstRequestCompleted = false;

export function hasInitialRequestCompleted() {
  return firstRequestCompleted;
}

export function getNetworkLoadingMessage(fallback: string) {
  if (
    !firstRequestCompleted &&
    firstRequestPending &&
    Date.now() - firstRequestStartedAt >= 1_200
  ) {
    return "Waking up the server...";
  }
  return fallback;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

type ApiErrorBody = { message?: string; [field: string]: unknown };
type RequestOptions = {
  method?: Method;
  body?: unknown;
  token?: string;
  signal?: AbortSignal;
};

function getErrorMessage(error: AxiosError<ApiErrorBody>): string {
  if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
    return "Server is taking too long, try again";
  }
  if (!error.response && error.code !== "ERR_CANCELED")
    return "No internet connection";

  const data = error.response?.data;
  if (data?.message) return data.message;
  if (data) {
    const firstFieldError = Object.values(data)[0];
    if (typeof firstFieldError === "string") return firstFieldError;
  }
  return error.message || "Something went wrong. Please try again.";
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = "GET", body, token, signal } = options;
  const config: AxiosRequestConfig = { url: path, method, data: body, signal };
  if (token) config.headers = { Authorization: `Bearer ${token}` };

  const isFirstRequest = !firstRequestCompleted;
  if (isFirstRequest) {
    firstRequestPending = true;
    firstRequestStartedAt = Date.now();
  }
  try {
    const response = await apiClient.request<T>(config);
    return response.data;
  } catch (error) {
    const axiosError = error as AxiosError<ApiErrorBody>;
    const requestError = new Error(getErrorMessage(axiosError)) as Error & {
      status?: number;
      code?: string;
    };
    requestError.status = axiosError.response?.status;
    requestError.code = axiosError.code;
    throw requestError;
  } finally {
    if (isFirstRequest) {
      firstRequestPending = false;
      firstRequestCompleted = true;
    }
  }
}
