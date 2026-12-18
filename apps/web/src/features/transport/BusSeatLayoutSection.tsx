"use client";

import { useEffect, useState } from "react";
import {
  Accessibility,
  Armchair,
  Ban,
  BedDouble,
  RotateCcw,
  Venus,
  X,
} from "lucide-react";
import { useTranslations } from "../../i18n/LocaleProvider";
import type {
  BusSeatConfig,
  BusSeatPattern,
  BusSeatRule,
} from "./fleet-formatters";
import "../../styles/bus-detail.css";

type DeckSeat = { code: string; sleeper: boolean };
type DeckRow = { left: DeckSeat[]; right: DeckSeat[] };

function buildDeckRows(
  count: number,
  leftCols: number,
  rightCols: number,
  prefix: string,
  sleeper: boolean,
): DeckRow[] {
  const perRow = leftCols + rightCols;
  const rows: DeckRow[] = [];
  for (let i = 0; i < count; i += perRow) {
    const left: DeckSeat[] = [];
    const right: DeckSeat[] = [];
    for (let c = 0; c < leftCols && i + c < count; c += 1) {
      left.push({ code: `${prefix}${i + c + 1}`, sleeper });
    }
    for (let c = 0; c < rightCols && i + leftCols + c < count; c += 1) {
      right.push({ code: `${prefix}${i + leftCols + c + 1}`, sleeper });
    }
    rows.push({ left, right });
  }
  return rows;
}

const PATTERNS: BusSeatPattern[] = ["2+2", "2+1", "1+1", "3+2"];

export function BusSeatLayoutSection({
  busType,
  totalSeats,
  value,
  onChange,
  disabled = false,
  showPatternControls = true,
}: {
  busType: "SEATER" | "SLEEPER" | "SEATER_SLEEPER";
  totalSeats: number;
  value: BusSeatConfig;
  onChange: (next: BusSeatConfig) => void;
  disabled?: boolean;
  showPatternControls?: boolean;
}) {
  const t = useTranslations();
  const [activeSeat, setActiveSeat] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSeat) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveSeat(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSeat]);

  const totalCount = Math.min(100, Math.max(1, totalSeats || 1));
  const [leftStr, rightStr] = value.pattern.split("+");
  const leftCols = Number(leftStr) || 2;
  const rightCols = Number(rightStr) || 2;
  const isMixed = busType === "SEATER_SLEEPER";
  const isSleeper = busType === "SLEEPER";
  const lowerCount =
    isMixed || isSleeper ? Math.ceil(totalCount / 2) : totalCount;
  const upperCount = isMixed || isSleeper ? totalCount - lowerCount : 0;

  const lowerRows = buildDeckRows(
    lowerCount,
    leftCols,
    rightCols,
    isSleeper ? "L" : "S",
    isSleeper,
  );
  const upperRows = upperCount
    ? buildDeckRows(upperCount, leftCols, rightCols, "U", true)
    : [];

  function applySeatRule(code: string, nextRule: BusSeatRule) {
    if (disabled) return;
    const nextRules = { ...value.seatRules };
    if (nextRule === "ALL") delete nextRules[code];
    else nextRules[code] = nextRule;
    onChange({ ...value, seatRules: nextRules });
    setActiveSeat(null);
  }

  const femaleSeats = Object.entries(value.seatRules)
    .filter(([, rule]) => rule === "FEMALE")
    .map(([code]) => code);
  const seniorSeats = Object.entries(value.seatRules)
    .filter(([, rule]) => rule === "SENIOR")
    .map(([code]) => code);
  const disabledSeats = Object.entries(value.seatRules)
    .filter(([, rule]) => rule === "DISABLED")
    .map(([code]) => code);
  const hasRules =
    femaleSeats.length > 0 ||
    seniorSeats.length > 0 ||
    disabledSeats.length > 0;

  function renderSeatTile(seat: DeckSeat) {
    const rule = value.seatRules[seat.code] ?? "ALL";
    const ruleClass =
      rule === "FEMALE"
        ? "is-female"
        : rule === "SENIOR"
          ? "is-senior"
          : rule === "DISABLED"
            ? "is-disabled"
            : "";
    return (
      <button
        key={seat.code}
        type="button"
        disabled={disabled}
        className={`bus-seatmap-tile ${seat.sleeper ? "is-sleeper" : ""} ${ruleClass}`}
        aria-pressed={rule !== "ALL"}
        title={
          rule === "FEMALE"
            ? `${seat.code} · ${t("Female only")}`
            : rule === "SENIOR"
              ? `${seat.code} · ${t("Senior citizen")}`
              : rule === "DISABLED"
                ? `${seat.code} · ${t("Unavailable")}`
                : seat.code
        }
        onClick={() => !disabled && setActiveSeat(seat.code)}
      >
        {rule === "FEMALE" ? (
          <Venus size={13} />
        ) : rule === "SENIOR" ? (
          <Accessibility size={13} />
        ) : rule === "DISABLED" ? (
          <Ban size={13} />
        ) : seat.sleeper ? (
          <BedDouble size={13} />
        ) : (
          <Armchair size={13} />
        )}
        <span>{seat.code}</span>
      </button>
    );
  }

  return (
    <div>
      {showPatternControls && (
        <div className="bus-layout-control-group" style={{ marginBottom: 12 }}>
          <span className="bus-layout-control-label">
            {t("Row arrangement")}
          </span>
          <div className="bus-layout-pills">
            {PATTERNS.map((pattern) => (
              <button
                key={pattern}
                type="button"
                className={`bus-layout-pill ${value.pattern === pattern ? "is-active" : ""}`}
                disabled={disabled}
                onClick={() => onChange({ ...value, pattern })}
              >
                {pattern}
              </button>
            ))}
          </div>
        </div>
      )}

      {!disabled && (
        <div className="bus-seat-brush-bar">
          <span className="bus-seat-brush-label">
            {t("Click any seat to choose its type")}
          </span>
          {hasRules && (
            <button
              type="button"
              className="bus-layout-pill"
              onClick={() => onChange({ ...value, seatRules: {} })}
            >
              <RotateCcw size={13} /> {t("Clear rules")}
            </button>
          )}
        </div>
      )}

      {activeSeat && !disabled && (
        <div
          className="bus-seat-type-backdrop"
          onClick={() => setActiveSeat(null)}
        >
          <div
            className="bus-seat-type-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bus-seat-type-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="bus-seat-type-head">
              <strong id="bus-seat-type-title">
                {t("Seat")} {activeSeat}
              </strong>
              <button
                type="button"
                className="bus-seat-type-close"
                aria-label={t("Close")}
                onClick={() => setActiveSeat(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="bus-seat-type-options">
              {(
                [
                  {
                    rule: "ALL" as const,
                    label: "All passengers",
                    icon: <Armchair size={15} />,
                  },
                  {
                    rule: "FEMALE" as const,
                    label: "Female only",
                    icon: <Venus size={15} />,
                  },
                  {
                    rule: "SENIOR" as const,
                    label: "Senior citizen",
                    icon: <Accessibility size={15} />,
                  },
                  {
                    rule: "DISABLED" as const,
                    label: "Unavailable",
                    icon: <Ban size={15} />,
                  },
                ] as const
              ).map((option) => {
                const selected =
                  (value.seatRules[activeSeat] ?? "ALL") === option.rule;
                return (
                  <button
                    key={option.rule}
                    type="button"
                    className={`bus-seat-type-option${selected ? " is-selected" : ""}`}
                    onClick={() => applySeatRule(activeSeat, option.rule)}
                  >
                    {option.icon}
                    <span>{t(option.label)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="bus-seatmap-decks">
        <div className="bus-seatmap-deck">
          <div className="bus-seatmap-deck-head">
            <strong>
              {isSleeper || isMixed ? t("Lower deck") : t("Main deck")}
            </strong>
            <span>
              {lowerCount} {isSleeper ? t("berths") : t("seats")} ·{" "}
              {t("Front / Driver")}
            </span>
          </div>
          <div className="bus-seatmap-rows">
            {lowerRows.map((row, rowIndex) => (
              <div key={`lower-${rowIndex}`} className="bus-seatmap-row">
                <div className="bus-seatmap-side">
                  {row.left.map(renderSeatTile)}
                </div>
                <span className="bus-seatmap-aisle" />
                <div className="bus-seatmap-side">
                  {row.right.map(renderSeatTile)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {upperRows.length > 0 && (
          <div className="bus-seatmap-deck">
            <div className="bus-seatmap-deck-head">
              <strong>{t("Upper deck")}</strong>
              <span>
                {upperCount} {t("berths")}
              </span>
            </div>
            <div className="bus-seatmap-rows">
              {upperRows.map((row, rowIndex) => (
                <div key={`upper-${rowIndex}`} className="bus-seatmap-row">
                  <div className="bus-seatmap-side">
                    {row.left.map(renderSeatTile)}
                  </div>
                  <span className="bus-seatmap-aisle" />
                  <div className="bus-seatmap-side">
                    {row.right.map(renderSeatTile)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {hasRules && (
        <div className="bus-seat-rule-summary">
          {femaleSeats.length > 0 && (
            <span>
              {t("Female only")} ({femaleSeats.length}):{" "}
              {femaleSeats.join(", ")}
            </span>
          )}
          {seniorSeats.length > 0 && (
            <span>
              · {t("Senior citizen")} ({seniorSeats.length}):{" "}
              {seniorSeats.join(", ")}
            </span>
          )}
          {disabledSeats.length > 0 && (
            <span>
              · {t("Unavailable")} ({disabledSeats.length}):{" "}
              {disabledSeats.join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
