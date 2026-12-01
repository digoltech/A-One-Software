import { spawn, type ChildProcess } from "child_process";
import { existsSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

export interface ViewportConfig {
  width: number;
  height: number;
  deviceScaleFactor?: number;
  mobile?: boolean;
}

export interface DomElementRect {
  selector?: string;
  width: number;
  height: number;
  top: number;
  left: number;
  right: number;
  bottom: number;
  computedDisplay?: string;
  computedFlexDirection?: string;
  computedOverflowX?: string;
  computedOverflowY?: string;
  computedGridTemplateColumns?: string;
  computedBottom?: string;
  computedWidth?: string;
}

export interface DocumentMetrics {
  docScrollWidth: number;
  docClientWidth: number;
  bodyScrollWidth: number;
  bodyClientWidth: number;
  innerWidth: number;
  innerHeight: number;
  hasHorizontalOverflow: boolean;
}

export class CdpSession {
  private proc: ChildProcess | null = null;
  private ws: WebSocket | null = null;
  private cmdId = 1;
  private port = 9222;
  private userDataDir = "";

  static getBrowserExecutable(): string {
    if (existsSync(CHROME_PATH)) return CHROME_PATH;
    if (existsSync(EDGE_PATH)) return EDGE_PATH;
    throw new Error("Neither Chrome nor Edge was found at expected locations.");
  }

  async start(preferredPort?: number): Promise<void> {
    const browserPath = CdpSession.getBrowserExecutable();
    this.port = preferredPort ?? Math.floor(9250 + Math.random() * 200);
    this.userDataDir = join(tmpdir(), `traos_chrome_test_${this.port}`);

    const args = [
      "--headless=new",
      `--remote-debugging-port=${this.port}`,
      `--user-data-dir=${this.userDataDir}`,
      "--disable-gpu",
      "--no-sandbox",
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ];

    this.proc = spawn(browserPath, args, { cwd: tmpdir() });

    // Wait for CDP readiness
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${this.port}/json/version`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        await new Promise((r) => setTimeout(r, 150));
      }
    }

    if (!ready) {
      this.stop();
      throw new Error(`Failed to initialize Headless Chrome CDP on port ${this.port}`);
    }

    const pagesRes = await fetch(`http://127.0.0.1:${this.port}/json`);
    const pages = (await pagesRes.json()) as Array<{ webSocketDebuggerUrl: string }>;
    if (!pages || pages.length === 0 || !pages[0].webSocketDebuggerUrl) {
      this.stop();
      throw new Error(`No CDP debugging target page available on port ${this.port}`);
    }

    this.ws = new WebSocket(pages[0].webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("CDP WebSocket connection timed out")), 5000);
      this.ws!.onopen = () => {
        clearTimeout(timeout);
        resolve();
      };
      this.ws!.onerror = (err) => {
        clearTimeout(timeout);
        reject(err);
      };
    });
  }

  async send(method: string, params: Record<string, any> = {}): Promise<any> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("CDP WebSocket is not connected");
    }
    return new Promise((resolve, reject) => {
      const id = this.cmdId++;
      const timeout = setTimeout(() => {
        this.ws?.removeEventListener("message", onMsg);
        reject(new Error(`CDP command "${method}" timed out after 5s`));
      }, 5000);

      const onMsg = (evt: any) => {
        try {
          const msg = JSON.parse(evt.data.toString());
          if (msg.id === id) {
            clearTimeout(timeout);
            this.ws?.removeEventListener("message", onMsg);
            if (msg.error) {
              reject(new Error(`CDP error in ${method}: ${JSON.stringify(msg.error)}`));
            } else {
              resolve(msg.result);
            }
          }
        } catch {
          // ignore parsing error
        }
      };

      this.ws!.addEventListener("message", onMsg);
      this.ws!.send(JSON.stringify({ id, method, params }));
    });
  }

  async setViewport(vp: ViewportConfig): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: vp.deviceScaleFactor ?? 1,
      mobile: vp.mobile ?? vp.width < 1024,
    });
  }

  async loadHtml(htmlContent: string): Promise<void> {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`;
    await this.send("Page.navigate", { url: dataUrl });
    await new Promise((r) => setTimeout(r, 80));
  }

  async evaluate<T = any>(expression: string): Promise<T> {
    let callExpr = expression.trim();
    if (callExpr.startsWith("() =>") || callExpr.startsWith("function")) {
      callExpr = `(${callExpr})()`;
    }
    const res = await this.send("Runtime.evaluate", {
      expression: callExpr,
      returnByValue: true,
      awaitPromise: true,
    });
    return res?.result?.value as T;
  }

  async getDocumentMetrics(): Promise<DocumentMetrics> {
    return this.evaluate<DocumentMetrics>(`(() => {
      const doc = document.documentElement;
      const body = document.body;
      const docScrollWidth = doc ? doc.scrollWidth : 0;
      const docClientWidth = doc ? doc.clientWidth : 0;
      const bodyScrollWidth = body ? body.scrollWidth : 0;
      const bodyClientWidth = body ? body.clientWidth : 0;
      return {
        docScrollWidth,
        docClientWidth,
        bodyScrollWidth,
        bodyClientWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        hasHorizontalOverflow: docScrollWidth > docClientWidth || (body ? bodyScrollWidth > bodyClientWidth : false)
      };
    })()`);
  }

  async getElementRect(selector: string): Promise<DomElementRect | null> {
    const selEscaped = JSON.stringify(selector);
    return this.evaluate<DomElementRect | null>(`(() => {
      const el = document.querySelector(${selEscaped});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = window.getComputedStyle(el);
      return {
        selector: ${selEscaped},
        width: r.width,
        height: r.height,
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        computedDisplay: s.display,
        computedFlexDirection: s.flexDirection,
        computedOverflowX: s.overflowX,
        computedOverflowY: s.overflowY,
        computedGridTemplateColumns: s.gridTemplateColumns,
        computedBottom: s.bottom,
        computedWidth: s.width
      };
    })()`);
  }

  stop(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    if (this.proc) {
      try {
        if (this.proc.pid) {
          spawn("taskkill", ["/PID", this.proc.pid.toString(), "/T", "/F"]);
        } else {
          this.proc.kill("SIGKILL");
        }
      } catch {}
      this.proc = null;
    }
    if (this.userDataDir && existsSync(this.userDataDir)) {
      try {
        rmSync(this.userDataDir, { recursive: true, force: true });
      } catch {}
    }
  }
}
