import "server-only";

import { cookies } from "next/headers";
import { getApiOrigin } from "./api-origin";

type ApiResponse<T> =
  { success: true; data: T } | { success: false; error: { message: string } };

export async function serverApiRequest<T>(path: string): Promise<T> {
  const name = "aone_session";
  const token = (await cookies()).get(name)?.value;
  if (!token)
    throw new Error("Your session has expired. Please sign in again.");

  const response = await fetch(new URL(path, getApiOrigin()), {
    headers: {
      Cookie: `${name}=${token}`,
    },
    cache: "no-store",
  });

  let payload: ApiResponse<T>;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error("The server returned an unreadable response.");
  }

  if (!response.ok || !payload.success)
    throw new Error(
      payload.success ? "Unable to load platform data." : payload.error.message,
    );

  return payload.data;
}
