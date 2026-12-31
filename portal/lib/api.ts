import { BUILD_TIME_API_URL, trimApiUrl } from "./apiUrl";
import { INVITATION_NOT_FOUND, INVITATION_WITHDRAWN, REGISTRATION_CLOSED } from "./messages";

let apiBasePromise: Promise<string> | null = null;

/** The API this portal talks to, set at runtime by the server that serves it (`VOLTIUS_API_URL`). */
export function apiBase(): Promise<string> {
  apiBasePromise ??= fetch("/runtime-config", { cache: "no-store" })
    .then((res): Promise<{ apiUrl?: string }> => (res.ok ? res.json() : Promise.resolve({})))
    .then((config) => trimApiUrl(config.apiUrl || BUILD_TIME_API_URL))
    .catch(() => BUILD_TIME_API_URL);
  return apiBasePromise;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** The `{"error": CODE, ...}` body the server sends with a refusal it wants told apart. */
  get body(): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(this.message);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  get code(): string | null {
    const code = this.body?.error;
    return typeof code === "string" ? code : null;
  }
}

async function request<T>(
  path: string,
  options?: RequestInit,
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${await apiBase()}${path}`, { ...options, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new ApiError(res.status, text || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface ChallengeResponse {
  account_id: string;
}

export interface AuthResponse {
  jwt_token: string;
  refresh_token: string;
  tier: string;
  trial_ends_at: number | null;
  wrapped_user_secrets?: string | null;
}

export interface RegisterResponse extends AuthResponse {
  withdrawn_invitations?: { team_name: string }[];
}

export interface ServerMeta {
  self_hosted: boolean;
  billing_enabled: boolean;
  registration_enabled: boolean;
  team_invites_enabled: boolean;
}

export function getMeta(): Promise<ServerMeta> {
  return request<ServerMeta>("/v1/meta");
}

export interface MeResponse {
  email: string;
  display_name: string;
  account_id: string;
  tier: string;
  trial_ends_at: number | null;
  email_verified: boolean;
  email_undeliverable?: boolean;
  wrapped_user_secrets: string | null;
  handle: string;
  handle_is_custom: boolean;
  handle_managed?: boolean;
  two_factor_enabled?: boolean;
}

export type TwoFactorProof = { code: string } | { recoveryCode: string } | { passkeyCode: string };

function proofBody(proof?: TwoFactorProof | null): { code?: string; recovery_code?: string; passkey_code?: string } {
  if (!proof) return {};
  if ("code" in proof) return { code: proof.code.trim() };
  if ("recoveryCode" in proof) return { recovery_code: proof.recoveryCode.trim() };
  return { passkey_code: proof.passkeyCode };
}

const TWO_FACTOR_MESSAGES: Record<string, string> = {
  TWO_FACTOR_REQUIRED: "Enter the code from your authenticator app.",
  TWO_FACTOR_INVALID: "Wrong code. Try the next one your app shows.",
  TWO_FACTOR_LOCKED: "Too many wrong codes. Try again in 15 minutes.",
  TWO_FACTOR_UNAVAILABLE: "This server cannot check authenticator codes right now. Use a recovery code.",
};

/** What to tell the user when a refusal is about the second factor, else null. */
export function twoFactorMessage(err: unknown): string | null {
  const code = err instanceof ApiError ? err.body?.error : null;
  return typeof code === "string" ? (TWO_FACTOR_MESSAGES[code] ?? null) : null;
}

export interface TwoFactorChallenge {
  pending_token: string;
  /** Any of "totp", "passkey" and "recovery". */
  methods: string[];
}

export type PasskeyPurpose = "sign_in" | "step_up" | "register";

export interface PasskeyHandle {
  handle: string;
}

export interface PasskeyCeremony {
  purpose: PasskeyPurpose;
  email: string;
  options: { publicKey: Record<string, unknown> };
}

/** The code stays in the page that asked for it, or travels to the app in `redirect`. */
export interface PasskeyResult {
  code?: string;
  redirect?: string;
}

export interface Factors {
  totp: boolean;
  passkeys: { id: string; name: string }[];
}

export type LoginResult = { session: AuthResponse } | { challenge: TwoFactorChallenge };

export interface CheckoutResponse {
  checkout_url: string;
}

export interface PortalResponse {
  portal_url: string;
}

export function getChallenge(email: string): Promise<ChallengeResponse> {
  return request<ChallengeResponse>(
    `/v1/auth/challenge?email=${encodeURIComponent(email)}`,
  );
}

export interface NewAccount {
  email: string;
  authKey: string;
  accountId: string;
  wrappedUserSecrets: string;
  publicKey: string;
  /** An emailed invitation's token, which lets its addressee register on a server with registration closed. */
  invitation?: string;
}

export function register(account: NewAccount): Promise<RegisterResponse> {
  return request<RegisterResponse>("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: account.email,
      auth_key: account.authKey,
      account_id: account.accountId,
      wrapped_user_secrets: account.wrappedUserSecrets,
      public_key: account.publicKey,
      supports_trial_activation: true,
      ...(account.invitation && { invitation: account.invitation }),
    }),
  });
}

const REGISTER_MESSAGES: Record<string, string> = {
  REGISTRATION_DISABLED: REGISTRATION_CLOSED,
  INVITATION_NOT_FOUND,
  INVITATION_EMAIL_MISMATCH: "This invitation was sent to a different email address.",
  INVITATION_WITHDRAWN,
};

export function registerErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const code = err.body?.error;
    if (typeof code === "string" && REGISTER_MESSAGES[code]) return REGISTER_MESSAGES[code];
    if (err.status === 409) return "An account with this email already exists. Sign in instead.";
    if (err.status === 429) return "Too many attempts. Try again later.";
  }
  return err instanceof Error ? err.message : "Signup failed.";
}

export function getMe(token: string): Promise<MeResponse> {
  return request<MeResponse>("/v1/auth/me", {}, token);
}

export function updateEmail(newEmail: string, authKey: string, token: string): Promise<void> {
  return request<void>(
    "/v1/auth/email",
    { method: "PUT", body: JSON.stringify({ new_email: newEmail, auth_key: authKey }) },
    token,
  );
}

export function updateHandle(handle: string, token: string): Promise<void> {
  return request<void>(
    "/v1/users/me/handle",
    { method: "PUT", body: JSON.stringify({ handle }) },
    token,
  );
}

export function updatePassword(
  oldAuthKey: string,
  newAuthKey: string,
  newWrappedUserSecrets: string,
  token: string,
  proof?: TwoFactorProof | null,
): Promise<AuthResponse> {
  return request<AuthResponse>(
    "/v1/auth/password",
    {
      method: "PUT",
      body: JSON.stringify({
        old_auth_key: oldAuthKey,
        new_auth_key: newAuthKey,
        new_wrapped_user_secrets: newWrappedUserSecrets,
        ...proofBody(proof),
      }),
    },
    token,
  );
}

/** A session, or the challenge an account with two-factor sign-in answers the password with. */
export async function login(authKey: string, accountId: string): Promise<LoginResult> {
  try {
    const session = await request<AuthResponse>("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ auth_key: authKey, account_id: accountId }),
    });
    return { session };
  } catch (err) {
    const body = err instanceof ApiError && err.status === 428 ? err.body : null;
    if (body?.error !== "TWO_FACTOR_REQUIRED" || typeof body.pending_token !== "string") throw err;
    return {
      challenge: {
        pending_token: body.pending_token,
        methods: Array.isArray(body.methods) ? body.methods.filter((m): m is string => typeof m === "string") : ["totp"],
      },
    };
  }
}

export function loginSecondFactor(pendingToken: string, proof: TwoFactorProof): Promise<AuthResponse> {
  return request<AuthResponse>("/v1/auth/login/2fa", {
    method: "POST",
    body: JSON.stringify({ pending_token: pendingToken, ...proofBody(proof) }),
  });
}

const INLINE = { return_to: { kind: "inline" } };

export function passkeySignInHandle(pendingToken: string): Promise<PasskeyHandle> {
  return request<PasskeyHandle>("/v1/auth/login/2fa/passkey", {
    method: "POST",
    body: JSON.stringify({ pending_token: pendingToken, ...INLINE }),
  });
}

export function passkeyStepUpHandle(token: string): Promise<PasskeyHandle> {
  return request<PasskeyHandle>("/v1/auth/2fa/passkeys/step-up", { method: "POST", body: JSON.stringify(INLINE) }, token);
}

export function beginPasskey(handle: string): Promise<PasskeyCeremony> {
  return request<PasskeyCeremony>("/v1/auth/passkey/begin", { method: "POST", body: JSON.stringify({ handle }) });
}

export function finishPasskey(handle: string, response: unknown): Promise<PasskeyResult> {
  return request<PasskeyResult>("/v1/auth/passkey/finish", {
    method: "POST",
    body: JSON.stringify({ handle, response }),
  });
}

/** What the account can confirm a change with. A server that predates passkeys only knows codes. */
export async function getFactorMethods(token: string): Promise<string[]> {
  try {
    const factors = await request<Factors>("/v1/auth/2fa", {}, token);
    return [...(factors.totp ? ["totp"] : []), ...(factors.passkeys.length ? ["passkey"] : []), "recovery"];
  } catch {
    return ["totp", "recovery"];
  }
}

export function verifyEmail(token: string): Promise<{ email: string; user_id: string }> {
  return request<{ email: string; user_id: string }>("/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export function resendVerificationEmail(token: string): Promise<void> {
  return request<void>("/v1/auth/resend-verification-email", { method: "POST" }, token);
}

export function getCheckoutUrl(plan: string, token: string, seats?: number, billingPeriod?: "annual" | "monthly"): Promise<CheckoutResponse> {
  return request<CheckoutResponse>(
    "/v1/billing/checkout",
    { method: "POST", body: JSON.stringify({ plan, ...(seats !== undefined && { seats }), ...(billingPeriod && { billing_period: billingPeriod }) }) },
    token,
  );
}

export interface TrialActivation {
  plan: string;
  trial_ends_at: number;
}

export function activateTrial(plan: "pro" | "teams", token: string): Promise<TrialActivation> {
  return request<TrialActivation>(
    "/v1/billing/trial",
    { method: "POST", body: JSON.stringify({ plan, source: "portal" }) },
    token,
  );
}

export interface Promos {
  pro_trial_available: boolean;
  teams_trial_available: boolean;
  email_verified: boolean;
  seen: { promo: string; source: string; occurrence: number | null; at: number }[];
  plan_ended: { kind: "pro_trial" | "teams_trial" | "subscription"; at: number } | null;
  team_ended: { team_id: string; team_name: string; at: number } | null;
  payment_issue: { status: "past_due" | "unpaid"; renews_at: number | null } | null;
}

export function getPromos(token: string): Promise<Promos> {
  return request<Promos>("/v1/promos", {}, token);
}

export function getPortalUrl(token: string): Promise<PortalResponse> {
  return request<PortalResponse>("/v1/billing/portal", { method: "POST" }, token);
}

export function updateSeats(seats: number, token: string): Promise<void> {
  return request<void>(
    "/v1/billing/seats",
    { method: "POST", body: JSON.stringify({ seats }) },
    token,
  );
}

export interface UpgradePreview {
  currency: string;
  /** Minor units, tax included: what confirming charges. */
  amount_due: number;
  subtotal: number;
  tax: number;
  /** Unused time on the current plan, positive. */
  credit: number;
  lines: { description: string; amount: number }[];
  next_renewal_at: number;
  next_renewal_amount: number;
  interval: "month" | "year";
  card: { brand: string; last4: string } | null;
  proration_date: number;
}

export type UpgradePlan = "teams" | "business";

export const CONTACT_EMAIL = "contact@voltius.app";

export const DOWNGRADE_SCHEDULED_MESSAGE = "You have a plan change scheduled. Cancel it before making other changes.";

export type DowngradePlan = "pro" | "teams";

export interface ScheduledChange {
  plan: string;
  seats: number | null;
  effective_at: number;
}

export interface DowngradeResult extends SubscriptionInfo {
  members_losing_access: number;
}

/** `seats` only for a per-seat target; the server defaults it to the current quantity. */
export function scheduleDowngrade(plan: DowngradePlan, seats: number | undefined, token: string): Promise<DowngradeResult> {
  return request<DowngradeResult>(
    "/v1/billing/downgrade",
    { method: "POST", body: JSON.stringify(seats === undefined ? { plan } : { plan, seats }) },
    token,
  );
}

/** 404 NO_SCHEDULED_CHANGE when nothing is scheduled. */
export function cancelScheduledChange(token: string): Promise<SubscriptionInfo> {
  return request<SubscriptionInfo>("/v1/billing/downgrade", { method: "DELETE" }, token);
}

/** Copy for the billing refusals any billing action can meet, else null. */
export function billingErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null;
  switch (err.code) {
    case "SEATS_BELOW_MEMBERS": {
      const used = err.body?.used;
      return typeof used === "number"
        ? `You have ${used} members; remove members before lowering seats below ${used}.`
        : "Remove members before lowering seats.";
    }
    case "BILLING_MIGRATION_PENDING":
      return "Billing is moving to a new provider; contact us if you need a change now.";
    case "RESUME_FIRST":
      return "Resume your subscription before changing your plan.";
    case "DOWNGRADE_SCHEDULED":
      return DOWNGRADE_SCHEDULED_MESSAGE;
    default:
      return null;
  }
}

export function previewUpgrade(plan: UpgradePlan, seats: number, token: string): Promise<UpgradePreview> {
  return request<UpgradePreview>(
    "/v1/billing/upgrade/preview",
    { method: "POST", body: JSON.stringify({ plan, seats }) },
    token,
  );
}

export function applyUpgrade(plan: UpgradePlan, seats: number, prorationDate: number, token: string): Promise<SubscriptionInfo> {
  return request<SubscriptionInfo>(
    "/v1/billing/upgrade",
    { method: "POST", body: JSON.stringify({ plan, seats, proration_date: prorationDate }) },
    token,
  );
}

export interface RefreshResponse {
  jwt_token: string;
}

export interface SubscriptionInfo {
  tier: string;
  status: string | null;
  cancelled: boolean;
  renews_at: number | null;
  ends_at: number | null;
  seats: number | null;
  effective_seats: number | null;
  used_seats: number | null;
  trial_ends_at: number | null;
  /** Legacy name; read `has_paid_subscription ?? has_ls_subscription`. */
  has_ls_subscription: boolean;
  /** Absent on servers that predate Stripe billing. */
  has_paid_subscription?: boolean;
  billing_provider?: string | null;
  /** Null until the subscription's next webhook fills it in. */
  interval?: "month" | "year" | null;
  scheduled_change?: ScheduledChange | null;
}

export interface InvitationDetails {
  team_name: string;
  /** Absent on servers that predate invitation sign-up. */
  email?: string;
  inviter_display_name: string;
  role: string;
  expires_at: number;
}

export function getInvitation(token: string): Promise<InvitationDetails> {
  return request<InvitationDetails>(`/v1/invitations/${encodeURIComponent(token)}`);
}

export function acceptInvitation(token: string, authToken: string): Promise<void> {
  return request<void>(
    `/v1/invitations/${encodeURIComponent(token)}/accept`,
    { method: "POST" },
    authToken,
  );
}

export function refreshJwt(refreshToken: string): Promise<RefreshResponse> {
  return request<RefreshResponse>("/v1/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
}

export function getSubscription(token: string): Promise<SubscriptionInfo> {
  return request<SubscriptionInfo>("/v1/billing/subscription", {}, token);
}

export function cancelSubscription(token: string): Promise<SubscriptionInfo> {
  return request<SubscriptionInfo>("/v1/billing/subscription/cancel", { method: "POST" }, token);
}

export function resumeSubscription(token: string): Promise<SubscriptionInfo> {
  return request<SubscriptionInfo>("/v1/billing/subscription/resume", { method: "POST" }, token);
}
