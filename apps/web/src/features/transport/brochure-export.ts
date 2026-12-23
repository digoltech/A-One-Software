"use client";

import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { ENGLISH_TOUR_RULES } from "@traos/shared/ticket";
import { getPublicTrip } from "../auth/services/api-client";
import { PublicBrochureCard } from "./PublicBrochureCard";
import "../../styles/public-share.css";

/**
 * Captures a rendered `.public-share-card` element into a multi-page A4 PDF
 * and triggers a browser download.
 */
export async function exportBrochureElementToPdf(
  element: HTMLElement,
  tripCode: string,
): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const hiddenActions = Array.from(
    element.querySelectorAll<HTMLElement>(
      ".public-action-bar, .brochure-rules-preview",
    ),
  );
  const previousDisplay = hiddenActions.map((node) => node.style.display);
  hiddenActions.forEach((node) => {
    node.style.display = "none";
  });

  try {
    const images = Array.from(element.querySelectorAll("img"));
    await Promise.all(
      images.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((resolve) => {
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            }),
      ),
    );

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });

    const pageWidthMm = 210;
    const pageHeightMm = 297;
    const marginMm = 10;
    const contentWidthMm = pageWidthMm - marginMm * 2;
    const contentHeightMm = pageHeightMm - marginMm * 2;
    const imgHeightMm = (canvas.height * contentWidthMm) / canvas.width;

    const pdf = new jsPDF({
      compress: true,
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const imgData = canvas.toDataURL("image/png");
    let remainingHeight = imgHeightMm;
    let offsetY = marginMm;

    pdf.addImage(
      imgData,
      "PNG",
      marginMm,
      offsetY,
      contentWidthMm,
      imgHeightMm,
      undefined,
      "FAST",
    );
    remainingHeight -= contentHeightMm;

    while (remainingHeight > 0.5) {
      pdf.addPage();
      offsetY -= contentHeightMm;
      pdf.addImage(
        imgData,
        "PNG",
        marginMm,
        offsetY,
        contentWidthMm,
        imgHeightMm,
        undefined,
        "FAST",
      );
      remainingHeight -= contentHeightMm;
    }

    // Append Gujarati Rules as its own crisp A4 page
    try {
      const gujImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Failed to load Gujarati rules"));
        img.src = `${window.location.origin}/rules-gujarati.jpg`;
      });
      const gujScale = Math.min(
        contentWidthMm / gujImg.naturalWidth,
        contentHeightMm / gujImg.naturalHeight,
      );
      const gujW = gujImg.naturalWidth * gujScale;
      const gujH = gujImg.naturalHeight * gujScale;
      const gujX = marginMm + (contentWidthMm - gujW) / 2;
      const gujY = marginMm + (contentHeightMm - gujH) / 2;
      pdf.addPage();
      pdf.addImage(gujImg, "JPEG", gujX, gujY, gujW, gujH, undefined, "FAST");
    } catch {
      // Keep PDF generation working even if image is unavailable
    }

    // Append English Rules as its own crisp A4 page (matching ticket layout)
    const rulesHost = document.createElement("div");
    Object.assign(rulesHost.style, {
      position: "fixed",
      left: "-99999px",
      top: "0",
      width: "760px",
      background: "#ffffff",
      padding: "0",
      pointerEvents: "none",
    });
    const rowsHtml = ENGLISH_TOUR_RULES.map((rule, idx) => {
      const bold = idx === 24 || idx === 25;
      const safeRule = rule
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      return `<tr><td style="width:24px;text-align:right;padding:0 8px 5px 0;vertical-align:top;white-space:nowrap;font-weight:${bold ? 700 : 600}">${idx + 1}.</td><td style="vertical-align:top;padding:0 0 5px;font-weight:${bold ? 700 : 400}">${safeRule}</td></tr>`;
    }).join("");
    rulesHost.innerHTML = `<div style="border:2px solid #111827;border-radius:10px;padding:18px 22px;background:#fff;color:#111827;font-family:Arial,'Noto Sans',sans-serif;box-sizing:border-box"><h2 style="text-align:center;font-size:18px;font-weight:700;letter-spacing:0.4px;margin:0 0 12px;padding-bottom:8px;border-bottom:1.5px solid #111827">-::: RULES :::-</h2><table style="width:100%;border-collapse:collapse;font-size:10.5px;line-height:1.42;margin:0" role="presentation"><tbody>${rowsHtml}</tbody></table></div>`;
    document.body.appendChild(rulesHost);
    try {
      const rulesCanvas = await html2canvas(rulesHost, {
        scale: 2,
        backgroundColor: "#ffffff",
        logging: false,
      });
      const rScale = Math.min(
        contentWidthMm / rulesCanvas.width,
        contentHeightMm / rulesCanvas.height,
      );
      const rW = rulesCanvas.width * rScale;
      const rH = rulesCanvas.height * rScale;
      const rX = marginMm + (contentWidthMm - rW) / 2;
      pdf.addPage();
      pdf.addImage(
        rulesCanvas.toDataURL("image/png"),
        "PNG",
        rX,
        marginMm,
        rW,
        rH,
        undefined,
        "FAST",
      );
    } finally {
      rulesHost.remove();
    }

    const cleanCode = tripCode
      .replace(/^pub-/i, "")
      .replace(/[^a-z0-9_-]/gi, "_");
    pdf.save(`${cleanCode || "tour"}-brochure.pdf`);
  } finally {
    hiddenActions.forEach((node, index) => {
      node.style.display = previousDisplay[index] ?? "";
    });
  }
}

/**
 * Fetches the public trip brochure data and renders `<PublicBrochureCard />`
 * offscreen (avoiding iframe CSP restrictions) to export the exact same
 * brochure shown in Preview PDF.
 */
export async function downloadPublicBrochurePdf(
  tripCode: string,
): Promise<void> {
  const cleanCode = tripCode.replace(/^pub-/i, "");
  const trip = await getPublicTrip(`pub-${cleanCode}`);

  const host = document.createElement("div");
  host.className = "public-share-wrapper public-trip-share";
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = "920px";
  host.style.background = "#ffffff";
  host.style.padding = "0";
  host.style.opacity = "0";
  host.style.pointerEvents = "none";
  host.setAttribute("aria-hidden", "true");
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(
      createElement(
        "div",
        { className: "public-share-container", style: { maxWidth: "880px" } },
        createElement(PublicBrochureCard, { trip, locale: "en-IN" }),
      ),
    );

    const card = await new Promise<HTMLElement>((resolve, reject) => {
      const timeoutAt = Date.now() + 5000;
      const poll = () => {
        if (Date.now() > timeoutAt) {
          reject(new Error("Unable to render brochure preview."));
          return;
        }
        const found = host.querySelector<HTMLElement>(".public-share-card");
        if (found) {
          window.setTimeout(() => resolve(found), 150);
          return;
        }
        window.setTimeout(poll, 50);
      };
      poll();
    });

    await exportBrochureElementToPdf(card, cleanCode);
  } finally {
    root.unmount();
    host.remove();
  }
}
