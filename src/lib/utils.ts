import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A row id from a link. Anything else (a typo, a bot's guess) is «not found» without asking the database, which would answer 22P02 → 500. */
export function isUuid(id: string): boolean {
  return UUID_RE.test(id);
}
