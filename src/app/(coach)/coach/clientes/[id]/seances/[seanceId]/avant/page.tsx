import { redirect } from "next/navigation";

// Ancienne adresse d'« Avant la séance », devenue « Préparer la séance N ».
export default async function AncienneAdresse({ params }: PageProps<"/coach/clientes/[id]/seances/[seanceId]/avant">) {
  const { id, seanceId } = await params;
  redirect(`/coach/clientes/${id}/seances/${seanceId}/preparer`);
}
