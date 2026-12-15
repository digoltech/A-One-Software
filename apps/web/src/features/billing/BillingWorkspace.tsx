"use client";

import { ShieldCheck, CheckCircle2, Server, Key } from "lucide-react";
import { SectionHeader } from "../../ui/SectionHeader";
import "../../styles/billing.css";

export function BillingWorkspace(props: { embedded?: boolean }) {
  void props;
  return (
    <div className="billing-workspace">
      <SectionHeader
        title="Software Edition & License"
        description="A-One Fleet Management Standalone Single-Tenant Operating System."
      />

      <div
        style={{
          maxWidth: 840,
          margin: "24px 0",
          display: "flex",
          flexDirection: "column",
          gap: 20,
        }}
      >
        {/* Status Card */}
        <div
          style={{
            backgroundColor: "var(--card-bg, #1e293b)",
            border: "1px solid var(--border-color, #334155)",
            borderRadius: 16,
            padding: 24,
            display: "flex",
            gap: 20,
            alignItems: "flex-start",
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: 12,
              backgroundColor: "rgba(16, 185, 129, 0.15)",
              color: "#10b981",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={28} />
          </div>
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                marginBottom: 6,
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: 18,
                  fontWeight: 700,
                  color: "var(--text-primary, #f8fafc)",
                }}
              >
                Standalone Single-Tenant License
              </h3>
              <span
                style={{
                  backgroundColor: "rgba(16, 185, 129, 0.2)",
                  color: "#10b981",
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                PERPETUAL
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 14,
                color: "var(--text-secondary, #94a3b8)",
                lineHeight: 1.5,
              }}
            >
              This deployment is running in dedicated standalone single-tenant
              mode. All operational features—fleet management, counter bookings,
              driver and bus scheduling, live seat layouts, and finance
              ledgers—are fully unlocked with zero SaaS subscription
              dependencies or gateway billing locks.
            </p>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: 16,
          }}
        >
          <div
            style={{
              backgroundColor: "var(--card-bg, #1e293b)",
              border: "1px solid var(--border-color, #334155)",
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
                color: "#38bdf8",
              }}
            >
              <Server size={18} />
              <strong style={{ fontSize: 14 }}>Isolated Tenant</strong>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--text-secondary, #94a3b8)",
              }}
            >
              All database records and transactions belong exclusively to your
              organization. No data leakage or shared cloud tenant isolation
              risks.
            </p>
          </div>

          <div
            style={{
              backgroundColor: "var(--card-bg, #1e293b)",
              border: "1px solid var(--border-color, #334155)",
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
                color: "#a855f7",
              }}
            >
              <Key size={18} />
              <strong style={{ fontSize: 14 }}>Counter & Cash Ready</strong>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--text-secondary, #94a3b8)",
              }}
            >
              Payment processing operates in counter cash / direct manual
              reconciliation mode, eliminating third-party transaction fees.
            </p>
          </div>

          <div
            style={{
              backgroundColor: "var(--card-bg, #1e293b)",
              border: "1px solid var(--border-color, #334155)",
              borderRadius: 12,
              padding: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
                color: "#10b981",
              }}
            >
              <CheckCircle2 size={18} />
              <strong style={{ fontSize: 14 }}>Unlimited Scale</strong>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                color: "var(--text-secondary, #94a3b8)",
              }}
            >
              No quotas on buses, routes, branches, trip occurrences, or agent
              accounts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
