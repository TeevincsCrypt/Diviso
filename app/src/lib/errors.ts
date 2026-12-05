import {
  BaseError,
  ContractFunctionRevertedError,
  HttpRequestError,
  TimeoutError,
  UserRejectedRequestError,
  formatUnits,
} from "viem";

type Args = readonly unknown[] | undefined;

const fmt = (v: unknown) => (typeof v === "bigint" ? formatUnits(v, 6) : String(v));
const row = (v: unknown) => (typeof v === "bigint" ? Number(v) + 1 : "?");

/** Plain-language text for every Diviso custom error. */
const CUSTOM: Record<string, (a: Args) => string> = {
  InvalidName: () => "The name must be 1 to 64 bytes long.",
  InvalidRecipientCount: (a) => `You need between 1 and 50 recipients (got ${a?.[0]}).`,
  LengthMismatch: () => "Each recipient needs exactly one share.",
  ZeroRecipient: (a) => `Recipient ${row(a?.[0])} is the zero address.`,
  ForbiddenRecipient: (a) => `Recipient ${row(a?.[0])} is the token or the Diviso contract, which can't receive.`,
  DuplicateRecipient: (a) => `Recipient ${row(a?.[0])} appears twice. Merge their shares into one row.`,
  ZeroBps: (a) => `Recipient ${row(a?.[0])} has a 0% share.`,
  InvalidBpsSum: (a) => `Shares add up to ${Number(a?.[0] ?? 0) / 100}%, not 100%.`,
  ZeroAmount: () => "The amount must be more than zero.",
  ShareRoundsToZero: (a) => `The amount is too small: recipient ${row(a?.[0])} would get 0.`,
  PermitFailedAndInsufficientAllowance: (a) =>
    `The signature didn't work (expired, already used, or for another amount) and your approval is ${fmt(a?.[0])} tUSD8, below the ${fmt(a?.[1])} needed. Sign again, or approve instead.`,
  UnknownDistribution: () => "No payout with this number exists.",
  UnknownSchedule: () => "No schedule with this number exists.",
  InvalidPaymentCount: () => "A schedule needs between 1 and 24 payments.",
  DueTimeInPast: () => "The first payment time has already passed. Pick a later time.",
  DueTimesNotIncreasing: () => "Payment times must be in increasing order.",
  ScheduleIsCancelled: () => "This schedule was cancelled.",
  ScheduleIsComplete: () => "Every payment of this schedule has already been made.",
  PaymentNotDue: () => "The next payment isn't due yet.",
  NotPayer: () => "Only the wallet that created this schedule can cancel it.",
  UnexpectedBalanceChange: () => "The token moved a different amount than expected. This token isn't supported.",
  TokenHasNoCode: () => "There is no token contract at that address on this network.",
  ReentrancyGuardReentrantCall: () => "Re-entrant call blocked.",
  SafeERC20FailedOperation: () => "The token transfer failed.",
  ERC20InsufficientBalance: () => "Not enough tUSD8 in your wallet.",
  ERC20InsufficientAllowance: () => "Your approval is lower than the amount. Approve again.",
};

/** tUSD8 (FiatToken-style) and wallet messages. */
const REASONS: [RegExp, string][] = [
  [/blacklist|blocklist/i, "One of the addresses is blocklisted by the tUSD8 token. Remove it and try again."],
  [/exceeds balance|insufficient balance/i, "Not enough tUSD8 in your wallet for this payment."],
  [/exceeds allowance|insufficient allowance/i, "Your approval is lower than the amount. Approve again."],
  [/permit is expired|expired/i, "Your signature expired. Nothing was charged. Sign again."],
  [/invalid signature/i, "The signature doesn't match. Sign again."],
  [/paused/i, "The tUSD8 token is paused right now. Try again later."],
];

export function explain(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong. Try again.";
  const all = fullMessage(error);
  const dup = /same RPC endpoint as existing network for chain \w+ \('([^']*)'\)/.exec(all);
  if (dup)
    return `Your wallet already has a network ("${dup[1]}") using the same RPC address. Edit or remove it in your wallet, then try again.`;
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError) || /user (rejected|denied)/i.test(all))
      return "You cancelled the request in your wallet. Nothing was sent.";
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name && CUSTOM[name]) return CUSTOM[name](revert.data?.args);
      const reason = revert.reason ?? "";
      for (const [re, msg] of REASONS) if (re.test(reason)) return msg;
      if (reason) return `The contract refused: ${reason}`;
    }
    if (/insufficient funds/i.test(all))
      return "Not enough tQDAY for gas. Get some from the faucet (faucet.qday.info) and try again.";
    for (const [re, msg] of REASONS) if (re.test(all)) return msg;
    if (error.walk((e) => e instanceof TimeoutError) || /timed? ?out/i.test(all))
      return "The network took too long to answer. Your transaction may still go through: check the explorer before retrying.";
    if (error.walk((e) => e instanceof HttpRequestError) || /fetch failed|failed to fetch|network/i.test(all))
      return "Couldn't reach the Aevum RPC. Check your connection and try again.";
    return error.shortMessage;
  }
  return error.message;
}

/** Wallet errors often hide the real reason in `cause` or `data.cause`. */
export function fullMessage(error: unknown, depth = 0): string {
  if (!error || typeof error !== "object" || depth > 6) return "";
  const e = error as { message?: unknown; details?: unknown; shortMessage?: unknown; cause?: unknown; data?: { cause?: unknown; message?: unknown } };
  return [e.shortMessage, e.message, e.details, e.data?.message, fullMessage(e.cause, depth + 1), fullMessage(e.data?.cause, depth + 1)]
    .filter((m) => typeof m === "string" && m)
    .join(" | ");
}
