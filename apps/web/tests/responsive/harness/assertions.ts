import { execSync } from "child_process";
import type { CdpSession } from "./chrome-cdp";

export async function assertNoHorizontalOverflow(
  session: CdpSession,
  label: string
): Promise<void> {
  const metrics = await session.getDocumentMetrics();
  const hasOverflow = metrics.docScrollWidth > metrics.docClientWidth;

  if (hasOverflow) {
    throw new Error(
      `[Horizontal Overflow] Detected on ${label}!\n` +
        `  Document: scrollWidth=${metrics.docScrollWidth}px > clientWidth=${metrics.docClientWidth}px\n` +
        `  Viewport innerWidth=${metrics.innerWidth}px`
    );
  }
}

export async function assertTouchTarget(
  session: CdpSession,
  selector: string,
  minSize: number = 44,
  dimension: "both" | "height" | "width" = "both"
): Promise<void> {
  const rect = await session.getElementRect(selector);
  if (!rect) {
    throw new Error(`[Touch Target] Element not found in DOM: "${selector}"`);
  }

  // Allow subpixel variance (-0.5px)
  const isWidthValid = dimension === "height" || rect.width >= minSize - 0.5;
  const isHeightValid = dimension === "width" || rect.height >= minSize - 0.5;

  if (!isWidthValid || !isHeightValid) {
    throw new Error(
      `[Touch Target Violation] Element "${selector}" does not meet ${minSize}px minimum!\n` +
        `  Actual: ${rect.width.toFixed(1)}px × ${rect.height.toFixed(1)}px\n` +
        `  Required (${dimension}): >= ${minSize}px`
    );
  }
}

export async function assertModalContainment(
  session: CdpSession,
  modalSelector: string
): Promise<void> {
  const modal = await session.getElementRect(modalSelector);
  if (!modal) {
    throw new Error(`[Modal Containment] Modal dialog not found: "${modalSelector}"`);
  }

  const metrics = await session.getDocumentMetrics();

  // Modal must not overflow viewport vertically
  if (modal.height > metrics.innerHeight + 1) {
    throw new Error(
      `[Modal Containment] Modal "${modalSelector}" height (${modal.height}px) exceeds viewport height (${metrics.innerHeight}px)`
    );
  }

  // Check internal scrollability
  if (modal.computedOverflowY !== "auto" && modal.computedOverflowY !== "scroll") {
    throw new Error(
      `[Modal Containment] Modal "${modalSelector}" lacks internal scroll. Computed overflow-y is "${modal.computedOverflowY}"`
    );
  }
}

let baselineTraosStatus: string | null = null;

export function captureTraosBaseline(): string {
  const traosPath = "d:\\TOB\\Projects\\Traos";
  try {
    baselineTraosStatus = execSync(`git -C "${traosPath}" status --porcelain`).toString().trim();
    return baselineTraosStatus;
  } catch (err) {
    throw new Error(`Unable to check git status of Traos repository at ${traosPath}: ${err}`);
  }
}

export function assertTraosUntouched(): void {
  const traosPath = "d:\\TOB\\Projects\\Traos";
  try {
    const currentStatus = execSync(`git -C "${traosPath}" status --porcelain`).toString().trim();
    if (baselineTraosStatus !== null) {
      const baselineLines = new Set(
        baselineTraosStatus
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
      );
      const currentLines = currentStatus
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);

      // Verify that no new mutations, files, or modifications appeared in Traos
      const newMutations = currentLines.filter(
        (line) => !baselineLines.has(line) && !line.includes("chrome_user_data")
      );

      if (newMutations.length > 0) {
        throw new Error(
          `[ZERO-TOUCH VIOLATION] Traos repository was mutated during testing!\n` +
            `  New mutations detected:\n${newMutations.join("\n")}`
        );
      }
    }
  } catch (err: any) {
    throw new Error(`Failed to verify Traos isolation: ${err?.message || err}`);
  }
}
