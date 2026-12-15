// La suite après une séance : une seule source pour l'état (docs/REFONTE-PAR-SEANCE.md, section 4).
// Tous les écrans lisent ces deux fonctions ; aucun ne recalcule l'état de son côté.
//   - suiteDeSeance : les cinq étapes après la séance N, côté équipe (états, échéances, qui on attend).
//   - etatCliente : la prochaine séance et les pratiques à faire, côté cliente (jamais de retard).
// Fonctions pures : « maintenant » est passé en paramètre, rien ne lit l'horloge ni la base.

import { avantOuverture } from "@/lib/dates";

// ---------------------------------------------------------------------------------------------
// Jours du calendrier, à Paris
// ---------------------------------------------------------------------------------------------
const TZ = "Europe/Paris";
const jourFormat = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });

// « 2026-11-30 » : le jour à Paris d'un instant.
export const jourParis = (d: string | Date) => jourFormat.format(typeof d === "string" ? new Date(d) : d);
const versNombre = (jour: string) => Date.parse(`${jour}T00:00:00Z`) / 86_400_000;
const depuisNombre = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);
export const ajouterJours = (jour: string, n: number) => depuisNombre(versNombre(jour) + n);
// Nombre de jours de « de » à « a » (positif si « a » est après).
export const ecartJours = (de: string, a: string) => versNombre(a) - versNombre(de);

// ---------------------------------------------------------------------------------------------
// Règles (section 4, « Échéances et retards »)
// ---------------------------------------------------------------------------------------------
export const DELAIS = {
  pratiquesAvantSeance: 10, // pratiques envoyées au plus tard 10 jours avant la séance suivante
  retourAvantSeance: 13, // retour d'Émilien au plus tard 13 jours avant
  sansDate: 12, // sans date de séance suivante : retard 12 jours après la séance
  audio: 2, // pas d'audio 2 jours après la séance
  prevenir: 1, // pratiques envoyées, cliente pas prévenue depuis 1 jour
} as const;

// ---------------------------------------------------------------------------------------------
// Côté équipe : les cinq étapes
// ---------------------------------------------------------------------------------------------
export type CleEtape = "audio" | "mots" | "retour" | "pratiques" | "prevenir";
export type EtatEtape = "a_faire" | "en_attente" | "brouillon" | "fait" | "en_retard";
export type Qui = "cloe" | "emilien";

export type Etape = {
  cle: CleEtape;
  numero: 1 | 2 | 3 | 4 | 5;
  etat: EtatEtape;
  // Jour où l'étape a été faite (AAAA-MM-JJ), quand on le sait.
  faitLe: string | null;
  // Dernier jour pour la faire sans être en retard (AAAA-MM-JJ), quand il y en a un.
  echeance: string | null;
  // Qui doit agir pour que l'étape avance.
  qui: Qui;
  // Pratiques en brouillon : jour de la dernière modification.
  modifieLe?: string | null;
};

export type EntreeSuite = {
  seance: { numero: number; date: string | null; statut: "planifiee" | "faite" | "annulee" };
  audioDepose: boolean; // audio ou transcript déposé (la séance a son enregistrement)
  transcriptPret: boolean;
  motsValides: boolean; // les trois mots ont été validés par Cloé
  retourEnvoyeAt: string | null;
  // La série de pratiques produite par cette séance (pour la séance suivante), s'il y en a une.
  pratiques: { publieeAt: string | null; prevenueAt: string | null; modifieeAt: string } | null;
  // La séance suivante (numéro N+1), si elle existe en base.
  suivante: { numero: number; date: string | null; statut: "planifiee" | "faite" | "annulee" } | null;
};

export type Suite = {
  etapes: Etape[];
  // Tout est fait (ou séance reprise de Notion).
  toutFait: boolean;
  // La séance vient de Notion (datée d'avant l'ouverture) : affichée « tout est fait », sans dates.
  repriseNotion: boolean;
  // La première étape pas encore faite, dans l'ordre (« étape 3 sur 5 »).
  courante: Etape | null;
  // L'étape dépliée, celle où Cloé a un geste à faire ; l'attente d'Émilien seulement s'il ne reste qu'elle.
  ouverte: Etape | null;
  // Qui on attend pour la courante.
  attend: Qui | null;
  // La date de la séance suivante, hors file, toujours visible.
  dateSuivante: { numero: number; date: string | null; etat: "fixee" | "a_fixer" | "en_retard" };
  // Les deux échéances calculées à rebours de la date suivante (null sans date).
  echeances: { pratiques: string | null; retour: string | null };
  // Une étape au moins est en retard (la date suivante comprise).
  retard: boolean;
};

const ORDRE: CleEtape[] = ["audio", "mots", "retour", "pratiques", "prevenir"];

export function suiteDeSeance(e: EntreeSuite, maintenant: Date): Suite {
  const aujourdhui = jourParis(maintenant);
  const jourSeance = e.seance.date ? jourParis(e.seance.date) : null;
  const numeroSuivant = e.suivante?.numero ?? e.seance.numero + 1;
  const dateSuivante = e.suivante && e.suivante.statut !== "annulee" ? e.suivante.date : null;
  const jourSuivant = dateSuivante ? jourParis(dateSuivante) : null;
  const echeances = {
    pratiques: jourSuivant ? ajouterJours(jourSuivant, -DELAIS.pratiquesAvantSeance) : null,
    retour: jourSuivant ? ajouterJours(jourSuivant, -DELAIS.retourAvantSeance) : null,
  };
  const repriseNotion = avantOuverture(e.seance.date);

  // Séance reprise de Notion : rien n'est daté pour de vrai, tout est rangé comme fait.
  if (repriseNotion) {
    const etapes = ORDRE.map((cle, i) => ({ cle, numero: (i + 1) as Etape["numero"], etat: "fait" as const, faitLe: null, echeance: null, qui: cle === "retour" ? ("emilien" as const) : ("cloe" as const) }));
    return {
      etapes,
      toutFait: true,
      repriseNotion: true,
      courante: null,
      ouverte: null,
      attend: null,
      dateSuivante: { numero: numeroSuivant, date: dateSuivante, etat: dateSuivante ? "fixee" : "a_fixer" },
      echeances,
      retard: false,
    };
  }

  // Retard « sans date » : 12 jours après la séance.
  const repliSansDate = jourSeance ? ajouterJours(jourSeance, DELAIS.sansDate) : null;
  const passe = (jour: string | null) => jour !== null && aujourdhui > jour;

  // 1. L'audio
  const echeanceAudio = jourSeance ? ajouterJours(jourSeance, DELAIS.audio) : null;
  const audio: Etape = e.audioDepose
    ? { cle: "audio", numero: 1, etat: "fait", faitLe: jourSeance, echeance: null, qui: "cloe" }
    : { cle: "audio", numero: 1, etat: passe(echeanceAudio) ? "en_retard" : "a_faire", faitLe: null, echeance: echeanceAudio, qui: "cloe" };

  // 2. Trois mots et station : jamais en retard.
  const mots: Etape = { cle: "mots", numero: 2, etat: e.motsValides ? "fait" : "a_faire", faitLe: null, echeance: null, qui: "cloe" };

  // 3. Le retour d'Émilien : une attente, pas un geste de Cloé.
  const echeanceRetour = echeances.retour ?? repliSansDate;
  const retour: Etape = e.retourEnvoyeAt
    ? { cle: "retour", numero: 3, etat: "fait", faitLe: jourParis(e.retourEnvoyeAt), echeance: null, qui: "emilien" }
    : { cle: "retour", numero: 3, etat: passe(echeanceRetour) ? "en_retard" : "en_attente", faitLe: null, echeance: echeanceRetour, qui: "emilien" };

  // 4. Pratiques et ressources : pas verrouillée par la 3, un brouillon se commence quand on veut.
  const echeancePratiques = echeances.pratiques ?? repliSansDate;
  const envoyees = e.pratiques?.publieeAt ?? null;
  const pratiques: Etape = envoyees
    ? { cle: "pratiques", numero: 4, etat: "fait", faitLe: jourParis(envoyees), echeance: null, qui: "cloe" }
    : {
        cle: "pratiques",
        numero: 4,
        etat: passe(echeancePratiques) ? "en_retard" : e.pratiques ? "brouillon" : "a_faire",
        faitLe: null,
        echeance: echeancePratiques,
        qui: "cloe",
        modifieLe: e.pratiques ? jourParis(e.pratiques.modifieeAt) : null,
      };

  // 5. La prévenir : un jour après l'envoi. Avant l'envoi, c'est l'étape 4 qui porte le retard ;
  // seul le repli « sans date » (12 jours) touche aussi l'étape 5, comme tout ce qui n'est pas fait.
  const prevenue = e.pratiques?.prevenueAt ?? null;
  const echeancePrevenir = envoyees ? ajouterJours(jourParis(envoyees), DELAIS.prevenir) : jourSuivant ? null : repliSansDate;
  const prevenir: Etape = prevenue
    ? { cle: "prevenir", numero: 5, etat: "fait", faitLe: jourParis(prevenue), echeance: null, qui: "cloe" }
    : { cle: "prevenir", numero: 5, etat: passe(echeancePrevenir) ? "en_retard" : "a_faire", faitLe: null, echeance: echeancePrevenir, qui: "cloe" };

  const etapes = [audio, mots, retour, pratiques, prevenir];
  const restantes = etapes.filter((x) => x.etat !== "fait");
  const courante = restantes[0] ?? null;
  const ouverte = restantes.find((x) => x.qui === "cloe") ?? courante;

  // Date suivante, hors file : en retard si les pratiques sont envoyées et qu'elle n'est toujours pas fixée.
  const etatDate = dateSuivante ? "fixee" : envoyees ? "en_retard" : "a_fixer";

  return {
    etapes,
    toutFait: restantes.length === 0,
    repriseNotion: false,
    courante,
    ouverte,
    attend: courante?.qui ?? null,
    dateSuivante: { numero: numeroSuivant, date: dateSuivante, etat: etatDate },
    echeances,
    retard: etapes.some((x) => x.etat === "en_retard") || etatDate === "en_retard",
  };
}

// « Après la séance 7 · tout est fait » ou « étape 3 sur 5 · on attend Émilien » (taille « une ligne »).
export function ligneSuite(s: Suite, numeroSeance: number) {
  if (s.toutFait) return `Après la séance ${numeroSeance} · tout est fait`;
  const c = s.courante!;
  return `étape ${c.numero} sur 5 · on attend ${c.qui === "emilien" ? "Émilien" : "Cloé"}`;
}

// ---------------------------------------------------------------------------------------------
// Côté cliente : la prochaine séance et ce qu'il y a à faire d'ici là
// ---------------------------------------------------------------------------------------------
export type SeanceCliente = { id: string; numero: number; date: string | null; statut: "planifiee" | "faite" | "annulee"; mots_cles: string[] };
export type SerieCliente = { id: string; seance_id: string | null; publiee_at: string | null };

export type EtatCliente = {
  // « avant_premiere » : rien avant la séance 1 ; « pratiques_recues » : D'ici là ; « en_attente » : Cloé prépare.
  etat: "avant_premiere" | "pratiques_recues" | "en_attente";
  derniere: SeanceCliente | null;
  prochaine: { numero: number; date: string | null } | null;
  // « dans 10 jours », « demain », « aujourd'hui », ou null si la date n'est pas fixée.
  sousTitre: string | null;
  // Les trois mots de la dernière séance, seulement s'ils sont validés.
  mots: string[];
  // La série à faire maintenant (une seule), si elle est envoyée.
  pratiquesAFaire: SerieCliente | null;
};

// Une séance a eu lieu : marquée faite, ou planifiée et passée (oubli de la marquer).
// « Passée » dépend du côté :
//   - équipe : dès son heure de début, pour que Cloé enchaîne sur l'audio ;
//   - cliente : seulement une fois sa journée finie (à Paris). Le jour de la séance, ses pratiques
//     restent sous ses yeux, « pour la séance N, aujourd'hui », même après l'heure.
const aEuLieu = (s: SeanceCliente, maintenant: Date, cote: "cliente" | "equipe") => {
  if (s.statut === "faite") return true;
  if (s.statut !== "planifiee" || !s.date) return false;
  return cote === "equipe" ? new Date(s.date).getTime() <= maintenant.getTime() : jourParis(s.date) < jourParis(maintenant);
};

export function etatCliente(seances: SeanceCliente[], series: SerieCliente[], maintenant: Date, cote: "cliente" | "equipe" = "cliente"): EtatCliente {
  const aEuLieu_ = (s: SeanceCliente) => aEuLieu(s, maintenant, cote);
  const triees = [...seances].filter((s) => s.statut !== "annulee").sort((a, b) => a.numero - b.numero);
  const vecues = triees.filter(aEuLieu_);
  const derniere = vecues.at(-1) ?? null;
  const suivante = triees.find((s) => !aEuLieu_(s) && (!derniere || s.numero > derniere.numero)) ?? null;
  const prochaine = suivante ? { numero: suivante.numero, date: suivante.date } : { numero: (derniere?.numero ?? 0) + 1, date: null };

  let sousTitre: string | null = null;
  if (prochaine.date) {
    const n = ecartJours(jourParis(maintenant), jourParis(prochaine.date));
    sousTitre = n <= 0 ? "aujourd’hui" : n === 1 ? "demain" : `dans ${n} jours`;
  }

  if (!derniere) return { etat: "avant_premiere", derniere: null, prochaine, sousTitre, mots: [], pratiquesAFaire: null };

  // Les pratiques produites par la dernière séance vécue, si elles sont envoyées. Jamais les anciennes.
  const pratiquesAFaire = series.find((x) => x.seance_id === derniere.id && x.publiee_at !== null) ?? null;
  return {
    etat: pratiquesAFaire ? "pratiques_recues" : "en_attente",
    derniere,
    prochaine,
    sousTitre,
    mots: derniere.mots_cles.slice(0, 3),
    pratiquesAFaire,
  };
}

// ---------------------------------------------------------------------------------------------
// Le carnet : une note libre se range dans l'intervalle où elle a été écrite
// ---------------------------------------------------------------------------------------------
// Renvoie le numéro de la séance après laquelle la note a été écrite, ou null pour « avant la séance 1 ».
// Les notes datées d'avant l'ouverture viennent de Notion (début de parcours) : avant la séance 1.
export function intervalleDeNote(ecriteLe: string, seances: Pick<SeanceCliente, "numero" | "date" | "statut">[]): number | null {
  if (avantOuverture(ecriteLe)) return null;
  const t = new Date(ecriteLe).getTime();
  const avant = seances.filter((s) => s.statut !== "annulee" && s.date && new Date(s.date).getTime() <= t).sort((a, b) => b.numero - a.numero);
  return avant[0]?.numero ?? null;
}

// ---------------------------------------------------------------------------------------------
// Des lignes de la base à l'entrée de suiteDeSeance (même traduction pour tous les écrans)
// ---------------------------------------------------------------------------------------------
type SeanceBase = {
  id: string;
  numero: number;
  date: string | null;
  statut: "planifiee" | "faite" | "annulee";
  audio_path: string | null;
  transcript_statut: string;
  transcript_formate: string | null;
  transcript_pdf_path: string | null;
  transcript_segments: unknown;
  mots_cles: string[];
};
type SerieBase = { publiee_at: string | null; prevenue_at?: string | null; updated_at: string };

export function entreeSuite(seance: SeanceBase, seances: SeanceBase[], retourEnvoyeAt: string | null, serie: SerieBase | null): EntreeSuite {
  const transcriptPret = seance.transcript_statut === "pret" || Boolean(seance.transcript_formate || seance.transcript_pdf_path || seance.transcript_segments);
  const suivante = seances.find((s) => s.numero === seance.numero + 1) ?? null;
  return {
    seance: { numero: seance.numero, date: seance.date, statut: seance.statut },
    audioDepose: Boolean(seance.audio_path) || transcriptPret,
    transcriptPret,
    motsValides: seance.mots_cles.length > 0,
    retourEnvoyeAt,
    pratiques: serie ? { publieeAt: serie.publiee_at, prevenueAt: serie.prevenue_at ?? null, modifieeAt: serie.updated_at } : null,
    suivante: suivante ? { numero: suivante.numero, date: suivante.date, statut: suivante.statut } : null,
  };
}

// Ce qu'elle a écrit avant la séance N, c'est-à-dire depuis la séance N-1 : ses notes sous les exercices
// des pratiques produites par la séance N-1, et ses notes libres écrites dans cet intervalle.
// Avant la séance 1 : ses notes libres d'avant toute séance (et celles reprises de Notion).
export function ecritsAvant<E extends { created_at: string; serie_id: string | null }>(
  numero: number,
  seances: (Pick<SeanceCliente, "numero" | "date" | "statut"> & { id: string })[],
  series: { id: string; seance_id: string | null }[],
  entrees: E[],
): E[] {
  const precedente = seances.find((s) => s.numero === numero - 1) ?? null;
  const seriesPrecedente = new Set(precedente ? series.filter((x) => x.seance_id === precedente.id).map((x) => x.id) : []);
  const intervalle = precedente ? precedente.numero : null;
  return entrees.filter((e) => (e.serie_id ? seriesPrecedente.has(e.serie_id) : intervalleDeNote(e.created_at, seances) === intervalle));
}
