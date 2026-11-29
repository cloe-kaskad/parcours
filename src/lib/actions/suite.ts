"use server";

import { revalidatePath } from "next/cache";
import { exigerCoach } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Resultat } from "./clientes";

// Étape 5 de la suite : « Copier le texte » ferme l'étape. Aucun email ne part.
// La date n'est posée qu'une fois : recopier le texte plus tard ne la change pas.
export async function noterPrevenue(serieId: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("pratiques_series").update({ prevenue_at: new Date().toISOString() }).eq("id", serieId).not("publiee_at", "is", null).is("prevenue_at", null);
  if (error) return { ok: false, message: "Ça n’a pas marché. Réessaie dans un instant." };
  revalidatePath("/coach", "layout");
  return { ok: true };
}
