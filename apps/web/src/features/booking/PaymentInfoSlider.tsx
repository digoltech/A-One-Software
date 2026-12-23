"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "../../styles/payment-info-slider.css";

function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function PaymentInfoSlider({
  method,
  compact = false,
}: {
  method?: string;
  compact?: boolean;
}) {
  const defaultSlide: 0 | 1 =
    method === "BANK_TRANSFER" || method === "CARD" ? 1 : 0;
  const [override, setOverride] = useState<{
    method?: string;
    slide: 0 | 1;
  } | null>(null);
  const slide: 0 | 1 =
    override && override.method === method ? override.slide : defaultSlide;
  const setSlide = (next: 0 | 1 | ((current: 0 | 1) => 0 | 1)) => {
    const resolved = typeof next === "function" ? next(slide) : next;
    setOverride({ method, slide: resolved });
  };

  return (
    <div className={cn("payment-info-slider", compact && "is-compact")}>
      <div
        className="payment-info-tabs"
        role="tablist"
        aria-label="Payment details"
      >
        <button
          type="button"
          role="tab"
          aria-selected={slide === 0}
          className={cn("payment-info-tab", slide === 0 && "is-active")}
          onClick={() => setSlide(0)}
        >
          QR Code
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={slide === 1}
          className={cn("payment-info-tab", slide === 1 && "is-active")}
          onClick={() => setSlide(1)}
        >
          Bank Details
        </button>
      </div>

      <div className="payment-info-viewport">
        <div
          className="payment-info-track"
          style={{ transform: `translateX(-${slide * 100}%)` }}
        >
          <div className="payment-info-slide">
            <img
              src="/payment-qr.png"
              alt="A One Tourism Paytm UPI QR Code"
              className="payment-qr-preview"
            />
          </div>
          <div className="payment-info-slide">
            <div className="payment-bank-box">
              <div className="payment-bank-header">
                <div className="payment-bank-title">Bank Details</div>
                <img
                  src="/receipt-qr.png"
                  alt="Bank payment QR code"
                  className="payment-bank-qr"
                />
              </div>
              <div className="payment-bank-row">
                <span>Bank</span>
                <strong>HDFC BANK</strong>
              </div>
              <div className="payment-bank-row">
                <span>Branch</span>
                <strong>CHHANI</strong>
              </div>
              <div className="payment-bank-row">
                <span>Bank A/c No.</span>
                <strong>50200120118861</strong>
              </div>
              <div className="payment-bank-row">
                <span>IFSC No.</span>
                <strong>HDFC0009194</strong>
              </div>
              <div className="payment-bank-row">
                <span>GSTIN</span>
                <strong>24ESZPS950Q1Z5</strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="payment-info-nav">
        <button
          type="button"
          className="payment-info-arrow"
          aria-label="Previous slide"
          onClick={() => setSlide((current) => (current === 0 ? 1 : 0))}
        >
          <ChevronLeft size={15} aria-hidden="true" />
        </button>
        <div className="payment-info-dots" aria-hidden="true">
          <button
            type="button"
            tabIndex={-1}
            className={cn("payment-info-dot", slide === 0 && "is-active")}
            onClick={() => setSlide(0)}
          />
          <button
            type="button"
            tabIndex={-1}
            className={cn("payment-info-dot", slide === 1 && "is-active")}
            onClick={() => setSlide(1)}
          />
        </div>
        <button
          type="button"
          className="payment-info-arrow"
          aria-label="Next slide"
          onClick={() => setSlide((current) => (current === 0 ? 1 : 0))}
        >
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
