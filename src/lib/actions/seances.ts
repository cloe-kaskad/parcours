"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerCoach, texte } from "@/lib/auth";
import { ecrireEquipe } from "@/lib/db/equipe";
import { depuisInputDateHeure } from "@/lib/dates";
import { lancerTranscription } from "@/lib/transcription";
import { analyserTranscript } from "@/lib/transcription/analyse";
import { createClient } from "@/lib/supabase/server";
import { controler, empreinte, type SectionSeance } from "@/lib/version-seance";
import { proposerVersion } from "@/lib/version-seance-ia";
import type { Resultat } from "./clientes";

function rafraichir() {
  revalidatePath("/coach", "layout");
  revalidatePath("/espace", "layout");
}
const ECHEC: Resultat = { ok: false, message: "Ça n’a pas été enregistré. Réessaie dans un instant." };

export async function creerSeance(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const parcoursId = texte(fd, "parcours_id");
  if (!parcoursId) return { ok: false, message: "Choisis une cliente." };
  const supabase = await createClient();
  const { data: parcours } = await supabase.from("parcours").select("cliente_id").eq("id", parcoursId).single();
  const { data: dernieres } = await supabase.from("seances").select("numero").eq("parcours_id", parcoursId).order("numero", { ascending: false }).limit(1);
  const { data, error } = await supabase
    .from("seances")
    .insert({ parcours_id: parcoursId, numero: ((dernieres?.[0]?.numero as number | undefined) ?? 0) + 1, date: depuisInputDateHeure(texte(fd, "date")), statut: "planifiee" })
    .select("id")
    .single();
  if (error || !parcours) return ECHEC;
  rafraichir();
  redirect(`/coach/clientes/${parcours.cliente_id}/seances/${data.id}`);
}

export async function enregistrerDate(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const date = depuisInputDateHeure(texte(fd, "date"));
  if (!date) return { ok: false, message: "Choisis une date." };
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ date }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Date enregistrée." };
}

// « modifier la date » : la date seulement. Que la séance ait eu lieu se dit ailleurs (dépôt, ou les gestes ci-dessous).
export async function modifierSeance(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const date = depuisInputDateHeure(texte(fd, "date"));
  if (!date) return { ok: false, message: "Choisis une date." };
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ date }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Date enregistrée." };
}

// Les cas rares, depuis la page séance. Aucun ne prévient personne : ni email, ni notification.
// « Elle a eu lieu, sans audio ».
export async function marquerEuLieu(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ statut: "faite" }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Notée comme ayant eu lieu." };
}

// « Elle n'a pas eu lieu » : reportée à une autre date (elle redevient à venir).
export async function reporterSeance(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const date = depuisInputDateHeure(texte(fd, "date"));
  if (!date) return { ok: false, message: "Choisis la nouvelle date." };
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ date, statut: "planifiee" }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Reportée." };
}

// « Elle n'a pas eu lieu » : annulée. La séance reste visible, marquée annulée ; on peut encore la reporter.
export async function annulerSeance(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ statut: "annulee" }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Annulée." };
}

// Déposer un audio ou un transcript dit que la séance a eu lieu : plus rien à cocher.
export async function audioDepose(seanceId: string, chemin: string, duree: number | null): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ audio_path: chemin, audio_source: "depot", audio_duree_sec: duree, statut: "faite" }).eq("id", seanceId);
  if (error) return ECHEC;
  // Un transcript existe déjà (importé du Drive, collé, ou déjà transcrit) : on ne l'écrase pas.
  const { data: s } = await supabase.from("seances").select("transcript_formate, transcript_segments").eq("id", seanceId).single();
  if (s?.transcript_formate?.trim() || s?.transcript_segments?.length) {
    rafraichir();
    return { ok: true, message: "Audio déposé. Le transcript existant est gardé, pas de nouvelle transcription." };
  }
  const t = await lancerTranscription(seanceId);
  rafraichir();
  return { ok: true, message: `Audio déposé. ${t.message}` };
}

export async function relancerTranscription(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const t = await lancerTranscription(texte(fd, "id"));
  rafraichir();
  return t.ok ? { ok: true, message: t.message } : { ok: false, message: t.message };
}

export async function pdfTranscriptDepose(seanceId: string, chemin: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ transcript_pdf_path: chemin, transcript_statut: "pret", statut: "faite" }).eq("id", seanceId);
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "PDF déposé." };
}

export async function enregistrerTranscript(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const contenu = String(fd.get("transcript") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ transcript_formate: contenu, transcript_statut: contenu.trim() ? "pret" : "aucun", ...(contenu.trim() ? { statut: "faite" as const } : {}) }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Transcript enregistré." };
}

export async function validerMots(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const mots = [texte(fd, "mot1"), texte(fd, "mot2"), texte(fd, "mot3")].filter(Boolean);
  const supabase = await createClient();
  const [{ error }, { error: erreurEquipe }] = await Promise.all([
    supabase.from("seances").update({ mots_cles: mots }).eq("id", texte(fd, "id")),
    ecrireEquipe(supabase, texte(fd, "id"), { station_validee: texte(fd, "station") || null }),
  ]);
  if (error || erreurEquipe) return ECHEC;
  rafraichir();
  return { ok: true, message: "Validé, sur le chemin." };
}

// Corrige les noms de stations du chemin, en place sur la fiche.
export async function enregistrerChemin(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const stations = [...fd.entries()].filter(([cle]) => cle.startsWith("station_"));
  const resultats = await Promise.all(stations.map(([cle, valeur]) => ecrireEquipe(supabase, cle.slice(8), { station_validee: String(valeur).trim() || null })));
  if (resultats.some((r) => r.error)) return ECHEC;
  rafraichir();
  return { ok: true, message: "Chemin enregistré." };
}

export async function noterEmilienPrevenu(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances").update({ emilien_notifie_at: new Date().toISOString() }).eq("id", texte(fd, "id"));
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Noté." };
}

// « Ma préparation » : Cloé seule, ni la cliente, ni Émilien.
export async function enregistrerPreparation(seanceId: string, contenu: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances_preparations").upsert({ seance_id: seanceId, contenu }, { onConflict: "seance_id" });
  if (error) return ECHEC;
  return { ok: true };
}

// « Proposer depuis le transcript » : relit le transcript d'une séance (collé, importé ou transcrit)
// et propose trois mots et une station, que Cloé valide ensuite. Rien n'est validé ici.
export async function proposerMots(seanceId: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { data: s } = await supabase.from("seances").select("parcours_id, transcript_formate, transcript_segments").eq("id", seanceId).single();
  if (!s) return ECHEC;
  const segments = (s.transcript_segments ?? []) as { locuteur: string; texte: string }[];
  const locuteurs = [...new Set(segments.map((t) => t.locuteur))];
  const tours = segments.length ? segments.map((t) => ({ voix: locuteurs.indexOf(t.locuteur) + 1, texte: t.texte })) : s.transcript_formate?.trim() ? [{ voix: 1, texte: s.transcript_formate }] : [];
  if (!tours.length) return { ok: false, message: "Il n’y a pas encore de transcript à relire." };
  const { data: p } = await supabase.from("parcours").select("cliente_id").eq("id", s.parcours_id).single();
  const { data: c } = p ? await supabase.from("profiles").select("prenom").eq("id", p.cliente_id).single() : { data: null };
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return { ok: false, message: "La lecture automatique n’est pas branchée : la clé Anthropic manque dans Vercel." };
  const analyse = await analyserTranscript(tours, c?.prenom ?? "la cliente");
  if (!analyse) return { ok: false, message: "La proposition n’a pas pu être faite. Réessaie dans un instant." };
  const { error } = await ecrireEquipe(supabase, seanceId, { mots_proposes: analyse.mots, station_proposee: analyse.station });
  if (error) return ECHEC;
  if (analyse.resume) await supabase.from("seances_resumes").upsert({ seance_id: seanceId, resume_propose: analyse.resume }, { onConflict: "seance_id" });
  rafraichir();
  return { ok: true, message: "Proposés : relis, corrige si besoin, puis valide." };
}

// « Dater et nommer à la suite » : enregistre la date, les trois mots et la station d'une séance,
// puis passe à la suivante. Une date laissée vide ne change pas celle qui existe.
export async function validerEtSuivante(fd: FormData) {
  await exigerCoach();
  const id = texte(fd, "id");
  const clienteId = texte(fd, "cliente_id");
  const fait = Number(texte(fd, "fait")) || 0;
  const mots = [texte(fd, "mot1"), texte(fd, "mot2"), texte(fd, "mot3")].filter(Boolean);
  const date = depuisInputDateHeure(texte(fd, "date"));
  const supabase = await createClient();
  const [{ error }, { error: erreurEquipe }] = await Promise.all([
    supabase.from("seances").update({ mots_cles: mots, ...(date ? { date } : {}) }).eq("id", id),
    ecrireEquipe(supabase, id, { station_validee: texte(fd, "station") || null }),
  ]);
  if (error || erreurEquipe) redirect(`/coach/clientes/${clienteId}/dater?s=${id}&fait=${fait}&erreur=1`);
  rafraichir();
  const suivante = texte(fd, "suivante");
  redirect(`/coach/clientes/${clienteId}/dater?fait=${fait + 1}${suivante ? `&s=${suivante}` : "&fin=1"}`);
}

// Le résumé de séance (cinq lignes), validé ou corrigé par Cloé. Jamais visible par la cliente (table seances_resumes).
export async function validerResume(_prev: Resultat | null, fd: FormData): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const resume = String(fd.get("resume") ?? "").trim();
  const { error } = await supabase.from("seances_resumes").upsert({ seance_id: texte(fd, "id"), resume: resume || null, updated_at: new Date().toISOString() }, { onConflict: "seance_id" });
  if (error) return ECHEC;
  rafraichir();
  return { ok: true, message: "Résumé validé." };
}

// « Mode en séance » : les notes prises pendant la visio, rangées avec « Ma préparation » (Cloé seule).
export async function enregistrerNotesSeance(seanceId: string, notes: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("seances_preparations").upsert({ seance_id: seanceId, notes_seance: notes }, { onConflict: "seance_id" });
  if (error) return { ok: false, message: error.message.includes("notes_seance") ? "Les notes ne s’enregistrent pas encore : la migration 0007 n’est pas appliquée." : "Pas enregistré. Réessaie dans un instant." };
  return { ok: true };
}

const SANS_0008 = "La version séance ne s’enregistre pas encore : la migration 0008 n’est pas appliquée.";

// « Proposer la version séance » : la préparation allégée, générée puis contrôlée. Ne touche jamais la préparation.
export async function proposerVersionSeance(seanceId: string): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { data: prep } = await supabase.from("seances_preparations").select("contenu").eq("seance_id", seanceId).maybeSingle<{ contenu: string }>();
  const preparation = prep?.contenu ?? "";
  if (!preparation.trim()) return { ok: false, message: "Il n’y a pas encore de préparation pour cette séance." };
  const { data: s } = await supabase.from("seances").select("parcours_id").eq("id", seanceId).single();
  const { data: p } = s ? await supabase.from("parcours").select("cliente_id").eq("id", s.parcours_id).single() : { data: null };
  const { data: c } = p ? await supabase.from("profiles").select("prenom").eq("id", p.cliente_id).single() : { data: null };
  const r = await proposerVersion(preparation, c?.prenom ?? "la cliente");
  if (!r.ok) return r;
  const { error } = await supabase
    .from("seances_preparations")
    .update({ version_seance: r.sections, version_seance_empreinte: empreinte(preparation), version_seance_at: new Date().toISOString() })
    .eq("seance_id", seanceId);
  if (error) return { ok: false, message: error.message.includes("version_seance") ? SANS_0008 : "Ça n’a pas été enregistré. Réessaie dans un instant." };
  rafraichir();
  return { ok: true, message: `Proposée. ${r.message}` };
}

// Une version séance modifiée par Cloé, section par section. Les contrôles disent ce qui ne va pas ;
// une version qui n'a plus les sections de la préparation n'est pas enregistrée.
export async function enregistrerVersionSeance(seanceId: string, sections: SectionSeance[]): Promise<Resultat> {
  await exigerCoach();
  const supabase = await createClient();
  const { data: prep } = await supabase.from("seances_preparations").select("contenu").eq("seance_id", seanceId).maybeSingle<{ contenu: string }>();
  const preparation = prep?.contenu ?? "";
  const c = controler(sections, preparation);
  if (!c.ok && c.message.startsWith("Les sections")) return { ok: false, message: `${c.message} La préparation a peut-être changé : repropose la version séance.` };
  const { error } = await supabase
    .from("seances_preparations")
    .update({ version_seance: sections, version_seance_at: new Date().toISOString() })
    .eq("seance_id", seanceId);
  if (error) return { ok: false, message: error.message.includes("version_seance") ? SANS_0008 : "Ça n’a pas été enregistré. Réessaie dans un instant." };
  rafraichir();
  return c.ok ? { ok: true, message: `Enregistré. ${c.message}` } : { ok: true, message: `Enregistré, mais attention : ${c.message}` };
}
