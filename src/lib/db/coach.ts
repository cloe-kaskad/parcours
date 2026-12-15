import "server-only";
import { cache } from "react";
import { transcriptPret } from "@/lib/agenda";
import { avantOuverture } from "@/lib/dates";
import { entreeSuite, suiteDeSeance } from "@/lib/suite";
// Le lien d'un fichier privé, signé seulement à l'ouverture (/api/fichier) : aucun appel réseau ici.
const lien = (espace: string, chemin: string) => `/api/fichier?b=${espace}&p=${encodeURIComponent(chemin)}`;
import { createClient } from "@/lib/supabase/server";
import { avecEquipe, avecEquipeUne } from "@/lib/db/equipe";
import type { Echange, Epingle, SeanceResume, JournalEntree, Meteo, NoteEquipe, Parcours, Pratique, PratiquesSerie, Profile, Ressource, RessourceAffectation, RessourceSuivi, Retour, Seance, SeancePreparation } from "@/lib/supabase/types";

type SerieSuite = { id: string; seance_id: string | null; publiee_at: string | null; prevenue_at: string | null; updated_at: string };

export type NoteEmilien = { id: string; cliente_id: string; seance_id?: string | null; titre: string; fichier_path: string; deposee_at: string };

// L'agenda : toutes les séances des clientes actives, avec leurs trois points.
// Une seule fois par page (l'agenda et le sélecteur de l'en-tête s'en servent tous deux).
// Seulement les colonnes utiles : sans les transcripts, la lecture passe de 1,3 Mo à 8 Ko.
const COLONNES_AGENDA = "id, parcours_id, numero, date, statut, audio_path, transcript_statut, transcript_pdf_path, emilien_notifie_at, envoye_emilien_at, mots_cles";
export const chargerAgenda = cache(async () => {
  const supabase = await createClient();
  const [{ data: clientes }, { data: parcours }, { data: seances }, { data: lettres }, { data: nonVus }, { data: retours }] = await Promise.all([
    supabase.from("profiles").select("*").eq("role", "cliente").eq("actif", true).order("prenom").returns<Profile[]>(),
    supabase.from("parcours").select("*").returns<Parcours[]>(),
    supabase.from("seances").select(COLONNES_AGENDA).order("date", { ascending: true }).returns<Seance[]>(),
    supabase.from("pratiques_series").select("id, seance_id, publiee_at, prevenue_at, updated_at").returns<SerieSuite[]>(),
    supabase.from("journal").select("cliente_id, date").is("vu_par_coach_at", null).returns<{ cliente_id: string; date: string }[]>(),
    supabase.from("retours").select("seance_id, envoye_at").not("envoye_at", "is", null).returns<{ seance_id: string; envoye_at: string }[]>(),
  ]);
  const maintenant = new Date();
  // La suite de chaque séance vécue (docs/REFONTE-PAR-SEANCE.md, section 4) : la même fonction que partout.
  const serieDe = (seanceId: string) => {
    const siennes = (lettres ?? []).filter((l) => l.seance_id === seanceId);
    return siennes.find((l) => l.publiee_at) ?? siennes.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null;
  };
  const lignes = (seances ?? []).flatMap((seance) => {
    const p = parcours?.find((x) => x.id === seance.parcours_id);
    const cliente = p && clientes?.find((c) => c.id === p.cliente_id);
    if (!p || !cliente) return [];
    const siennes = (seances ?? []).filter((x) => x.parcours_id === seance.parcours_id);
    const serie = seance.statut === "faite" ? serieDe(seance.id) : null;
    const retour = (retours ?? []).find((r) => r.seance_id === seance.id)?.envoye_at ?? null;
    const suite = seance.statut === "faite" ? suiteDeSeance(entreeSuite({ ...seance, transcript_formate: null, transcript_segments: null }, siennes, retour, serie), maintenant) : null;
    return [{ seance, cliente, pause: p.statut !== "actif", suite, serie }];
  });
  const choix = (clientes ?? []).flatMap((c) => {
    const p = parcours?.find((x) => x.cliente_id === c.id);
    return p ? [{ parcoursId: p.id, prenom: c.prenom }] : [];
  });
  return { lignes, choix, aEcrit: derniereEcriture(nonVus ?? []) };
});

// Le sélecteur de cliente de l'en-tête : une ligne par cliente, avec son étape en cours
// (la suite de sa dernière séance), sa prochaine séance, la pause et la marque « a écrit » pour Cloé.
export type EtapeCliente = { libelle: string; phrase: string; href: string; retard: boolean };
export type ChoixCliente = { id: string; prenom: string; retards: number; prochaine: { id: string; numero: number; date: string } | null; pause: boolean; aEcrit: string | null; etape: EtapeCliente | null };

export const chargerSelecteur = cache(async (estCoach: boolean): Promise<ChoixCliente[]> => {
  const supabase = await createClient();
  const { lignes, aEcrit } = await chargerAgenda();
  const { data: clientes } = await supabase.from("profiles").select("id, prenom").eq("role", "cliente").eq("actif", true).order("prenom").returns<Pick<Profile, "id" | "prenom">[]>();
  const maintenant = new Date().toISOString();
  return (clientes ?? []).map((c) => {
    const siennes = lignes.filter((l) => l.cliente.id === c.id);
    const prochaine = siennes.find((l) => l.seance.statut === "planifiee" && l.seance.date && l.seance.date >= maintenant)?.seance ?? null;
    const courante = siennes.filter((l) => l.seance.statut === "faite").sort((a, b) => b.seance.numero - a.seance.numero)[0] ?? null;
    return {
      id: c.id,
      prenom: c.prenom,
      retards: courante?.suite?.retard && !courante.pause ? 1 : 0,
      prochaine: prochaine?.date ? { id: prochaine.id, numero: prochaine.numero, date: prochaine.date } : null,
      pause: siennes.length > 0 && siennes.every((l) => l.pause),
      aEcrit: estCoach ? (aEcrit.get(c.id) ?? null) : null,
      etape: etapeEnCours(c, courante, prochaine, estCoach),
    };
  });
});

// L'étape en cours d'une cliente, pour le sélecteur et ⌘K : la même suite que l'agenda.
function etapeEnCours(
  c: { id: string; prenom: string },
  courante: Awaited<ReturnType<typeof chargerAgenda>>["lignes"][number] | null,
  prochaine: { id: string; numero: number } | null,
  estCoach: boolean,
): EtapeCliente | null {
  const p = c.prenom;
  const ouverte = courante?.suite && !courante.suite.toutFait ? courante.suite.ouverte : null;
  if (!courante || !ouverte) {
    return estCoach && prochaine ? { libelle: `Préparer la séance ${prochaine.numero}`, phrase: `Préparer la séance ${prochaine.numero} de ${p}`, href: `/coach/clientes/${c.id}/seances/${prochaine.id}/preparer`, retard: false } : null;
  }
  const n = courante.seance.numero;
  const seance = estCoach ? `/coach/clientes/${c.id}/seances/${courante.seance.id}` : `/emilien/seances/${courante.seance.id}`;
  const retard = ouverte.etat === "en_retard";
  if (!estCoach) return ouverte.cle === "retour" ? { libelle: "Écrire mon retour", phrase: `Écrire mon retour sur la séance ${n} de ${p}`, href: seance, retard } : null;
  const brouillon = courante.serie && !courante.serie.publiee_at ? courante.serie : null;
  switch (ouverte.cle) {
    case "audio":
      return { libelle: "Déposer l’audio", phrase: `Déposer l’audio de la séance ${n} de ${p}`, href: `${seance}#audio`, retard };
    case "mots":
      return { libelle: "Valider les trois mots", phrase: `Valider les trois mots de la séance ${n} de ${p}`, href: seance, retard };
    case "retour":
      return { libelle: "on attend Émilien", phrase: `Séance ${n} de ${p} : on attend Émilien`, href: seance, retard };
    case "pratiques":
      return brouillon
        ? { libelle: "Reprendre le brouillon", phrase: `Reprendre le brouillon de ${p} pour la séance ${n + 1}`, href: `${seance}/pratiques`, retard }
        : { libelle: "Écrire les pratiques", phrase: `Écrire les pratiques de ${p} pour la séance ${n + 1}`, href: `${seance}/pratiques`, retard };
    case "prevenir":
      return { libelle: `Prévenir ${p}`, phrase: `Prévenir ${p} : ses pratiques pour la séance ${n + 1}`, href: seance, retard };
  }
}

// Pour chaque cliente, la date de son dernier texte que Cloé n'a pas encore vu.
function derniereEcriture(nonVus: { cliente_id: string; date: string }[]) {
  const m = new Map<string, string>();
  for (const e of nonVus) if (!m.has(e.cliente_id) || e.date > m.get(e.cliente_id)!) m.set(e.cliente_id, e.date);
  return m;
}

// Cloé a ouvert la fiche ou « Avant la séance » : ce que la cliente a écrit compte comme vu.
async function marquerVu(clienteId: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("marquer_carnet_vu", { p_cliente: clienteId });
  if (error) console.error("marquer_carnet_vu", error.message);
}

export async function listeClientes() {
  const supabase = await createClient();
  const [{ data: clientes }, { data: parcours }, { data: seances }] = await Promise.all([
    supabase.from("profiles").select("*").eq("role", "cliente").order("prenom").returns<Profile[]>(),
    supabase.from("parcours").select("id, cliente_id").returns<Pick<Parcours, "id" | "cliente_id">[]>(),
    supabase.from("seances").select("parcours_id, statut").returns<Pick<Seance, "parcours_id" | "statut">[]>(),
  ]);
  return (clientes ?? []).map((c) => {
    const p = parcours?.find((x) => x.cliente_id === c.id);
    return { ...c, vecues: (seances ?? []).filter((s) => s.parcours_id === p?.id && s.statut === "faite").length };
  });
}

// Ce que la fiche ajoute à ce que voit la cliente.
export async function complementFiche(clienteId: string, parcoursId: string | null) {
  const supabase = await createClient();
  const [{ data: profil }, { data: notes }, { data: bibliotheque }, { data: brouillons }, { data: toutes }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", clienteId).maybeSingle<Profile>(),
    supabase.from("notes_emilien").select("*").eq("cliente_id", clienteId).order("deposee_at", { ascending: false }).returns<NoteEmilien[]>(),
    supabase.from("ressources").select("*").eq("en_attente", false).order("titre").returns<Ressource[]>(),
    parcoursId ? supabase.from("pratiques_series").select("id, titre").eq("parcours_id", parcoursId).is("publiee_at", null).returns<{ id: string; titre: string }[]>() : Promise.resolve({ data: [] as { id: string; titre: string }[] }),
    parcoursId ? supabase.from("seances").select("*").eq("parcours_id", parcoursId).order("numero", { ascending: false }).returns<Seance[]>() : Promise.resolve({ data: [] as Seance[] }),
  ]);
  return { profil, notes: notes ?? [], bibliotheque: bibliotheque ?? [], brouillons: brouillons ?? [], seances: await avecEquipe(supabase, toutes ?? []) };
}

// Le parcours et sa cliente, en une seule requête.
export async function clienteDuParcours(parcoursId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("parcours").select("*, profiles(*)").eq("id", parcoursId).maybeSingle<Parcours & { profiles: Profile | null }>();
  if (!data?.profiles) return null;
  const { profiles: cliente, ...parcours } = data;
  return { parcours: parcours as Parcours, cliente };
}

// Le parcours le plus récent d'une cliente : une fois par page.
export const parcoursCliente = cache(async (clienteId: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("parcours").select("*").eq("cliente_id", clienteId).order("created_at", { ascending: false }).limit(1).returns<Parcours[]>();
  return data?.[0] ?? null;
});

export async function chargerSeanceCoach(seanceId: string) {
  const supabase = await createClient();
  const seance = await avecEquipeUne(supabase, (await supabase.from("seances").select("*").eq("id", seanceId).maybeSingle<Seance>()).data);
  if (!seance) return null;
  const qui = await clienteDuParcours(seance.parcours_id);
  if (!qui) return null;
  const [{ data: transcription }, { data: retours }, { data: lettres }, audio, pdf] = await Promise.all([
    supabase.from("transcriptions").select("statut, erreur").eq("seance_id", seanceId).order("created_at", { ascending: false }).limit(1).maybeSingle<{ statut: string; erreur: string | null }>(),
    supabase.from("retours").select("*").eq("seance_id", seanceId).not("envoye_at", "is", null).order("created_at").returns<Retour[]>(),
    supabase.from("pratiques_series").select("*").eq("seance_id", seanceId).order("created_at", { ascending: false }).returns<PratiquesSerie[]>(),
    seance.audio_path ? lien("audio", seance.audio_path) : Promise.resolve(null),
    seance.transcript_pdf_path ? lien("transcripts", seance.transcript_pdf_path) : Promise.resolve(null),
  ]);
  return { seance, ...qui, transcription, retours: retours ?? [], lettres: lettres ?? [], audio, pdf };
}

// Le texte d'une séance en une seule chaîne, pour les volets de lecture.
export function texteSeance(s: Seance) {
  if (s.transcript_segments?.length) return s.transcript_segments.map((t) => `${t.locuteur} : ${t.texte}`).join("\n\n");
  return s.transcript_formate ?? "";
}

export async function chargerLettreCoach(lettreId: string) {
  const supabase = await createClient();
  const { data: lettre } = await supabase.from("pratiques_series").select("*").eq("id", lettreId).maybeSingle<PratiquesSerie>();
  if (!lettre) return null;
  const qui = await clienteDuParcours(lettre.parcours_id);
  if (!qui) return null;
  const [{ data: seancesBrutes }, { data: carnet }] = await Promise.all([
    supabase.from("seances").select("*").eq("parcours_id", lettre.parcours_id).eq("statut", "faite").order("numero", { ascending: false }).returns<Seance[]>(),
    supabase.from("journal").select("*").eq("cliente_id", qui.cliente.id).order("date", { ascending: false }).limit(10).returns<JournalEntree[]>(),
  ]);
  const seances = await avecEquipe(supabase, seancesBrutes ?? []);
  const seance = seances.find((s) => s.id === lettre.seance_id) ?? seances[0] ?? null;
  const { data: retours } = seance ? await supabase.from("retours").select("*").eq("seance_id", seance.id).not("envoye_at", "is", null).order("created_at", { ascending: false }).returns<Retour[]>() : { data: [] as Retour[] };
  return { lettre, ...qui, seance, retours: retours ?? [], carnet: carnet ?? [] };
}

export async function chargerAvant(seanceId: string, peutVoirPreparation: boolean) {
  const supabase = await createClient();
  const seance = await avecEquipeUne(supabase, (await supabase.from("seances").select("*").eq("id", seanceId).maybeSingle<Seance>()).data);
  if (!seance) return null;
  const [qui, { data: precedentes }] = await Promise.all([
    clienteDuParcours(seance.parcours_id),
    supabase.from("seances").select("*").eq("parcours_id", seance.parcours_id).eq("statut", "faite").lt("numero", seance.numero).order("numero", { ascending: false }).limit(1).returns<Seance[]>(),
  ]);
  if (!qui) return null;
  const clienteId = qui.cliente.id;
  const precedente = await avecEquipeUne(supabase, precedentes?.[0] ?? null);
  // Une seule vague : la lettre avec ses exercices et les ressources avec leur fiche viennent par jointure.
  const [{ data: carnet }, { data: meteos }, { data: etats }, { data: lettres }, { data: retours }, { data: affectations }, { data: suivis }, preparation, { data: note }, { data: faites }, preparationPrecedente] = await Promise.all([
    supabase.from("journal").select("*").eq("cliente_id", clienteId).order("date", { ascending: false }).order("created_at", { ascending: false }).returns<JournalEntree[]>(),
    supabase.from("meteo").select("*").eq("cliente_id", clienteId).order("date", { ascending: false }).limit(6).returns<Meteo[]>(),
    supabase.from("meteo_etats").select("code, libelle").returns<{ code: string; libelle: string }[]>(),
    // Les pratiques envoyées après la séance précédente (celles qui préparaient cette séance), jamais d'autres.
    supabase.from("pratiques_series").select("*, pratiques(*)").eq("parcours_id", seance.parcours_id).eq("seance_id", precedente?.id ?? "00000000-0000-0000-0000-000000000000").not("publiee_at", "is", null).order("publiee_at", { ascending: false }).limit(1).returns<(PratiquesSerie & { pratiques: Pratique[] })[]>(),
    precedente ? supabase.from("retours").select("*").eq("seance_id", precedente.id).not("envoye_at", "is", null).order("created_at", { ascending: false }).returns<Retour[]>() : Promise.resolve({ data: [] as Retour[] }),
    supabase.from("ressources_affectations").select("*, ressources(*)").eq("parcours_id", seance.parcours_id).returns<(RessourceAffectation & { ressources: Ressource | null })[]>(),
    supabase.from("ressources_suivi").select("*").eq("cliente_id", clienteId).returns<RessourceSuivi[]>(),
    peutVoirPreparation ? supabase.from("seances_preparations").select("contenu, updated_at").eq("seance_id", seanceId).maybeSingle<{ contenu: string; updated_at: string }>() : Promise.resolve({ data: null }),
    supabase.from("parcours_notes_equipe").select("*").eq("parcours_id", seance.parcours_id).maybeSingle<NoteEquipe>(),
    // Sans les transcripts : seuls les numéros, dates, mots et stations servent ici.
    supabase.from("seances").select("id, parcours_id, numero, date, statut, mots_cles, mots_proposes, station_validee, station_proposee").eq("parcours_id", seance.parcours_id).eq("statut", "faite").order("numero").returns<Seance[]>(),
    peutVoirPreparation && precedente ? supabase.from("seances_preparations").select("contenu").eq("seance_id", precedente.id).maybeSingle<{ contenu: string }>() : Promise.resolve({ data: null }),
  ]);
  const lettreAvec = lettres?.[0] ?? null;
  const lettre: PratiquesSerie | null = lettreAvec;
  const exercices = [...(lettreAvec?.pratiques ?? [])].sort((a, b) => a.ordre - b.ordre);
  const ressources = (affectations ?? []).flatMap((a) => (a.ressources ? [a.ressources] : []));
  const audioPrecedente = precedente?.audio_path ? lien("audio", precedente.audio_path) : null;
  const resultat = {
    seance,
    ...qui,
    precedente,
    carnet: carnet ?? [],
    meteos: meteos ?? [],
    etats: etats ?? [],
    lettre,
    exercices: exercices ?? [],
    retours: retours ?? [],
    affectations: affectations ?? [],
    suivis: suivis ?? [],
    ressources: ressources ?? [],
    preparation: preparation.data?.contenu ?? "",
    preparationModifiee: preparation.data?.updated_at ?? null,
    audioPrecedente,
    preparationPrecedente: preparationPrecedente.data?.contenu ?? "",
    noteEquipe: note?.note_equipe ?? "",
    seancesFaites: await avecEquipe(supabase, faites ?? []),
  };
  if (peutVoirPreparation && resultat.carnet.some((e) => !e.vu_par_coach_at)) await marquerVu(clienteId);
  return resultat;
}

export async function chargerBibliotheque() {
  const supabase = await createClient();
  const [{ data: ressources }, { data: affectations }, { data: parcours }, { data: clientes }] = await Promise.all([
    supabase.from("ressources").select("*").order("created_at", { ascending: false }).returns<Ressource[]>(),
    supabase.from("ressources_affectations").select("id, ressource_id, parcours_id").returns<Pick<RessourceAffectation, "id" | "ressource_id" | "parcours_id">[]>(),
    supabase.from("parcours").select("id, cliente_id").returns<Pick<Parcours, "id" | "cliente_id">[]>(),
    supabase.from("profiles").select("id, prenom").eq("role", "cliente").eq("actif", true).order("prenom").returns<Pick<Profile, "id" | "prenom">[]>(),
  ]);
  const prenomDe = (parcoursId: string) => clientes?.find((c) => c.id === parcours?.find((p) => p.id === parcoursId)?.cliente_id)?.prenom;
  return {
    ressources: (ressources ?? []).map((r) => ({
      ...r,
      partages: (affectations ?? []).filter((a) => a.ressource_id === r.id).flatMap((a) => (prenomDe(a.parcours_id) ? [prenomDe(a.parcours_id)!] : [])),
    })),
    choix: (clientes ?? []).flatMap((c) => {
      const p = parcours?.find((x) => x.cliente_id === c.id);
      return p ? [{ parcoursId: p.id, prenom: c.prenom }] : [];
    }),
  };
}

// « À lire » : les séances au transcript prêt, sans retour envoyé, la plus ancienne d'abord.
// Les séances reprises de Notion ne sont pas dans la pile : elles sont rangées dans « Déjà traitées ».
export async function chargerALire(auteurId: string) {
  const supabase = await createClient();
  const [{ data: seances }, { data: retours }, { data: parcours }, { data: clientes }] = await Promise.all([
    supabase.from("seances").select("*").order("date", { ascending: true }).returns<Seance[]>(),
    supabase.from("retours").select("seance_id").eq("auteur_id", auteurId).not("envoye_at", "is", null).returns<{ seance_id: string }[]>(),
    supabase.from("parcours").select("id, cliente_id").returns<Pick<Parcours, "id" | "cliente_id">[]>(),
    supabase.from("profiles").select("id, prenom").eq("role", "cliente").eq("actif", true).returns<Pick<Profile, "id" | "prenom">[]>(),
  ]);
  const envoyes = new Set((retours ?? []).map((r) => r.seance_id));
  const maintenant = new Date();
  const lignes = (seances ?? []).filter((s) => s.statut === "faite" && transcriptPret(s)).flatMap((seance) => {
    const clienteId = parcours?.find((p) => p.id === seance.parcours_id)?.cliente_id;
    const prenom = clientes?.find((c) => c.id === clienteId)?.prenom;
    // L'échéance de son retour vient de la suite (13 jours avant la séance suivante, ou 12 jours après sans date).
    const siennes = (seances ?? []).filter((x) => x.parcours_id === seance.parcours_id);
    const etape = suiteDeSeance(entreeSuite(seance, siennes, envoyes.has(seance.id) ? seance.date : null, null), maintenant).etapes.find((e) => e.cle === "retour")!;
    return prenom ? [{ seance, prenom, envoye: envoyes.has(seance.id), echeance: etape.echeance, retard: etape.etat === "en_retard" }] : [];
  });
  const recente = (s: Seance) => Boolean(s.date) && !avantOuverture(s.date);
  return { aLire: lignes.filter((l) => !l.envoye && recente(l.seance)), traitees: lignes.filter((l) => l.envoye || !recente(l.seance)).reverse() };
}

export async function chargerLecture(seanceId: string, auteurId: string) {
  const supabase = await createClient();
  const { data: seance } = await supabase.from("seances").select("*").eq("id", seanceId).maybeSingle<Seance>();
  if (!seance) return null;
  const qui = await clienteDuParcours(seance.parcours_id);
  if (!qui) return null;
  const [{ data: retour }, audio, pdf] = await Promise.all([
    supabase.from("retours").select("*").eq("seance_id", seanceId).eq("auteur_id", auteurId).maybeSingle<Retour>(),
    seance.audio_path ? lien("audio", seance.audio_path) : Promise.resolve(null),
    seance.transcript_pdf_path ? lien("transcripts", seance.transcript_pdf_path) : Promise.resolve(null),
  ]);
  return { seance, cliente: qui.cliente, retour, audio, pdf };
}

// ---------------------------------------------------------------------------
// La vue équipe d'une cliente (docs/04, section 3)
// ---------------------------------------------------------------------------
export type ObjetsSeance = {
  audio: string | null;
  pdf: string | null;
  enCours: boolean;
  transcriptionEnErreur: boolean;
  retours: (Retour & { pdf: string | null })[];
  monRetour: Retour | null;
  preparation: { contenu: string; pdf: string | null } | null;
  notesSeance: string;
  lettre: PratiquesSerie | null;
  brouillon: PratiquesSerie | null;
};

// `marquer` : ouvrir la fiche compte comme une visite (la marque « a écrit » tombe) ; pas l'écran « dater et nommer ».
export async function chargerVueEquipe(clienteId: string, moi: Profile, marquer = true) {
  const supabase = await createClient();
  const estCoach = moi.role === "coach";
  const [{ data: profil }, parcours] = await Promise.all([supabase.from("profiles").select("*").eq("id", clienteId).maybeSingle<Profile>(), parcoursCliente(clienteId)]);
  if (!profil || profil.role !== "cliente") return null;
  const pid = parcours?.id ?? "00000000-0000-0000-0000-000000000000";

  // Une seule vague : les retours, préparations et transcriptions se lisent par le parcours (jointure sur seances).
  const [{ data: seances }, { data: lettres }, { data: note }, { data: notes }, { data: aborder }, { data: recents }, { data: bibliotheque }, { data: equipe }, { count: totalCarnet }, { data: nonVus }, { data: retours }, { data: preparations }, { data: transcriptions }] = await Promise.all([
    supabase.from("seances").select("*").eq("parcours_id", pid).order("numero", { ascending: false }).returns<Seance[]>(),
    supabase.from("pratiques_series").select("*").eq("parcours_id", pid).order("created_at", { ascending: false }).returns<PratiquesSerie[]>(),
    supabase.from("parcours_notes_equipe").select("*").eq("parcours_id", pid).maybeSingle<NoteEquipe>(),
    supabase.from("notes_emilien").select("*").eq("cliente_id", clienteId).order("deposee_at", { ascending: false }).returns<NoteEmilien[]>(),
    supabase.from("journal").select("*").eq("cliente_id", clienteId).eq("pour_prochaine_seance", true).order("date", { ascending: false }).returns<JournalEntree[]>(),
    supabase.from("journal").select("*").eq("cliente_id", clienteId).eq("pour_prochaine_seance", false).order("date", { ascending: false }).order("created_at", { ascending: false }).limit(3).returns<JournalEntree[]>(),
    estCoach ? supabase.from("ressources").select("*").eq("en_attente", false).order("titre").returns<Ressource[]>() : Promise.resolve({ data: [] as Ressource[] }),
    supabase.from("profiles").select("id, prenom").in("role", ["coach", "relecteur"]).returns<Pick<Profile, "id" | "prenom">[]>(),
    supabase.from("journal").select("id", { count: "exact", head: true }).eq("cliente_id", clienteId),
    // La marque « a écrit » ne vaut que pour Cloé, et tombe dès qu'elle a ouvert la fiche.
    estCoach ? supabase.from("journal").select("cliente_id, date").eq("cliente_id", clienteId).is("vu_par_coach_at", null).returns<{ cliente_id: string; date: string }[]>() : Promise.resolve({ data: [] as { cliente_id: string; date: string }[] }),
    supabase.from("retours").select("*, seances!inner(parcours_id)").eq("seances.parcours_id", pid).order("created_at").returns<Retour[]>(),
    estCoach ? supabase.from("seances_preparations").select("*, seances!inner(parcours_id)").eq("seances.parcours_id", pid).returns<SeancePreparation[]>() : Promise.resolve({ data: [] as SeancePreparation[] }),
    supabase.from("transcriptions").select("seance_id, statut, created_at, seances!inner(parcours_id)").eq("seances.parcours_id", pid).order("created_at", { ascending: false }).returns<{ seance_id: string; statut: string }[]>(),
  ]);
  const aEcrit = derniereEcriture(nonVus ?? []).get(clienteId) ?? null;
  // Seulement quand elle a écrit depuis la dernière visite : un appel de plus, rarement.
  if (aEcrit && marquer) await marquerVu(clienteId);
  const liste = await avecEquipe(supabase, seances ?? []);

  const objets = new Map<string, ObjetsSeance>();
  await Promise.all(
    liste.map(async (s) => {
      const lesRetours = (retours ?? []).filter((r) => r.seance_id === s.id);
      const envoyes = lesRetours.filter((r) => r.envoye_at);
      const prep = (preparations ?? []).find((p) => p.seance_id === s.id);
      const statut = (transcriptions ?? []).find((t) => t.seance_id === s.id)?.statut;
      const [audio, pdf, retoursPdf, prepPdf] = await Promise.all([
        s.audio_path ? lien("audio", s.audio_path) : null,
        s.transcript_pdf_path ? lien("transcripts", s.transcript_pdf_path) : null,
        Promise.all(envoyes.map(async (r) => ({ ...r, pdf: r.fichier_path ? lien("retours", r.fichier_path) : null }))),
        prep?.fichier_path ? lien("preparations", prep.fichier_path) : null,
      ]);
      const deLaSeance = (lettres ?? []).filter((l) => l.seance_id === s.id);
      objets.set(s.id, {
        audio,
        pdf,
        enCours: statut === "en_cours" || statut === "en_attente",
        transcriptionEnErreur: statut === "erreur",
        retours: retoursPdf,
        monRetour: lesRetours.find((r) => r.auteur_id === moi.id) ?? null,
        preparation: prep && (prep.contenu.trim() || prepPdf) ? { contenu: prep.contenu, pdf: prepPdf } : null,
        notesSeance: prep?.notes_seance ?? "",
        lettre: deLaSeance.find((l) => l.publiee_at) ?? null,
        brouillon: deLaSeance.find((l) => !l.publiee_at) ?? null,
      });
    }),
  );

  const notesAvecLien = await Promise.all((notes ?? []).map(async (n) => ({ ...n, lien: lien("notes", n.fichier_path) })));
  const auteurNote = note?.note_equipe_modifiee_par ? (equipe ?? []).find((p) => p.id === note.note_equipe_modifiee_par)?.prenom ?? null : null;
  const envoyees = new Set((lettres ?? []).filter((l) => l.publiee_at).map((l) => l.seance_id));

  return {
    profil,
    parcours,
    seances: liste,
    objets,
    envoyees,
    note: note ? { ...note, auteur: auteurNote } : null,
    notes: notesAvecLien,
    carnet: { aborder: aborder ?? [], recents: recents ?? [], total: totalCarnet ?? 0 },
    bibliotheque: bibliotheque ?? [],
    aEcrit,
  };
}

// ---------------------------------------------------------------------------
// Temps 2 : résumés, épingles, échanges. Tant que la migration 0007 n'est pas
// appliquée, les tables manquent : on rend des listes vides, rien ne casse.
// ---------------------------------------------------------------------------
export async function resumesDe(seanceIds: string[]) {
  const m = new Map<string, SeanceResume>();
  if (!seanceIds.length) return m;
  const supabase = await createClient();
  const { data, error } = await supabase.from("seances_resumes").select("*").in("seance_id", seanceIds).returns<SeanceResume[]>();
  if (!error) for (const r of data ?? []) m.set(r.seance_id, r);
  return m;
}

export async function epinglesDe(parcoursId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("epingles").select("*").eq("parcours_id", parcoursId).order("created_at", { ascending: false }).returns<Epingle[]>();
  return error ? [] : (data ?? []);
}

export async function echangesDe(seanceIds: string[]) {
  if (!seanceIds.length) return [] as (Echange & { prenom: string })[];
  const supabase = await createClient();
  const [{ data, error }, { data: equipe }] = await Promise.all([
    supabase.from("echanges").select("*").in("seance_id", seanceIds).order("created_at").returns<Echange[]>(),
    supabase.from("profiles").select("id, prenom").in("role", ["coach", "relecteur"]).returns<Pick<Profile, "id" | "prenom">[]>(),
  ]);
  if (error) return [];
  return (data ?? []).map((e) => ({ ...e, prenom: equipe?.find((p) => p.id === e.auteur_id)?.prenom ?? "" }));
}

// Tout ce qu'on peut chercher, pour une cliente ou pour toutes : transcripts, carnet, retours, lettres.
export async function corpusRecherche(estCoach: boolean, clienteId?: string) {
  const supabase = await createClient();
  let clientesQ = supabase.from("profiles").select("id, prenom").eq("role", "cliente").eq("actif", true);
  if (clienteId) clientesQ = clientesQ.eq("id", clienteId);
  const { data: clientes } = await clientesQ.returns<Pick<Profile, "id" | "prenom">[]>();
  const ids = (clientes ?? []).map((c) => c.id);
  if (!ids.length) return [];
  const { data: parcours } = await supabase.from("parcours").select("id, cliente_id").in("cliente_id", ids).returns<Pick<Parcours, "id" | "cliente_id">[]>();
  const pids = (parcours ?? []).map((p) => p.id);
  const [{ data: seances }, { data: carnet }, { data: lettres }] = await Promise.all([
    supabase.from("seances").select("*").in("parcours_id", pids).returns<Seance[]>(),
    supabase.from("journal").select("id, cliente_id, date, contenu").in("cliente_id", ids).returns<Pick<JournalEntree, "id" | "cliente_id" | "date" | "contenu">[]>(),
    supabase.from("pratiques_series").select("id, parcours_id, seance_id, titre, contenu, intro, publiee_at").in("parcours_id", pids).not("publiee_at", "is", null).returns<Pick<PratiquesSerie, "id" | "parcours_id" | "seance_id" | "titre" | "contenu" | "intro" | "publiee_at">[]>(),
  ]);
  const sids = (seances ?? []).map((s) => s.id);
  const { data: retours } = sids.length ? await supabase.from("retours").select("seance_id, contenu, contenu_lisible, envoye_at").in("seance_id", sids).not("envoye_at", "is", null).returns<Pick<Retour, "seance_id" | "contenu" | "contenu_lisible" | "envoye_at">[]>() : { data: [] };
  const qui = (parcoursId: string) => {
    const cid = parcours?.find((p) => p.id === parcoursId)?.cliente_id ?? "";
    return { clienteId: cid, cliente: clientes?.find((c) => c.id === cid)?.prenom ?? "" };
  };
  const lienSeance = (cid: string, sid: string) => (estCoach ? `/coach/clientes/${cid}/seances/${sid}` : `/emilien/seances/${sid}`);
  const docs: import("@/lib/recherche").Document[] = [];
  for (const s of seances ?? []) {
    const t = texteSeance(s);
    if (t) docs.push({ ...qui(s.parcours_id), source: "Transcript", titre: `séance ${s.numero}`, lien: lienSeance(qui(s.parcours_id).clienteId, s.id), texte: t, date: s.date });
  }
  for (const r of retours ?? []) {
    const s = seances?.find((x) => x.id === r.seance_id);
    if (s) docs.push({ ...qui(s.parcours_id), source: "Retour d’Émilien", titre: `séance ${s.numero}`, lien: lienSeance(qui(s.parcours_id).clienteId, s.id), texte: r.contenu_lisible || r.contenu, date: r.envoye_at });
  }
  for (const e of carnet ?? []) {
    docs.push({ clienteId: e.cliente_id, cliente: clientes?.find((c) => c.id === e.cliente_id)?.prenom ?? "", source: "Carnet", titre: e.date.slice(0, 10), lien: `/coach/clientes/${e.cliente_id}/espace#carnet`, texte: e.contenu, date: e.date });
  }
  for (const l of lettres ?? []) {
    const q = qui(l.parcours_id);
    docs.push({ ...q, source: "Pratiques", titre: l.titre, lien: estCoach ? (l.seance_id ? `/coach/clientes/${q.clienteId}/seances/${l.seance_id}/pratiques` : `/coach/clientes/${q.clienteId}/pratiques/${l.id}`) : `/coach/clientes/${q.clienteId}/espace`, texte: l.contenu || l.intro, date: l.publiee_at });
  }
  return docs;
}

// « Le fil » : tout ce qui s'est passé pour une cliente, du plus récent au plus ancien.
export type Evenement = { date: string; qui: string; quoi: string };
export async function filDe(clienteId: string, prenom: string, parcoursId: string | null) {
  const supabase = await createClient();
  const pid = parcoursId ?? "00000000-0000-0000-0000-000000000000";
  const [{ data: carnet }, { data: meteos }, { data: etats }, { data: lettres }, { data: seances }] = await Promise.all([
    supabase.from("journal").select("date, created_at, pratique_id, pour_prochaine_seance").eq("cliente_id", clienteId).order("created_at", { ascending: false }).limit(20).returns<{ date: string; created_at: string; pratique_id: string | null; pour_prochaine_seance: boolean }[]>(),
    supabase.from("meteo").select("date, etat_code").eq("cliente_id", clienteId).order("date", { ascending: false }).limit(10).returns<{ date: string; etat_code: string }[]>(),
    supabase.from("meteo_etats").select("code, libelle").returns<{ code: string; libelle: string }[]>(),
    supabase.from("pratiques_series").select("titre, publiee_at").eq("parcours_id", pid).not("publiee_at", "is", null).returns<{ titre: string; publiee_at: string }[]>(),
    supabase.from("seances").select("id, numero, date, statut, audio_duree_sec").eq("parcours_id", pid).returns<Pick<Seance, "id" | "numero" | "date" | "statut" | "audio_duree_sec">[]>(),
  ]);
  const ids = (seances ?? []).map((s) => s.id);
  const { data: retours } = ids.length ? await supabase.from("retours").select("seance_id, envoye_at").in("seance_id", ids).not("envoye_at", "is", null).returns<{ seance_id: string; envoye_at: string }[]>() : { data: [] };
  const ev: Evenement[] = [];
  for (const e of carnet ?? []) ev.push({ date: e.created_at, qui: prenom, quoi: e.pratique_id ? "a écrit sous un exercice" : e.pour_prochaine_seance ? "a écrit, à aborder" : "a écrit dans son carnet" });
  for (const m of meteos ?? []) ev.push({ date: m.date, qui: prenom, quoi: `météo : ${etats?.find((x) => x.code === m.etat_code)?.libelle ?? m.etat_code}` });
  for (const l of lettres ?? []) ev.push({ date: l.publiee_at, qui: "Cloé", quoi: `a envoyé « ${l.titre} »` });
  for (const r of retours ?? []) ev.push({ date: r.envoye_at, qui: "Émilien", quoi: `a envoyé son retour sur la séance ${seances?.find((s) => s.id === r.seance_id)?.numero ?? ""}` });
  for (const s of seances ?? []) if (s.statut === "faite" && s.date) ev.push({ date: s.date, qui: `Séance ${s.numero}`, quoi: s.audio_duree_sec ? `${Math.floor(s.audio_duree_sec / 3600)}h${String(Math.round((s.audio_duree_sec % 3600) / 60)).padStart(2, "0")}` : "vécue" });
  // Les dates reprises de Notion (avant l'ouverture) ne sont pas réelles : seuls les événements depuis l'ouverture.
  return ev.filter((e) => !avantOuverture(e.date)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15);
}

// « Mots récurrents » : les mots posés sur les séances (validés ou proposés), et les séances où ils reviennent.
const plierMot = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function motsRecurrents(seances: Seance[]) {
  const faites = seances.filter((s) => s.statut === "faite").sort((a, b) => a.numero - b.numero);
  const textes = faites.map((s) => plierMot(texteSeance(s)));
  const candidats = new Map<string, string>();
  for (const s of faites) for (const m of [...s.mots_cles, ...s.mots_proposes]) if (m.trim().length >= 4) candidats.set(plierMot(m.trim()), m.trim());
  const lignes = [...candidats].map(([cle, mot]) => ({ mot, presences: textes.map((t) => t.includes(cle)) }));
  return { numeros: faites.map((s) => s.numero), lignes: lignes.filter((l) => l.presences.filter(Boolean).length >= 2).sort((a, b) => b.presences.filter(Boolean).length - a.presences.filter(Boolean).length).slice(0, 6) };
}

// Les vocaux de la cliente, lisibles par l'équipe : une URL signée par entrée de carnet qui en a un.
export async function audiosDe(entrees: Pick<JournalEntree, "id" | "audio_path">[]) {
  const m = new Map<string, string>();
  await Promise.all(
    entrees.map(async (e) => {
      if (!e.audio_path) return;
      const u = lien("vocaux", e.audio_path);
      if (u) m.set(e.id, u);
    }),
  );
  return m;
}

// Les résumés d'un parcours, en une requête (jointure sur seances).
export async function resumesDuParcours(parcoursId: string) {
  const m = new Map<string, SeanceResume>();
  const supabase = await createClient();
  const { data, error } = await supabase.from("seances_resumes").select("*, seances!inner(parcours_id)").eq("seances.parcours_id", parcoursId).returns<SeanceResume[]>();
  if (!error) for (const r of data ?? []) m.set(r.seance_id, r);
  return m;
}

// ---------------------------------------------------------------------------
// Les pratiques vivent sous la séance qui les produit (refonte, étape 6) :
// /coach/clientes/[id]/seances/[seanceId]/pratiques. Une seule série par séance :
// celle envoyée, sinon le brouillon le plus récent.
// ---------------------------------------------------------------------------
export async function serieDeSeance(seanceId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("pratiques_series").select("id, publiee_at, updated_at").eq("seance_id", seanceId).returns<{ id: string; publiee_at: string | null; updated_at: string }[]>();
  const series = data ?? [];
  return (series.find((s) => s.publiee_at) ?? series.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0] ?? null)?.id ?? null;
}

// L'adresse d'une série dans l'espace équipe ; sans séance (envois repris de Notion non rattachés) : la fiche, onglet Avant.
export async function adresseSerie(clienteId: string, serieId: string, apercu = false) {
  const supabase = await createClient();
  const { data } = await supabase.from("pratiques_series").select("seance_id").eq("id", serieId).maybeSingle<{ seance_id: string | null }>();
  return data?.seance_id ? `/coach/clientes/${clienteId}/seances/${data.seance_id}/pratiques${apercu ? "/apercu" : ""}` : `/coach/clientes/${clienteId}?onglet=avant`;
}
