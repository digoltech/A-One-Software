"use client";

import { createElement } from "react";
import { createRoot } from "react-dom/client";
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
    element.querySelectorAll<HTMLElement>(".public-action-bar"),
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
