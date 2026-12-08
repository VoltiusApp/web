"use client";

import { useEffect, useRef, useState } from "react";
import { planById } from "@shared/plans";
import { ApiError, scheduleDowngrade, type DowngradePlan, type SubscriptionInfo } from "../../lib/api";
import { ErrorText, MAX_SEATS, SeatStepper, errorView, formatDate, formatMoney, seatsUsedFloor, type ErrorView } from "./billingUi";

interface Props {
  plan: DowngradePlan;
  /** Label of the plan being replaced, e.g. "Business". */
  currentPlanName: string;
  /** When the current period ends and the switch takes effect. */
  effectiveAt: number | null;
  interval: "month" | "year" | null;
  initialSeats: number;
  minSeats: number;
  /** Shown for a Pro target: members other than the owner. */
  membersLosingAccess: number;
  token: string;
  onClose: () => void;
  onScheduled: (info: SubscriptionInfo) => void;
}

const GENERIC_ERROR = "Couldn't schedule the switch. Try again or contact us.";
const UNCONFIRMED_ERROR = "We couldn't confirm the switch — refresh to see your current plan.";

/** Price after the switch, in cents, from the portal's catalogue: annual plans bill twelve times the annual rate. */
function priceFrom(plan: DowngradePlan, seats: number, interval: "month" | "year"): number | null {
  const entry = planById(plan);
  if (!entry) return null;
  const unit = interval === "year" ? entry.annualPrice * 12 : entry.monthlyPrice;
  return unit * (entry.perSeat ? seats : 1) * 100;
}

export default function DowngradeModal({
  plan, currentPlanName, effectiveAt, interval, initialSeats, minSeats, membersLosingAccess, token, onClose, onScheduled,
}: Props) {
  const entry = planById(plan);
  const planName = entry?.name ?? plan;
  const perSeat = entry?.perSeat ?? false;
  const [floor, setFloor] = useState(minSeats);
  const [seats, setSeats] = useState(Math.min(MAX_SEATS, Math.max(minSeats, initialSeats)));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<ErrorView | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !submitting) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [submitting, onClose]);

  function changeSeats(n: number) {
    if (unconfirmed || n < floor || n > MAX_SEATS || n === seats) return;
    setSeats(n);
    setError(null);
  }

  async function confirm() {
    if (inFlight.current || unconfirmed) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(null);
    try {
      onScheduled(await scheduleDowngrade(plan, perSeat ? seats : undefined, token));
    } catch (err) {
      inFlight.current = false;
      setSubmitting(false);
      if (!(err instanceof ApiError) || err.status >= 500) {
        setUnconfirmed(true);
        setError({ text: UNCONFIRMED_ERROR });
        return;
      }
      const atLeast = seatsUsedFloor(err);
      if (atLeast !== null) {
        setFloor((f) => Math.max(f, atLeast));
        setSeats((s) => Math.max(s, atLeast));
      }
      setError(errorView(err, "switch", GENERIC_ERROR));
    }
  }

  const date = effectiveAt !== null ? formatDate(effectiveAt) : null;
  const price = interval ? priceFrom(plan, seats, interval) : null;
  const losing = perSeat ? 0 : membersLosingAccess;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => { if (!submitting) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="downgrade-title"
        className="w-full max-w-[460px] rounded-2xl border border-[#1e1e2e] bg-[#111118] p-7 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="downgrade-title" className="text-xl font-bold text-white">Switch to {planName}</h2>
        <p className="mt-1 mb-5 text-sm text-zinc-500">
          You keep {currentPlanName} until {date ?? "the end of your billing period"}.
          {price !== null && interval && (
            <> From then on you pay <span className="text-zinc-200 tabular-nums" data-testid="downgrade-price">{formatMoney(price, "usd")}</span> + tax per {interval}.</>
          )}
          {" "}No refund for the current period.
        </p>

        {perSeat && (
          <SeatStepper
            seats={seats}
            floor={floor}
            disabled={submitting || unconfirmed}
            onChange={changeSeats}
            note={interval ? `billed ${interval === "year" ? "annually" : "monthly"}` : undefined}
          />
        )}

        {losing > 0 && (
          <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100" role="status">
            {losing} {losing === 1 ? "member" : "members"} will lose access to your team on {date ?? "that date"}.
          </p>
        )}

        {error && <ErrorText error={error} />}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 py-2.5 rounded-xl border border-[#1e1e2e] hover:border-zinc-600 text-zinc-400 hover:text-white text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          {unconfirmed ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-sm font-semibold transition-colors"
            >
              Refresh
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void confirm()}
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:hover:bg-cyan-500 text-black text-sm font-semibold transition-colors"
            >
              {submitting ? "Scheduling…" : "Schedule switch"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
