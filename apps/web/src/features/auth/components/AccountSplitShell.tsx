"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import { Check, CreditCard, Download, Ticket } from "lucide-react";
import "../../../styles/account-open.css";

const highlights = [
  {
    icon: Ticket,
    title: "Tour package booking",
    description: "Tickets ready in just a few taps",
  },
  {
    icon: CreditCard,
    title: "Accounts in one place",
    description: "Payments, refunds, and commissions",
  },
  {
    icon: Download,
    title: "Download & share tickets",
    description: "Generate PDFs, send on WhatsApp",
  },
] as const;

const defaultSetupSteps = ["Account", "Email", "Agency", "Branch"] as const;

export function AccountSetupStepper({
  currentStep,
  steps = defaultSetupSteps,
}: {
  currentStep: 1 | 2 | 3 | 4;
  steps?: readonly string[];
}) {
  return (
    <nav className="account-stepper" aria-label="Account setup progress">
      <ol
        className={`account-stepper-list${steps.length === 3 ? " is-steps-3" : ""}`}
      >
        {steps.map((label, index) => {
          const stepNumber = index + 1;
          const isCompleted = stepNumber < currentStep;
          const isActive = stepNumber === currentStep;
          const stateClass = isCompleted
            ? "is-done"
            : isActive
              ? "is-active"
              : "is-upcoming";

          return (
            <li
              key={label}
              className={`account-stepper-item ${stateClass}`}
              aria-current={isActive ? "step" : undefined}
            >
              <div className="account-stepper-top">
                <span className="account-stepper-badge" aria-hidden="true">
                  {isCompleted ? (
                    <Check size={13} strokeWidth={2.75} />
                  ) : (
                    stepNumber
                  )}
                </span>
                <span className="account-stepper-label">{label}</span>
              </div>
              <span className="account-stepper-bar" aria-hidden="true" />
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function AccountSplitShell({
  children,
  formLabelledBy,
}: {
  children: ReactNode;
  formLabelledBy: string;
}) {
  const [logoFailed, setLogoFailed] = useState(false);

  return (
    <main className="account-open-shell">
      <aside
        className="account-open-brand-panel"
        aria-label="A-One Tourism highlights"
      >
        <div className="account-open-brand-inner">
          <div className="account-open-logo-wrap">
            {!logoFailed ? (
              <Image
                src="/aone-logo.png"
                alt="A-One Tourism"
                width={220}
                height={54}
                unoptimized
                priority
                className="account-open-logo-img"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div
                className="account-open-logo-fallback"
                aria-label="A-One Tourism"
              >
                <span className="account-open-logo-wordmark">
                  A<span>ONE</span>
                </span>
                <span className="account-open-logo-tagline">
                  All India Tour Organisers
                </span>
              </div>
            )}
          </div>

          <h1 className="account-open-hero-title">
            Tour booking, now effortless
          </h1>
          <p className="account-open-hero-sub">
            Less reading, less typing. Tap and your ticket is ready.
          </p>

          <ul className="account-open-features">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <li className="account-open-feature-item" key={item.title}>
                  <span
                    className="account-open-feature-icon"
                    aria-hidden="true"
                  >
                    <Icon size={20} strokeWidth={1.85} />
                  </span>
                  <div className="account-open-feature-text">
                    <strong>{item.title}</strong>
                    <span>{item.description}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      <section
        className="account-open-form-panel"
        aria-labelledby={formLabelledBy}
      >
        <div className="account-open-form-wrap">{children}</div>
      </section>
    </main>
  );
}
