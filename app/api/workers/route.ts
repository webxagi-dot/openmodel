import { getCurrentUser, hasPermission } from "@/lib/auth";
import { createPrivateJsonResponse } from "@/lib/http-responses";
import { listWorkers } from "@/lib/workers";

export async function GET(request: Request) {
  const user = await getCurrentUser();

  if (!user || !hasPermission(user, "job.read")) {
    return createPrivateJsonResponse(request, { error: "Unauthorized" }, { status: user ? 403 : 401 });
  }

  const workers = await listWorkers();
  return createPrivateJsonResponse(request, { workers });
}

export async function HEAD(request: Request) {
  return GET(request);
}
