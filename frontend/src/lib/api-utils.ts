import { NextResponse } from "next/server";

export function apiError(err: unknown, context?: string): NextResponse {
  const status = err instanceof SyntaxError ? 400 : 500;
  console.error("API request failed", { context, status, errorType: err instanceof Error ? err.name : "Unknown" });
  return NextResponse.json(
    { error: status === 400 ? "Invalid request data" : "Internal server error" },
    { status }
  );
}
