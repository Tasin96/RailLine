import { listSeatClasses, listStations } from "@/repositories/catalogRepo";
import { jsonOk } from "@/lib/http";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q") ?? undefined;
  const includeClasses = searchParams.get("classes") === "1";
  return jsonOk({
    stations: listStations(q),
    ...(includeClasses ? { seatClasses: listSeatClasses() } : {}),
  });
}
