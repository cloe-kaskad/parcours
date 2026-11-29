"use server";

import { revalidatePath } from "next/cache";
import { exigerCoach, texte } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Resultat } from "./clientes";

function rafraichir() {
  revalidatePath("/coach", "layout");
  revalidatePath("/espace", "layout");
}
const ECHEC: Resultat = { ok: false, message: "Ça n’a pas été enregistré. Réessaie dans un instant." };

export async function creerRessource(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const titre = texte(fd, "titre");
  if (!titre) return { ok: false, message: "Le titre manque." };
  const supabase = await createClient();
  const { error } = await supabase.from("ressources").insert({
    type: texte(fd, "type") || "autre",
    titre,
    auteur: texte(fd, "auteur"),
    url: texte(fd, "url") || null,
    image_url: texte(fd, "image_url") || null,
    description: String(fd.get("description") ?? "").trim(),
  });
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Enregistrée dans la bibliothèque." };
}

export async function modifierRessource(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase
    .from("ressources")
    .update({ type: texte(fd, "type") || "autre", titre: texte(fd, "titre"), auteur: texte(fd, "auteur"), description: String(fd.get("description") ?? "").trim() })
    .eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Enregistré." };
}

export async function validerProposition(fd: FormData) {
  await exigerCoach();
  const supabase = await createClient();
  await supabase.from("ressources").update({ en_attente: false }).eq("id", texte(fd, "id"));
  rafraichir();
}

// Partage une ressource avec une cliente, avec le mot de Cloé.
export async function partagerRessource(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const parcoursId = texte(fd, "parcours_id");
  const ressourceId = texte(fd, "ressource_id");
  if (!parcoursId || !ressourceId) return { ok: false, message: "Choisis à qui et quoi partager." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("ressources_affectations")
    .upsert({ ressource_id: ressourceId, parcours_id: parcoursId, pourquoi: String(fd.get("pourquoi") ?? "").trim(), publiee_at: new Date().toISOString() }, { onConflict: "ressource_id,parcours_id" });
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Partagée." };
}

export async function retirerPartage(fd: FormData) {
  await exigerCoach();
  const supabase = await createClient();
  await supabase.from("ressources_affectations").delete().eq("id", texte(fd, "id"));
  rafraichir();
}

const CHEMIN_RESSOURCE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(mp3|m4a|wav|aac|ogg|webm|mp4|pdf)$/i;

// Un fichier déposé dans la bibliothèque (audio, vidéo, PDF) devient une ressource.
// Le type est déduit de l'extension, Cloé le corrige avec « Modifier » si besoin.
export async function ressourceDeposee(chemin: string, _duree: number | null, libelle: string, nomFichier: string): Promise<Resultat> {
  await exigerCoach();
  if (!CHEMIN_RESSOURCE.test(chemin)) return ECHEC;
  const extension = chemin.split(".").pop()!.toLowerCase();
  const titre = libelle.trim() || nomFichier.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || "Sans titre";
  const supabase = await createClient();
  const { error } = await supabase.from("ressources").insert({
    type: extension === "pdf" ? "lecture" : "podcast",
    titre,
    auteur: "",
    url: null,
    fichier_path: chemin,
    description: "",
  });
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Déposé dans la bibliothèque. Complète l’auteur et la description avec « Modifier »." };
}
