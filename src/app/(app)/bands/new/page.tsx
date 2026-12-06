import { redirect } from "next/navigation";
import { requireActiveUser } from "@/lib/access";
import { canCreateBand } from "@/lib/server-settings";
import { NewBandForm } from "./new-band-form";

export default async function NewBandPage() {
  const user = await requireActiveUser();
  if (!(await canCreateBand(user.id))) {
    redirect("/dashboard?bandCreationRestricted=1");
  }
  return <NewBandForm />;
}
