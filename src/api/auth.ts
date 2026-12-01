// src/api/auth.ts

import { apiRequest } from "./client";

export type AuthResponse = {
  token: string;
  userId: number;
  fullName: string;
  identifier: string;
  role: "student" | "visitor" | "admin";
};

export function login(identifier: string, password: string) {
  return apiRequest<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: {
      identifier,
      password,
    },
  });
}

export function register(params: {
  fullName: string;
  identifier: string;
  email: string;
  password: string;
  accountType: "student" | "visitor";
}) {
  return apiRequest<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: params,
  });
}

export function forgotPassword(email: string) {
  return apiRequest<{ message: string }>("/api/auth/forgot-password", {
    method: "POST",
    body: {
      email,
    },
  });
}

export function resetPassword(email: string, code: string, newPassword: string) {
  return apiRequest<{ message: string }>("/api/auth/reset-password", {
    method: "POST",
    body: { email, code, newPassword },
  });
}

