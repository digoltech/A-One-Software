/**
 * Cookie-Preserving Opaque-Box HTTP Test Client for A-One Standalone.
 *
 * Wraps native fetch(), automatically maintaining a session cookie jar across
 * requests (preserving both `aone_session` and `traos_session` tokens).
 */

export class TestClient {
  private cookies = new Map<string, string>();
  public baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  public setCookie(name: string, value: string): void {
    this.cookies.set(name, value);
  }

  public getCookie(name: string): string | undefined {
    return this.cookies.get(name);
  }

  public clearCookies(): void {
    this.cookies.clear();
  }

  public getCookies(): Record<string, string> {
    const obj: Record<string, string> = {};
    for (const [key, val] of this.cookies.entries()) {
      obj[key] = val;
    }
    return obj;
  }

  public async request(path: string, options: RequestInit = {}): Promise<Response> {
    const url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const headers = new Headers(options.headers || {});

    // Attach existing cookies from jar
    if (this.cookies.size > 0 && !headers.has("Cookie")) {
      const cookieHeader = Array.from(this.cookies.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
      headers.set("Cookie", cookieHeader);
    }

    // Default JSON Content-Type for request bodies
    if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(url, { ...options, headers });

    // Capture Set-Cookie headers from response
    this.extractCookiesFromResponse(response);

    return response;
  }

  private extractCookiesFromResponse(response: Response) {
    // 1. Try modern getSetCookie() API
    if (typeof (response.headers as any).getSetCookie === "function") {
      const setCookieHeaders: string[] = (response.headers as any).getSetCookie();
      for (const cookieStr of setCookieHeaders) {
        this.parseCookieHeader(cookieStr);
      }
    } else {
      // 2. Fallback to header string
      const rawHeader = response.headers.get("set-cookie");
      if (rawHeader) {
        // Split on comma only if followed by a cookie key pattern
        const parts = rawHeader.split(/,(?=\s*[\w.-]+=)/g);
        for (const part of parts) {
          this.parseCookieHeader(part);
        }
      }
    }
  }

  private parseCookieHeader(cookieString: string) {
    const [pair] = cookieString.split(";");
    if (!pair) return;
    const eqIdx = pair.indexOf("=");
    if (eqIdx !== -1) {
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1).trim();
      if (name) {
        this.cookies.set(name, val);
      }
    }
  }

  public async get(path: string, headers?: Record<string, string>): Promise<Response> {
    return this.request(path, { method: "GET", headers });
  }

  public async post(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
    return this.request(path, {
      method: "POST",
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
      headers,
    });
  }

  public async put(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
    return this.request(path, {
      method: "PUT",
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
      headers,
    });
  }

  public async patch(path: string, body?: unknown, headers?: Record<string, string>): Promise<Response> {
    return this.request(path, {
      method: "PATCH",
      body: body !== undefined ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined,
      headers,
    });
  }

  public async delete(path: string, headers?: Record<string, string>): Promise<Response> {
    return this.request(path, { method: "DELETE", headers });
  }
}
