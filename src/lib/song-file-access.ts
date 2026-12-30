import { canManageBand } from "@/lib/access";
import type { Membership, SongFile } from "@/generated/prisma/client";

/** Private Songdateien sehen nur die hochladende Person und Admins. */
export function canSeeSongFile(
  membership: Pick<Membership, "role" | "userId">,
  file: Pick<SongFile, "visibility" | "uploadedById">
) {
  return file.visibility !== "PRIVATE" || canManageBand(membership.role) || file.uploadedById === membership.userId;
}
