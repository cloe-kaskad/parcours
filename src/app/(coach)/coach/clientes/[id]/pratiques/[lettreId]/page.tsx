import { redirect } from "next/navigation";
import { exigerEquipe } from "@/lib/auth";
import { adresseSerie } from "@/lib/db/coach";

// Ancienne adresse de l'aperçu « comme elle les voit » : il vit sous la séance qui a produit ces pratiques.
export default async function AncienneAdresse({ params }: PageProps<"/coach/clientes/[id]/pratiques/[lettreId]">) {
  await exigerEquipe();
  const { id, lettreId } = await params;
  redirect(await adresseSerie(id, lettreId, true));
}
