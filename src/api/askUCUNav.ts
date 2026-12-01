import { apiRequest } from "./client";

export type AskUCUNavResponse = { answer: string };

export function askUCUNav(question: string, token: string) {
  return apiRequest<AskUCUNavResponse>("/api/ask-ucunav", {
    method: "POST",
    body: { question },
    token,
  });
}