import {
  PUBLIC_JSON_CACHE_CONTROL,
  createConditionalJsonResponse,
  createMethodAwareJsonResponse
} from "@/lib/http-responses";
import { getPublishedReportById } from "@/lib/reports";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const report = await getPublishedReportById(params.id);

  if (!report) {
    return createMethodAwareJsonResponse(
      request,
      { error: "Report not found" },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );
  }

  return createConditionalJsonResponse(
    request,
    { report },
    {
      cacheControl: PUBLIC_JSON_CACHE_CONTROL
    }
  );
}

export async function HEAD(
  request: Request,
  context: { params: { id: string } }
) {
  return GET(request, context);
}
