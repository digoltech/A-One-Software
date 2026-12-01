import { readFileSync, existsSync } from "fs";
import { join } from "path";

const WEB_ROOT = "D:\\TOB\\Projects\\A-one\\Standalone\\apps\\web";
const STYLES_DIR = join(WEB_ROOT, "src", "styles");

export interface ViewportDefinition {
  id: string;
  width: number;
  height: number;
  name: string;
  category: "mobile" | "tablet" | "desktop";
  isTouch?: boolean;
}

export const VIEWPORTS = {
  MOBILE_320: { id: "320px", width: 320, height: 568, name: "iPhone SE (narrow mobile)", category: "mobile" as const, isTouch: true },
  MOBILE_360: { id: "360px", width: 360, height: 800, name: "Galaxy S8 (standard mobile)", category: "mobile" as const, isTouch: true },
  MOBILE_480: { id: "480px", width: 480, height: 853, name: "Large Mobile", category: "mobile" as const, isTouch: true },
  TABLET_640: { id: "640px", width: 640, height: 960, name: "Small Tablet / Tailwind sm", category: "tablet" as const, isTouch: true },
  TABLET_768: { id: "768px", width: 768, height: 1024, name: "iPad Portrait / md", category: "tablet" as const, isTouch: true },
  WORKSPACE_900: { id: "900px", width: 900, height: 900, name: "Workspace Breakpoint (<=900px)", category: "tablet" as const, isTouch: true },
  DESKTOP_1024: { id: "1024px", width: 1024, height: 768, name: "Desktop / lg", category: "desktop" as const, isTouch: false },
  LANDSCAPE_667: { id: "667x375", width: 667, height: 375, name: "Mobile Landscape (iPhone)", category: "mobile" as const, isTouch: true },
  SAFE_AREA_390: { id: "390x844", width: 390, height: 844, name: "Tall Mobile Safe Area", category: "mobile" as const, isTouch: true },
} as const;

export const BOUNDARY_VIEWPORTS = [
  VIEWPORTS.MOBILE_320,
  VIEWPORTS.MOBILE_360,
  VIEWPORTS.MOBILE_480,
  VIEWPORTS.TABLET_640,
  VIEWPORTS.TABLET_768,
  VIEWPORTS.WORKSPACE_900,
  VIEWPORTS.DESKTOP_1024,
];

const cssCache = new Map<string, string>();

export function getStyleContent(filename: string): string {
  if (cssCache.has(filename)) return cssCache.get(filename)!;
  const filePath = join(STYLES_DIR, filename);
  if (!existsSync(filePath)) {
    throw new Error(`CSS file not found: ${filePath}`);
  }
  const content = readFileSync(filePath, "utf-8");
  cssCache.set(filename, content);
  return content;
}

export function loadStyles(...filenames: string[]): string {
  return filenames.map((name) => getStyleContent(name)).join("\n");
}

export function createHtmlDocument(
  bodyHtml: string,
  options: {
    cssFiles?: string[];
    inlineCss?: string;
    bodyClass?: string;
    title?: string;
  } = {}
): string {
  const cssFiles = options.cssFiles ?? ["base.css"];
  const loadedStyles = loadStyles(...cssFiles);
  const inlineCss = options.inlineCss ?? "";
  const bodyClass = options.bodyClass ?? "app-shell";
  const title = options.title ?? "Responsive Verification";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    :root {
      --mobile-nav-height: 64px;
      --app-header-height: 60px;
      --brand-soft: #eef4ff;
      --card: 0 0% 100%;
      --ink: #172336;
      --muted: #64748b;
      --pale: #f1f5f9;
      --teal: #0d9488;
      --line: #e3e8ec;
      --surface: #ffffff;
    }
    ${loadedStyles}
    ${inlineCss}
  </style>
</head>
<body class="${bodyClass}" style="margin: 0; padding: 0;">
  ${bodyHtml}
</body>
</html>`;
}
