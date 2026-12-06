"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  CONTACT_EMAIL,
  applyUpgrade,
  billingErrorMessage,
  previewUpgrade,
  type SubscriptionInfo,
  type UpgradePlan,
  type UpgradePreview,
} from "../../lib/api";

interface Props {
  plan: UpgradePlan;
  /** Label of the plan being replaced, e.g. "Pro". */
  currentPlanName: string;
  initialSeats: number;
  minSeats: number;
  token: string;
  onClose: () => void;
  onUpgraded: (info: SubscriptionInfo) => void;
}

const PLAN_NAMES: Record<UpgradePlan, string> = { teams: "Teams", business: "Business" };
const GENERIC_ERROR = "Upgrade failed. Try again or contact us.";
const UNCONFIRMED_ERROR = "We couldn't confirm your upgrade. You may already have been charged — refresh before trying again.";
const MAX_SEATS = 1000;
const CARD_BRANDS: Record<string, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  discover: "Discover",
  jcb: "JCB",
  diners: "Diners Club",
  unionpay: "UnionPay",
};

interface Shown {
  seats: number;
  preview: UpgradePreview;
}

interface ErrorView {
  text: string;
  link?: { href: string; label: string };
}

function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** digits).replace("-", "−");
}

function formatDate(seconds: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(seconds * 1000));
}

function formatPeriod(from: number, to: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
    .formatRange(new Date(from * 1000), new Date(to * 1000));
}

function errorView(err: unknown): ErrorView {
  const mapped = billingErrorMessage(err);
  if (mapped) return { text: mapped };
  const body = err instanceof ApiError ? err.body : null;
  const invoiceUrl = typeof body?.invoice_url === "string" ? body.invoice_url : null;
  switch (err instanceof ApiError ? err.code : null) {
    case "PAYMENT_PENDING":
      return invoiceUrl
        ? { text: "", link: { href: invoiceUrl, label: "Finish your pending payment" } }
        : { text: "Finish your pending payment." };
    case "TRIAL_ACTIVE":
      return { text: "Upgrade when your trial ends, or", link: { href: `mailto:${CONTACT_EMAIL}`, label: "contact us." } };
    case "PLAN_MANAGED":
      return { text: "Your plan is managed by our team.", link: { href: `mailto:${CONTACT_EMAIL}`, label: "Contact us to change it." } };
  }
  return { text: typeof body?.message === "string" ? body.message : GENERIC_ERROR };
}

export default function UpgradeModal({ plan, currentPlanName, initialSeats, minSeats, token, onClose, onUpgraded }: Props) {
  const [floor, setFloor] = useState(minSeats);
  const [seats, setSeats] = useState(Math.max(minSeats, initialSeats));
  const [shown, setShown] = useState<Shown | null>(null);
  const [previewing, setPreviewing] = useState(true);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<ErrorView | null>(null);
  const [card, setCard] = useState<UpgradePreview["card"]>(null);
  const [priceChanged, setPriceChanged] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const latest = useRef(0);
  const inFlight = useRef(false);
  const planName = PLAN_NAMES[plan];

  const raiseFloor = useCallback((err: unknown) => {
    const used = err instanceof ApiError && err.code === "SEATS_BELOW_MEMBERS" ? err.body?.used : null;
    if (typeof used !== "number") return;
    const atLeast = Math.min(used, MAX_SEATS);
    setFloor((f) => Math.max(f, atLeast));
    setSeats((s) => Math.max(s, atLeast));
  }, []);

  const runPreview = useCallback(async (n: number, opts: { keepError?: boolean; compareTo?: number } = {}) => {
    const id = ++latest.current;
    setPreviewing(true);
    try {
      const preview = await previewUpgrade(plan, n, token);
      if (id !== latest.current) return;
      setShown({ seats: n, preview });
      setCard(preview.card);
      if (!opts.keepError) setError(null);
      if (opts.compareTo !== undefined && preview.amount_due !== opts.compareTo) setPriceChanged(true);
    } catch (err) {
      if (id !== latest.current) return;
      setShown(null);
      raiseFloor(err);
      setError(errorView(err));
    } finally {
      if (id === latest.current) setPreviewing(false);
    }
  }, [plan, token, raiseFloor]);

  useEffect(() => {
    const timer = setTimeout(() => void runPreview(seats), 300);
    return () => clearTimeout(timer);
  }, [seats, runPreview]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !applying) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applying, onClose]);

  function changeSeats(n: number) {
    if (unconfirmed || n < floor || n > MAX_SEATS || n === seats) return;
    latest.current++;
    setPreviewing(true);
    setPriceChanged(false);
    setSeats(n);
  }

  async function confirm() {
    if (inFlight.current || unconfirmed || !shown || previewing || applying || shown.seats !== seats) return;
    inFlight.current = true;
    const { seats: paidSeats, preview } = shown;
    setApplying(true);
    setError(null);
    setPriceChanged(false);
    try {
      onUpgraded(await applyUpgrade(plan, paidSeats, preview.proration_date, token));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      const invoiceUrl = err instanceof ApiError ? err.body?.invoice_url : null;
      if (code === "PAYMENT_REQUIRED" && typeof invoiceUrl === "string") {
        window.location.href = invoiceUrl;
        return;
      }
      inFlight.current = false;
      setApplying(false);
      setShown(null);
      if (!(err instanceof ApiError) || err.status >= 500) {
        latest.current++;
        setPreviewing(false);
        setUnconfirmed(true);
        setError({ text: UNCONFIRMED_ERROR });
        return;
      }
      if (code === "PREVIEW_EXPIRED") {
        void runPreview(paidSeats, { compareTo: preview.amount_due });
        return;
      }
      const used = err.body?.used;
      raiseFloor(err);
      setError(errorView(err));
      if (!(code === "SEATS_BELOW_MEMBERS" && typeof used === "number" && used > paidSeats)) {
        void runPreview(paidSeats, { keepError: true });
      }
    }
  }

  const preview = shown?.preview ?? null;
  const money = (minor: number) => formatMoney(minor, preview?.currency ?? "usd");
  const adjustment = preview ? preview.amount_due - preview.subtotal - preview.tax : 0;
  const canConfirm = !!shown && !previewing && !applying && !unconfirmed && shown.seats === seats;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onClick={() => { if (!applying) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="upgrade-title"
        className="w-full max-w-[460px] rounded-2xl border border-[#1e1e2e] bg-[#111118] p-7 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="upgrade-title" className="text-xl font-bold text-white">Upgrade to {planName}</h2>
        <p className="mt-1 mb-5 text-sm text-zinc-500">
          Your {currentPlanName} subscription becomes {planName}. {card ? "Same card, same renewal date." : "Same renewal date."}
        </p>

        <div className="mb-4 flex items-center gap-2.5 text-xs text-zinc-500">
          <span>Seats</span>
          <button
            onClick={() => changeSeats(seats - 1)}
            disabled={applying || unconfirmed || seats <= floor}
            className="w-7 h-7 rounded-lg border border-[#1e1e2e] bg-[#0a0a0f] text-zinc-400 hover:text-white hover:border-zinc-600 disabled:opacity-40 disabled:hover:text-zinc-400 disabled:hover:border-[#1e1e2e] transition-colors"
            aria-label="Remove seat"
          >−</button>
          <span className="w-7 text-center text-sm font-semibold text-white" aria-live="polite">{seats}</span>
          <button
            onClick={() => changeSeats(seats + 1)}
            disabled={applying || unconfirmed || seats >= MAX_SEATS}
            className="w-7 h-7 rounded-lg border border-[#1e1e2e] bg-[#0a0a0f] text-zinc-400 hover:text-white hover:border-zinc-600 disabled:opacity-40 disabled:hover:text-zinc-400 disabled:hover:border-[#1e1e2e] transition-colors"
            aria-label="Add seat"
          >+</button>
          <span>
            min. {floor}
            {preview && ` · billed ${preview.interval === "year" ? "annually" : "monthly"}`}
          </span>
        </div>

        <div className={`border-t border-[#1e1e2e] pt-3.5 transition-opacity ${previewing ? "opacity-50" : ""}`} aria-busy={previewing}>
          {preview && shown ? (
            <>
              <div className="flex justify-between gap-4 py-1 text-sm text-zinc-400">
                <span>{planName} · {shown.seats} {shown.seats === 1 ? "seat" : "seats"} · {formatPeriod(preview.proration_date, preview.next_renewal_at)}</span>
                <span className="text-zinc-200 tabular-nums">{money(preview.subtotal + preview.credit)}</span>
              </div>
              {preview.credit > 0 && (
                <div className="flex justify-between gap-4 py-1 text-sm text-zinc-400">
                  <span>Unused time on {currentPlanName}</span>
                  <span className="text-cyan-400 tabular-nums">{money(-preview.credit)}</span>
                </div>
              )}
              {adjustment !== 0 && (
                <div className="flex justify-between gap-4 py-1 text-sm text-zinc-400">
                  <span>Adjustments</span>
                  <span className="text-zinc-200 tabular-nums">{money(adjustment)}</span>
                </div>
              )}
              <div className="flex justify-between gap-4 py-1 text-sm text-zinc-400">
                <span>Tax</span>
                <span className="text-zinc-200 tabular-nums">{money(preview.tax)}</span>
              </div>
              <div className="mt-2.5 flex justify-between border-t border-[#1e1e2e] pt-3 text-base font-bold text-white">
                <span>Due today</span>
                <span className="tabular-nums" data-testid="upgrade-total">{money(preview.amount_due)}</span>
              </div>
              <p className="mt-1.5 text-xs text-zinc-500">
                Then {money(preview.next_renewal_amount)} + tax per {preview.interval === "year" ? "year" : "month"}, renewing {formatDate(preview.next_renewal_at)}.
              </p>
            </>
          ) : previewing ? (
            <p className="py-6 text-center text-sm text-zinc-500">Calculating your price…</p>
          ) : null}
        </div>

        {priceChanged && !error && (
          <p className="mt-4 text-sm text-amber-300" role="status">Price updated — please review before confirming.</p>
        )}

        {error && (
          <p className="mt-4 text-sm text-red-400" role="alert">
            {error.text}
            {error.link && (
              <>
                {error.text && " "}
                <a href={error.link.href} className="underline hover:text-red-300">{error.link.label}</a>
              </>
            )}
          </p>
        )}

        {card && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#1e1e2e] bg-[#0a0a0f] px-3 py-2 text-xs text-zinc-400">
            <span aria-hidden>💳</span>
            <span>Charged to <b className="text-zinc-200">{CARD_BRANDS[card.brand] ?? card.brand} •••• {card.last4}</b></span>
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={applying}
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
              disabled={!canConfirm}
              className="flex-1 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 disabled:hover:bg-cyan-500 text-black text-sm font-semibold transition-colors"
            >
              {applying ? "Processing…" : preview && shown?.seats === seats ? `Confirm and pay ${money(preview.amount_due)}` : "Confirm and pay"}
            </button>
          )}
        </div>
        <p className="mt-3 text-center text-[11px] text-zinc-600">Payments are processed by Stripe, our reseller and merchant of record.</p>
      </div>
    </div>
  );
}
