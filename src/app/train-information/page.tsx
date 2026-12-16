import { getCurrentUser } from "@/lib/auth";
import { listTrainsSummary } from "@/repositories/catalogRepo";
import { TrainInfoClient } from "@/components/TrainInfoClient";

export const dynamic = "force-dynamic";

export default async function TrainInformationPage() {
  const user = await getCurrentUser();
  const trains = listTrainsSummary();

  return <TrainInfoClient user={user} trains={trains} />;
}
