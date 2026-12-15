import "server-only";
import { aujourdhuiParis } from "@/lib/dates";
import { urlSignee } from "@/lib/fichiers";
import { etatCliente, intervalleDeNote } from "@/lib/suite";
import { createClient } from "@/lib/supabase/server";
import type {
  JournalEntree,
  Meteo,
  Parcours,
  Pratique,
  PratiquesSerie,
  Ressource,
  RessourceAffectation,
  RessourceSuivi,
  Seance,
} from "@/lib/supabase/types";

export async function monParcours(clienteId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("parcours")
    .select("*")
    .eq("cliente_id", clienteId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<Parcours>();
  return data;
}

export async function mesSeances(parcoursId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("seances").select("*").eq("parcours_id", parcoursId).order("numero").returns<Seance[]>();
  return data ?? [];
}

// La zone « Mes pratiques pour la séance N » du dashboard (docs/REFONTE-PAR-SEANCE.md, 5.1).
// L'état vient de etatCliente : seules les pratiques produites par la dernière séance vécue,
// et seulement si elles sont envoyées. Jamais d'anciennes pratiques : sinon, l'état d'attente.
export async function pratiquesPourProchaine(parcoursId: string, clienteId: string, seances: Seance[], maintenant = new Date()) {
  const supabase = await createClient();
  const { data: series } = await supabase
    .from("pratiques_series")
    .select("*")
    .eq("parcours_id", parcoursId)
    .not("publiee_at", "is", null)
    .returns<PratiquesSerie[]>();
  const etat = etatCliente(seances, series ?? [], maintenant);
  const lettre = etat.pratiquesAFaire ? (series ?? []).find((x) => x.id === etat.pratiquesAFaire!.id)! : null;
  if (!lettre) {
    // En attente : celles qu'elle vient de faire (pour la dernière séance vécue) restent à un clic.
    const d = etat.derniere;
    const avant = d ? [...seances].filter((s) => s.statut !== "annulee" && s.numero < d.numero).sort((a, b) => b.numero - a.numero)[0] : undefined;
    const serie = avant ? (series ?? []).find((x) => x.seance_id === avant.id) : undefined;
    return { etat, enCours: null, precedentes: serie && d ? { numero: d.numero, serieId: serie.id, seanceId: avant!.id } : null };
  }
  const { data: exercices } = await supabase.from("pratiques").select("*").eq("serie_id", lettre.id).order("ordre").returns<Pratique[]>();
  const ids = (exercices ?? []).map((e) => e.id);
  const { data: notes } = ids.length
    ? await supabase.from("journal").select("pratique_id").eq("cliente_id", clienteId).in("pratique_id", ids).returns<{ pratique_id: string }[]>()
    : { data: [] };
  return { etat, enCours: { lettre, exercices: exercices ?? [], ecrits: new Set((notes ?? []).map((n) => n.pratique_id)) }, precedentes: null };
}

export async function mesRessources(parcoursId: string, clienteId: string) {
  const supabase = await createClient();
  const { data: affectations } = await supabase
    .from("ressources_affectations")
    .select("*")
    .eq("parcours_id", parcoursId)
    .not("publiee_at", "is", null)
    .order("publiee_at", { ascending: false })
    .returns<RessourceAffectation[]>();
  const rids = (affectations ?? []).map((a) => a.ressource_id);
  const aids = (affectations ?? []).map((a) => a.id);
  const [{ data: ressources }, { data: suivis }] = rids.length
    ? await Promise.all([
        supabase.from("ressources").select("*").in("id", rids).returns<Ressource[]>(),
        supabase.from("ressources_suivi").select("*").eq("cliente_id", clienteId).in("affectation_id", aids).returns<RessourceSuivi[]>(),
      ])
    : [{ data: [] as Ressource[] }, { data: [] as RessourceSuivi[] }];
  return { affectations: affectations ?? [], ressources: ressources ?? [], suivis: suivis ?? [] };
}

export type EntreeCarnetComplete = JournalEntree & { exercice: string | null; lettre: { id: string; titre: string } | null; audio: string | null };

// Le carnet, du plus récent au plus ancien, avec l'exercice et la lettre d'origine.
export async function entreesCarnet(clienteId: string, nombre?: number): Promise<EntreeCarnetComplete[]> {
  const supabase = await createClient();
  let requete = supabase
    .from("journal")
    .select("*")
    .eq("cliente_id", clienteId)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });
  if (nombre) requete = requete.limit(nombre);
  const { data } = await requete.returns<JournalEntree[]>();
  const entrees = data ?? [];
  const idsExercices = [...new Set(entrees.flatMap((e) => (e.pratique_id ? [e.pratique_id] : [])))];
  const idsLettres = [...new Set(entrees.flatMap((e) => (e.serie_id ? [e.serie_id] : [])))];
  const [{ data: exercices }, { data: lettres }] = await Promise.all([
    idsExercices.length ? supabase.from("pratiques").select("id, titre").in("id", idsExercices).returns<{ id: string; titre: string }[]>() : Promise.resolve({ data: [] as { id: string; titre: string }[] }),
    idsLettres.length ? supabase.from("pratiques_series").select("id, titre").in("id", idsLettres).returns<{ id: string; titre: string }[]>() : Promise.resolve({ data: [] as { id: string; titre: string }[] }),
  ]);
  // Ses vocaux : lisibles par elle seule (règle de l'espace « vocaux »), d'où le client à son nom.
  const audios = await Promise.all(entrees.map(async (e) => (e.audio_path ? ((await supabase.storage.from("vocaux").createSignedUrl(e.audio_path, 3600)).data?.signedUrl ?? null) : null)));
  return entrees.map((e, i) => ({
    ...e,
    exercice: exercices?.find((x) => x.id === e.pratique_id)?.titre ?? null,
    lettre: lettres?.find((x) => x.id === e.serie_id) ?? null,
    audio: audios[i],
  }));
}

// Une lettre complète : ses exercices, ce qu'elle y a écrit, et les lettres d'avant.
export async function maLettre(id: string, clienteId: string, brouillonPermis = false) {
  const supabase = await createClient();
  let requete = supabase.from("pratiques_series").select("*").eq("id", id);
  if (!brouillonPermis) requete = requete.not("publiee_at", "is", null);
  const { data: lettre } = await requete.maybeSingle<PratiquesSerie>();
  if (!lettre) return null;
  const [{ data: exercices }, { data: notes }, { data: avant }] = await Promise.all([
    supabase.from("pratiques").select("*").eq("serie_id", id).order("ordre").returns<Pratique[]>(),
    supabase.from("journal").select("*").eq("cliente_id", clienteId).eq("serie_id", id).order("created_at").returns<JournalEntree[]>(),
    supabase
      .from("pratiques_series")
      .select("id, titre, publiee_at")
      .eq("parcours_id", lettre.parcours_id)
      .not("publiee_at", "is", null)
      .lt("publiee_at", lettre.publiee_at ?? new Date().toISOString())
      .order("publiee_at", { ascending: false })
      .returns<{ id: string; titre: string; publiee_at: string }[]>(),
  ]);
  return { lettre, exercices: exercices ?? [], notes: notes ?? [], avant: avant ?? [] };
}

// La page d'une séance, côté cliente (docs/REFONTE-PAR-SEANCE.md, 5.1 bis) : la séance, les pratiques
// envoyées après elle, ses ressources, et ce qu'elle a écrit dans l'intervalle. La RLS garde le reste.
export async function maSeance(id: string, clienteId: string, maintenant = new Date()) {
  const supabase = await createClient();
  const { data: seance } = await supabase.from("seances").select("*").eq("id", id).eq("statut", "faite").maybeSingle<Seance>();
  if (!seance) return null;
  const [seances, { data: series }] = await Promise.all([
    mesSeances(seance.parcours_id),
    supabase.from("pratiques_series").select("*").eq("parcours_id", seance.parcours_id).not("publiee_at", "is", null).returns<PratiquesSerie[]>(),
  ]);
  const etat = etatCliente(seances, series ?? [], maintenant);
  const lettre = (series ?? []).filter((x) => x.seance_id === id).sort((a, b) => (b.publiee_at ?? "").localeCompare(a.publiee_at ?? ""))[0] ?? null;
  const [{ data: exercices }, carnet, cartes] = await Promise.all([
    lettre ? supabase.from("pratiques").select("*").eq("serie_id", lettre.id).order("ordre").returns<Pratique[]>() : Promise.resolve({ data: [] as Pratique[] }),
    entreesCarnet(clienteId),
    cartesRessources(seance.parcours_id, clienteId),
  ]);
  // Ce qu'elle a écrit : sous ces pratiques, et dans son carnet entre cette séance et la suivante.
  const idsExercices = new Set((exercices ?? []).map((e) => e.id));
  const ecrit = carnet
    .filter((e) => (lettre && e.serie_id === lettre.id) || (e.pratique_id && idsExercices.has(e.pratique_id)) || (!e.serie_id && !e.pratique_id && intervalleDeNote(e.created_at, seances) === seance.numero))
    .reverse();
  return {
    seance,
    lettre,
    exercices: exercices ?? [],
    ecrits: new Set(ecrit.flatMap((e) => (e.pratique_id ? [e.pratique_id] : []))),
    aFaire: Boolean(lettre && etat.pratiquesAFaire?.id === lettre.id),
    prochaine: etat.prochaine,
    ressources: cartes.filter((c) => c.a.seance_id === id),
    ecrit,
  };
}

// Les ressources prêtes à afficher, lien ouvert vers le fichier s'il y en a un.
export async function cartesRessources(parcoursId: string, clienteId: string) {
  const { affectations, ressources, suivis } = await mesRessources(parcoursId, clienteId);
  return Promise.all(
    affectations.flatMap((a) => {
      const r = ressources.find((x) => x.id === a.ressource_id);
      if (!r) return [];
      return [
        (async () => ({
          a,
          r,
          lien: r.url ?? (r.fichier_path ? await urlSignee("ressources", r.fichier_path) : null),
          statut: suivis.find((s) => s.affectation_id === a.id)?.statut ?? ("a_voir" as const),
        }))(),
      ];
    }),
  );
}

export type MeteoEtat = { code: string; libelle: string; ordre: number; actif: boolean };
export type Musique = { id: string; etat_code: string; titre: string; artiste: string; url: string; ordre: number };

export async function meteoDuJour(clienteId: string) {
  const supabase = await createClient();
  const date = aujourdhuiParis();
  const [{ data: etats }, { data: meteo }, { data: traces }, { data: musiques }] = await Promise.all([
    supabase.from("meteo_etats").select("*").eq("actif", true).order("ordre").returns<MeteoEtat[]>(),
    supabase.from("meteo").select("*").eq("cliente_id", clienteId).eq("date", date).maybeSingle<Meteo>(),
    supabase.from("meteo").select("*").eq("cliente_id", clienteId).lt("date", date).order("date", { ascending: false }).limit(3).returns<Meteo[]>(),
    supabase.from("musiques").select("*").order("ordre").returns<Musique[]>(),
  ]);
  return { etats: etats ?? [], meteo, traces: traces ?? [], musiques: musiques ?? [] };
}

// Les notes personnalisées d'Émilien, à ouvrir depuis la mémoire.
export async function mesNotesEmilien(clienteId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("notes_emilien").select("id, titre, fichier_path").eq("cliente_id", clienteId).order("deposee_at", { ascending: false }).returns<{ id: string; titre: string; fichier_path: string }[]>();
  return Promise.all((data ?? []).map(async (n) => ({ id: n.id, titre: n.titre, url: await urlSignee("notes", n.fichier_path) })));
}
