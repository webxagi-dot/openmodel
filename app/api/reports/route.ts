import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse
} from "@/lib/http-responses";
import { listPublishedReports } from "@/lib/reports";

export async function GET(request: Request) {
  const reports = await listPublishedReports();
  return createConditionalJsonResponse(
    request,
    { reports },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(request: Request) {
  return GET(request);
}
