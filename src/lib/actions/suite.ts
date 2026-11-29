"use server";

import { revalidatePath } from "next/cache";
import { exigerCoach } from "@/lib/auth";
import { depuisInputDateHeure } from "@/lib/dates";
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

// La date de la séance suivante, hors file : la crée (numéro N+1) si elle n'existe pas encore, sinon la change.
// Ne bloque aucune étape et ne prévient personne.
export async function fixerSeanceSuivante(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const date = depuisInputDateHeure(String(fd.get("date") ?? ""));
  if (!date) return { ok: false, message: "Choisis une date et une heure." };
  const parcoursId = String(fd.get("parcours_id") ?? "");
  const numero = Number(fd.get("numero"));
  if (!parcoursId || !Number.isInteger(numero) || numero < 1) return { ok: false, message: "Ça n’a pas marché. Réessaie dans un instant." };
  const supabase = await createClient();
  const { data: existante } = await supabase.from("seances").select("id").eq("parcours_id", parcoursId).eq("numero", numero).maybeSingle<{ id: string }>();
  const { error } = existante
    ? await supabase.from("seances").update({ date }).eq("id", existante.id)
    : await supabase.from("seances").insert({ parcours_id: parcoursId, numero, date, statut: "planifiee" });
  if (error) return { ok: false, message: "Ça n’a pas marché. Réessaie dans un instant." };
  revalidatePath("/coach", "layout");
  revalidatePath("/espace", "layout");
  return { ok: true, message: "Date enregistrée." };
}
