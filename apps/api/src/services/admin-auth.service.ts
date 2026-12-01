export function adminError(message: string, statusCode = 400): never {
  throw Object.assign(new Error(message), { statusCode });
}

export async function beginChallenge() {
  throw new Error("Super-admin authentication is disabled in standalone mode");
}

export async function completeChallenge() {
  throw new Error("Super-admin authentication is disabled in standalone mode");
}

export async function checkAdmin() {
  return null;
}

export async function reauthenticateAdmin() {
  throw new Error("Super-admin authentication is disabled in standalone mode");
}
