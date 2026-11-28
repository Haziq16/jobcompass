import { authorize } from "./authorization";
import { apiError } from "./http";
import { inWorkspace } from "./workspace-context";
import {
  createRequestContext,
  serverTiming,
  timed,
  withRequestContext,
} from "./request-context";
export async function accountRequest(
  req: Request,
  action: () => Promise<Response>,
) {
  const context = createRequestContext(req);
  return withRequestContext(context, async () => {
    let response: Response;
    try {
      const session = await timed("auth", () =>
        authorize(req.headers, req.method),
      );
      response = await inWorkspace(session?.user.id || "local", action);
    } catch (error) {
      response = apiError(error);
    }
    try {
      response.headers.set("x-request-id", context.requestId);
      if (context.timings.size)
        response.headers.set("Server-Timing", serverTiming(context));
    } catch {
      // Some responses (for example a proxied fetch) have immutable headers.
    }
    return response;
  });
}
