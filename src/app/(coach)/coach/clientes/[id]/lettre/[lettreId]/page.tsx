import { redirect } from "next/navigation";
import { exigerEquipe } from "@/lib/auth";
import { adresseSerie } from "@/lib/db/coach";

// Ancienne adresse de l'écran d'écriture : les pratiques vivent sous leur séance (étape 4 de la suite).
export default async function AncienneAdresse({ params }: PageProps<"/coach/clientes/[id]/lettre/[lettreId]">) {
  await exigerEquipe();
  const { id, lettreId } = await params;
  redirect(await adresseSerie(id, lettreId));
}
