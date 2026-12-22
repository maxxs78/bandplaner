import type { Membership } from "@/generated/prisma/client";

/** Ohne Abhaengigkeit zu Session/Navigation, damit auch der Hintergrundlauf es nutzen kann. */
export function isGuestAccessExpired(membership: Pick<Membership, "role" | "guestUntil">) {
  return (
    membership.role === "GUEST" &&
    membership.guestUntil !== null &&
    membership.guestUntil < new Date()
  );
}
