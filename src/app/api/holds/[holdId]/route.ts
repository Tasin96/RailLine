import { getCurrentUser } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/http";
import { DomainForbiddenError, releaseSeatHold } from "@/repositories/bookingRepo";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ holdId: string }> }
) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError(401, "UNAUTHORIZED", "Authentication required.");
    }

    const { holdId } = await context.params;
    releaseSeatHold(holdId, user.id);
    return jsonOk({ ok: true });
  } catch (err) {
    if (err instanceof DomainForbiddenError) {
      return jsonError(403, "FORBIDDEN", err.message);
    }
    console.error("DELETE /api/holds/[holdId] failed:", err);
    return jsonError(500, "INTERNAL_ERROR", "Unable to release seat hold.");
  }
}
