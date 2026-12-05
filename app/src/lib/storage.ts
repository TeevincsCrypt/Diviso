/**
 * Browser-only address book. Nothing here is secret and nothing leaves the device; export/import is plain JSON.
 */
import { getAddress, isAddress } from "viem";

export interface Contact {
  address: string;
  label: string;
}

export interface TeamMember {
  address: string;
  label?: string;
  percent: string;
}

export interface Team {
  name: string;
  members: TeamMember[];
}

export interface AddressBook {
  version: 1;
  contacts: Contact[];
  teams: Team[];
}

const KEY = "diviso:addressbook:v1";

export function emptyBook(): AddressBook {
  return { version: 1, contacts: [], teams: [] };
}

export function loadBook(): AddressBook {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? parseBook(JSON.parse(raw)) : emptyBook();
  } catch {
    return emptyBook();
  }
}

export function saveBook(b: AddressBook): void {
  localStorage.setItem(KEY, JSON.stringify(b));
}

/** Validates imported JSON; drops anything malformed instead of trusting it. */
export function parseBook(input: unknown): AddressBook {
  const o = (input ?? {}) as { contacts?: unknown; teams?: unknown };
  const contacts: Contact[] = [];
  const seen = new Set<string>();
  for (const c of Array.isArray(o.contacts) ? o.contacts : []) {
    const a = (c as Contact)?.address;
    if (typeof a !== "string" || !isAddress(a, { strict: false })) continue;
    const addr = getAddress(a);
    if (seen.has(addr)) continue;
    seen.add(addr);
    contacts.push({ address: addr, label: String((c as Contact).label ?? "").slice(0, 64) });
  }
  const teams: Team[] = [];
  for (const t of Array.isArray(o.teams) ? o.teams : []) {
    const name = String((t as Team)?.name ?? "").trim().slice(0, 64);
    const members = Array.isArray((t as Team)?.members) ? (t as Team).members : [];
    const clean = members
      .filter((m) => typeof m?.address === "string" && isAddress(m.address, { strict: false }))
      .slice(0, 50)
      .map((m) => ({ address: getAddress(m.address), label: m.label ? String(m.label).slice(0, 64) : undefined, percent: String(m.percent ?? "") }));
    if (name && clean.length) teams.push({ name, members: clean });
  }
  return { version: 1, contacts, teams };
}

export function labelFor(book: AddressBook, address: string): string | undefined {
  const a = address.toLowerCase();
  return book.contacts.find((c) => c.address.toLowerCase() === a)?.label || undefined;
}

/** Generic JSON helpers for small per-chain records (deploy results, ratings). */
export function getJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setJSON(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}
