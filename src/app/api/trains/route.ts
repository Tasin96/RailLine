import { getTrainDetail, listTrainsSummary } from "@/repositories/catalogRepo";
import { jsonError, jsonOk } from "@/lib/http";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const trainQuery = searchParams.get("train");
  const q = searchParams.get("q") ?? undefined;

  if (trainQuery) {
    const detail = getTrainDetail(trainQuery);
    if (!detail) {
      return jsonError(404, "TRAIN_NOT_FOUND", "No matching train schedule was found.");
    }
    return jsonOk({ train: detail });
  }

  return jsonOk({ trains: listTrainsSummary(q) });
}
