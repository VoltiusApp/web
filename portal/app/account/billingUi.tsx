import { ApiError, CONTACT_EMAIL, billingErrorMessage } from "../../lib/api";

export interface ErrorView {
  text: string;
  link?: { href: string; label: string };
}

export function formatMoney(minor: number, currency: string): string {
  const format = new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase() });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(minor / 10 ** digits).replace("-", "−");
}

export function formatDate(seconds: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(seconds * 1000));
}

export function formatPeriod(from: number, to: number): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })
    .formatRange(new Date(from * 1000), new Date(to * 1000));
}

export function errorView(err: unknown, action: "upgrade" | "switch", generic: string): ErrorView {
  const code = err instanceof ApiError ? err.code : null;
  if (action === "upgrade" && code === "RESUME_FIRST") {
    return { text: "Resume your subscription before upgrading." };
  }
  if (action === "switch") {
    switch (code) {
      case "RESUME_FIRST":
        return { text: "Resume your subscription before switching plans." };
      case "TRIAL_ACTIVE":
        return { text: "Plan changes open after your next renewal, or", link: { href: `mailto:${CONTACT_EMAIL}`, label: "contact us." } };
      case "UNSUPPORTED_CURRENCY":
        return { text: "Plan changes aren't available in your billing currency yet,", link: { href: `mailto:${CONTACT_EMAIL}`, label: "contact us." } };
      case "NOT_A_DOWNGRADE":
        return { text: "This plan is not below your current plan." };
    }
  }
  const mapped = billingErrorMessage(err);
  if (mapped) return { text: mapped };
  const body = err instanceof ApiError ? err.body : null;
  const invoiceUrl = typeof body?.invoice_url === "string" ? body.invoice_url : null;
  switch (code) {
    case "PAYMENT_PENDING":
      return invoiceUrl
        ? { text: "", link: { href: invoiceUrl, label: "Finish your pending payment" } }
        : { text: "Finish your pending payment." };
    case "TRIAL_ACTIVE":
      return { text: "Plan changes open after your next renewal, or", link: { href: `mailto:${CONTACT_EMAIL}`, label: "contact us." } };
    case "UNSUPPORTED_CURRENCY":
      return { text: "Plan changes aren't available in your billing currency yet,", link: { href: `mailto:${CONTACT_EMAIL}`, label: "contact us." } };
    case "PLAN_MANAGED":
      return { text: "Your plan is managed by our team.", link: { href: `mailto:${CONTACT_EMAIL}`, label: "Contact us to change it." } };
  }
  return { text: typeof body?.message === "string" ? body.message : generic };
}

export function ErrorText({ error }: { error: ErrorView }) {
  return (
    <p className="mt-4 text-sm text-red-400" role="alert">
      {error.text}
      {error.link && (
        <>
          {error.text && " "}
          <a href={error.link.href} className="underline hover:text-red-300">{error.link.label}</a>
        </>
      )}
    </p>
  );
}

export const MAX_SEATS = 1000;

/** The `used` count of a SEATS_BELOW_MEMBERS refusal, capped at MAX_SEATS, else null. */
export function seatsUsedFloor(err: unknown): number | null {
  const used = err instanceof ApiError && err.code === "SEATS_BELOW_MEMBERS" ? err.body?.used : null;
  return typeof used === "number" ? Math.min(used, MAX_SEATS) : null;
}

export function SeatStepper({ seats, floor, disabled, onChange, note }: {
  seats: number;
  floor: number;
  disabled: boolean;
  onChange: (n: number) => void;
  note?: string;
}) {
  const stepClass = "w-7 h-7 rounded-lg border border-[#1e1e2e] bg-[#0a0a0f] text-zinc-400 hover:text-white hover:border-zinc-600 disabled:opacity-40 disabled:hover:text-zinc-400 disabled:hover:border-[#1e1e2e] transition-colors";
  return (
    <div className="mb-4 flex items-center gap-2.5 text-xs text-zinc-500">
      <span>Seats</span>
      <button onClick={() => onChange(seats - 1)} disabled={disabled || seats <= floor} className={stepClass} aria-label="Remove seat">−</button>
      <span className="w-7 text-center text-sm font-semibold text-white" aria-live="polite">{seats}</span>
      <button onClick={() => onChange(seats + 1)} disabled={disabled || seats >= MAX_SEATS} className={stepClass} aria-label="Add seat">+</button>
      <span>
        min. {floor}
        {note && ` · ${note}`}
      </span>
    </div>
  );
}
