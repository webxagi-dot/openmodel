import { redirect } from "next/navigation";

import { getDefaultRouteForUser, requireUser } from "@/lib/auth";

export default async function WorkspacesIndexPage() {
  const user = await requireUser();
  redirect(getDefaultRouteForUser(user));
}
