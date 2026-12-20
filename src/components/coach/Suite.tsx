import Link from "next/link";
import type { ReactNode } from "react";
import { CopierWhatsapp } from "@/components/coach/CopierWhatsapp";
import { Depliant, FormAction } from "@/components/coach/interactifs";
import { relancerTranscription } from "@/lib/actions/seances";
import { fixerSeanceSuivante } from "@/lib/actions/suite";
import { pourInputDateHeure } from "@/lib/dates";
import { ecartJours, type CleEtape, type Etape, type Suite as EtatSuite } from "@/lib/suite";

// La suite après une séance, en trois tailles, depuis la même source (src/lib/suite.ts) :
//   - « entiere » : page de la séance et onglet « Maintenant » de la fiche ;
//   - « ligne » : « Après la séance 7 · tout est fait », qui se déplie en suite entière ;
//   - « reduite » : l'étape en cours et son action, sur l'agenda.
// Une seule étape ouverte à la fois, les étapes faites repliées en une ligne,
// un seul bouton rouge : celui de l'étape ouverte (ou « Préparer la séance N+1 » quand tout est fait).

export type ProprietesSuite = {
  suite: EtatSuite;
  numero: number; // numéro de la séance N
  prenom: string;
  aujourdhui: string; // AAAA-MM-JJ à Paris, donné par la page (aucune horloge dans le rendu)
  // Où mène l'action de chaque étape.
  liens?: Partial<Record<"audio" | "mots" | "pratiques" | "prevenir" | "preparer", string>>;
  // Ce qui se déplie sous une étape faite (lecteur, mots, retour…), selon l'écran.
  details?: Partial<Record<CleEtape, ReactNode>>;
  // Étape 2 : les mots validés, sinon proposés.
  mots?: { valides: string[]; proposes: string[] };
  // Étape 2, tant qu'il n'y a pas de transcript : l'audio est là, il reste à le transcrire (ou c'est en cours).
  transcription?: { seanceId: string; etat: "a_lancer" | "en_cours" | "erreur" } | null;
  // Étape 5 : la série à marquer « prévenue ».
  serieId?: string | null;
  // Émilien : la suite se lit, sans les gestes de Cloé (ni texte à copier, ni boutons).
  lectureSeule?: boolean;
  // Titre au-dessus de la suite entière (« Après la séance » sur la page séance, « Après la séance 7 » sur la fiche).
  titre?: string;
};

// ---------------------------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------------------------
const midi = (jour: string) => new Date(`${jour}T12:00:00Z`);
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "Europe/Paris" });
const jourCourt = (jour: string) => fmt({ day: "numeric", month: "short" }).format(midi(jour)); // « 16 nov. »
const jourLong = (jour: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(midi(jour)); // « lundi 30 novembre »
const jourLongIso = (iso: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
const jourHeureIso = (iso: string) => `${jourLongIso(iso)} à ${fmt({ hour: "numeric", minute: "2-digit" }).format(new Date(iso)).replace(":", "h")}`; // « jeudi 10 décembre à 18h30 »

function quand(jour: string, aujourdhui: string) {
  const n = ecartJours(jour, aujourdhui); // jours écoulés depuis « jour »
  if (n === 0) return "aujourd’hui";
  if (n === 1) return "hier";
  return `le ${jourCourt(jour)}`;
}

// Le texte WhatsApp du brief, mot pour mot, avec la date de la séance suivante.
export function texteWhatsapp(prenom: string, dateSuivante: string | null) {
  const pour = dateSuivante ? `pour le ${jourLongIso(dateSuivante)}` : "pour notre prochaine séance";
  return `${prenom}, tes pratiques et tes ressources ${pour} sont dans ton espace : parcours.amarecherche.fr`;
}

const TITRES: Record<CleEtape, { aFaire: string; fait: string }> = {
  audio: { aFaire: "Déposer l’audio", fait: "Audio déposé" },
  mots: { aFaire: "Trois mots et station", fait: "Trois mots" },
  retour: { aFaire: "Retour d’Émilien", fait: "Retour d’Émilien" },
  pratiques: { aFaire: "Pratiques et ressources", fait: "Pratiques et ressources" },
  prevenir: { aFaire: "La prévenir", fait: "prévenue" },
};
const titre = (e: Etape, prenom: string) => (e.etat === "fait" ? (e.cle === "prevenir" ? `${prenom} prévenue` : TITRES[e.cle].fait) : TITRES[e.cle].aFaire);

// Ce qui s'écrit à droite d'une étape faite, ou sous une étape à faire.
function precision(e: Etape, p: ProprietesSuite): string | null {
  if (e.etat === "fait") {
    if (e.cle === "mots") return p.mots?.valides.length ? p.mots.valides.join(", ") : "validés";
    return e.faitLe ? jourCourt(e.faitLe) : null;
  }
  switch (e.cle) {
    case "audio":
      return e.echeance ? `attendu au plus tard le ${jourLong(e.echeance)}` : null;
    case "mots":
      if (p.transcription && !p.mots?.proposes.length) {
        if (p.transcription.etat === "en_cours") return "transcription en cours, les mots seront proposés ensuite";
        return p.transcription.etat === "erreur" ? "la transcription n’a pas abouti" : "l’audio est là, il reste à le transcrire : les mots seront proposés ensuite";
      }
      return p.mots?.proposes.length ? `proposés : ${p.mots.proposes.join(", ")}` : "à poser depuis le transcript";
    case "retour":
      return e.echeance ? `attendu ${jourLong(e.echeance)}` : "on attend Émilien";
    case "pratiques": {
      const etat = e.etat === "brouillon" || e.modifieLe ? `brouillon, modifié ${quand(e.modifieLe!, p.aujourdhui)}` : "rien d’écrit";
      // L'échéance est déjà sur la carte de la séance suivante ; ici, seulement quand elle est dépassée.
      return e.etat === "en_retard" && e.echeance ? `${etat} · à envoyer avant le ${jourLong(e.echeance)}` : etat;
    }
    case "prevenir":
      return null;
  }
}

// Le bouton de l'étape ouverte.
function action(e: Etape, p: ProprietesSuite): { libelle: string; href: string } | null {
  const l = p.liens ?? {};
  if (e.cle === "audio" && l.audio) return { libelle: "Déposer l’audio", href: l.audio };
  if (e.cle === "mots" && l.mots) return { libelle: p.mots?.proposes.length ? "Valider les trois mots" : "Poser les trois mots", href: l.mots };
  if (e.cle === "pratiques" && l.pratiques) return { libelle: e.modifieLe ? "Reprendre le brouillon" : "Écrire les pratiques", href: l.pratiques };
  return null;
}

// Taille réduite : un nom court par étape, l'action à côté ne le répète pas.
const NOMS_COURTS: Record<CleEtape, string> = { audio: "Audio", mots: "Trois mots", retour: "Retour d’Émilien", pratiques: "Pratiques et ressources", prevenir: "La prévenir" };
function actionReduite(e: Etape, p: ProprietesSuite) {
  if (e.cle === "prevenir" && p.liens?.prevenir) return { libelle: `Prévenir ${p.prenom}`, href: p.liens.prevenir };
  return action(e, p);
}

// ---------------------------------------------------------------------------------------------
// Petits morceaux
// ---------------------------------------------------------------------------------------------
function Coche() {
  return (
    <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full bg-violet" aria-hidden="true">
      <svg width="11" height="11" viewBox="0 0 20 20">
        <path d="M4 10.5 L8.5 15 L16 5.5" fill="none" stroke="var(--creme)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Numero({ n, ton }: { n: number; ton: "violet" | "rouge" | "pale" }) {
  const couleur = ton === "rouge" ? "border-rouge text-rouge" : "border-violet text-violet";
  return (
    <span aria-hidden="true" className={`inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] pt-[2px] font-titre text-[13px] font-semibold ${couleur} ${ton === "pale" ? "opacity-45" : ""}`}>
      {n}
    </span>
  );
}

export function EnRetard({ children = "en retard" }: { children?: ReactNode }) {
  return <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-rouge px-[9px] pb-[3px] pt-1 font-titre text-[12px] font-bold text-rouge">{children}</span>;
}

const ligne = "flex min-h-[52px] items-center gap-3 border-t border-[var(--filet-papier)]";
const titreLigne = "font-titre text-[17px] font-semibold leading-[1.15] text-encre";
const meta = "text-[14px] text-violet";

// Une étape faite : une ligne, qui se déplie si l'écran a quelque chose à montrer.
function LigneFaite({ e, p }: { e: Etape; p: ProprietesSuite }) {
  const contenu = p.details?.[e.cle];
  const tete = (
    <>
      <Coche />
      <span className={`${titreLigne} shrink-0 whitespace-nowrap`}>{titre(e, p.prenom)}</span>
      <span className={`${meta} line-clamp-2 min-w-0 flex-1 text-right`}>{precision(e, p)}</span>
    </>
  );
  if (!contenu) return <div className={ligne}>{tete}<span className="w-[14px]" /></div>;
  return (
    <details className="group border-t border-[var(--filet-papier)]">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        {tete}
        <span className={`${meta} transition-transform group-open:rotate-180`} aria-hidden="true">▾</span>
      </summary>
      <div className="pb-4 pl-[34px]">{contenu}</div>
    </details>
  );
}

// Une étape en retard qui n'est pas l'étape ouverte (le plus souvent l'attente d'Émilien).
function CarteRetard({ e, p }: { e: Etape; p: ProprietesSuite }) {
  return (
    <div className="mt-2.5 flex flex-col gap-0.5 rounded-r-[10px] border border-l-[3px] border-carte-filet border-l-rouge bg-carte px-3.5 pb-2.5 pt-3">
      <div className="flex items-center gap-3">
        <Numero n={e.numero} ton="rouge" />
        <span className={`${titreLigne} flex-1`}>{titre(e, p.prenom)}</span>
        <EnRetard />
      </div>
      <p className={`${meta} pl-[34px]`}>{precision(e, p)}</p>
      {/* « Le relancer » est dessiné mais pas validé (brief, section 10) : rien ici sans l'accord de Cloé. */}
    </div>
  );
}

// L'étape ouverte : la seule dépliée, avec le seul bouton rouge.
function CarteOuverte({ e, p }: { e: Etape; p: ProprietesSuite }) {
  const t = e.cle === "mots" && !p.lectureSeule ? (p.transcription ?? null) : null;
  // Sans transcript, l'action de l'étape 2 est de le lancer, pas de poser les mots.
  const a = p.lectureSeule || t ? null : action(e, p);
  const texte = precision(e, p);
  return (
    <div className={`my-2.5 flex flex-col gap-3 rounded-[10px] border-2 bg-carte px-4 pb-[18px] pt-4 ${e.etat === "en_retard" ? "border-rouge" : "border-violet"}`}>
      <div className="flex items-center gap-3">
        <Numero n={e.numero} ton={e.etat === "en_retard" ? "rouge" : "violet"} />
        <span className="flex-1 font-titre text-[21px] font-semibold leading-[1.1] tracking-[-0.01em] text-violet">{titre(e, p.prenom)}</span>
        {e.etat === "en_retard" ? <EnRetard /> : null}
      </div>
      {texte ? <p className={`${meta} pl-[34px]`}>{texte}</p> : null}
      {e.cle === "prevenir" && !p.lectureSeule ? (
        <div className="pl-[34px]">
          <CopierWhatsapp texte={texteWhatsapp(p.prenom, p.suite.dateSuivante.date)} serieId={p.serieId ?? null} prenom={p.prenom} />
        </div>
      ) : null}
      {t && t.etat !== "en_cours" ? (
        <FormAction action={relancerTranscription} bouton={t.etat === "erreur" ? "Relancer la transcription" : "Lancer la transcription"} rouge className="pl-[34px]">
          <input type="hidden" name="id" value={t.seanceId} />
        </FormAction>
      ) : null}
      {p.details?.[e.cle] ? <div className="pl-[34px]">{p.details[e.cle]}</div> : null}
      {a ? (
        <Link href={a.href} className="bouton-rouge ml-[34px] inline-flex min-h-[48px] items-center self-start">
          {a.libelle}
        </Link>
      ) : null}
      {/* Avant d’écrire les pratiques : le dossier pour Claude (retour d’Émilien, transcript, carnet), sur la page de préparation. */}
      {e.cle === "pratiques" && p.liens?.preparer && !p.lectureSeule ? (
        <Link href={`${p.liens.preparer}#copier-dossier`} className="ml-[34px] inline-flex min-h-[44px] items-center self-start font-titre text-[15px] font-semibold text-violet underline underline-offset-[3px]">
          Copier le dossier pour Claude
        </Link>
      ) : null}
    </div>
  );
}

// Une étape à faire, pas encore ouverte.
function LigneAVenir({ e, p }: { e: Etape; p: ProprietesSuite }) {
  // L'attente d'Émilien n'est pas une étape « à venir » : elle se lit, elle n'est pas pâle.
  if (e.cle === "retour") {
    return (
      <div className={ligne}>
        <Numero n={e.numero} ton="violet" />
        <span className={`${titreLigne} flex-1`}>{titre(e, p.prenom)}</span>
        <span className={`${meta} text-right`}>{precision(e, p)}</span>
      </div>
    );
  }
  return (
    <div className={ligne}>
      <Numero n={e.numero} ton="pale" />
      <span className={`${titreLigne} flex-1 opacity-45`}>{titre(e, p.prenom)}</span>
      {e.etat === "en_retard" ? <EnRetard /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Les trois tailles
// ---------------------------------------------------------------------------------------------
export function SuiteEntiere(p: ProprietesSuite) {
  const { suite } = p;
  const entete = suite.toutFait ? `${p.titre ?? "Après la séance"} · tout est fait` : (p.titre ?? "Après la séance");
  return (
    <section className="flex flex-col" aria-label={entete}>
      <h2 className="pb-2.5 font-titre text-[12px] font-semibold uppercase tracking-[0.09em] text-violet">{entete}</h2>
      {suite.etapes.map((e) => {
        if (e.etat === "fait") return <LigneFaite key={e.cle} e={e} p={p} />;
        if (suite.ouverte?.cle === e.cle) return <CarteOuverte key={e.cle} e={e} p={p} />;
        if (e.etat === "en_retard" && e.cle === "retour") return <CarteRetard key={e.cle} e={e} p={p} />;
        return <LigneAVenir key={e.cle} e={e} p={p} />;
      })}
      {suite.toutFait && p.liens?.preparer && !p.lectureSeule ? (
        <Link href={p.liens.preparer} className="bouton-rouge mt-5 inline-flex min-h-[48px] items-center self-start">
          Préparer la séance {suite.dateSuivante.numero}
        </Link>
      ) : null}
    </section>
  );
}

// Une ligne : « Après la séance 7 · tout est fait » ou « étape 3 sur 5 · on attend Émilien ». Se déplie en suite entière.
export function SuiteLigne(p: ProprietesSuite) {
  const { suite } = p;
  const c = suite.courante;
  const droite = suite.toutFait ? "tout est fait" : `étape ${c!.numero} sur 5 · on attend ${c!.qui === "emilien" ? "Émilien" : "Cloé"}`;
  return (
    <details className="group border-t border-[var(--filet-papier)]">
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        {suite.toutFait ? <Coche /> : <Numero n={c!.numero} ton={suite.retard ? "rouge" : "violet"} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 py-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
          <span className={titreLigne}>Après la séance {p.numero}</span>
          <span className={meta}>{droite}</span>
        </span>
        {suite.retard ? <EnRetard /> : null}
        <span className={`${meta} transition-transform group-open:rotate-180`} aria-hidden="true">▾</span>
      </summary>
      <div className="pb-4">
        <SuiteEntiere {...p} titre={`Après la séance ${p.numero}`} />
      </div>
    </details>
  );
}

// Réduite, pour l'agenda : l'étape ouverte et son action, l'échéance des pratiques. Pas de bouton rouge :
// sur l'agenda il y a une ligne par cliente, le rouge ne dit que le retard.
export function SuiteReduite(p: ProprietesSuite) {
  const { suite } = p;
  if (suite.toutFait) {
    return (
      <div className="flex items-center gap-2.5">
        <Coche />
        <span className={meta}>Après la séance {p.numero} · tout est fait</span>
      </div>
    );
  }
  const e = suite.ouverte!;
  const a = actionReduite(e, p);
  const echeance = suite.etapes.find((x) => x.cle === "pratiques")?.echeance;
  const retard = e.etat === "en_retard";
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <Numero n={e.numero} ton={retard ? "rouge" : "violet"} />
      <span className="font-titre text-[15px] font-semibold text-encre">{NOMS_COURTS[e.cle]}</span>
      {retard ? <EnRetard /> : null}
      {e.cle === "retour" ? <span className={meta}>on attend Émilien</span> : null}
      {echeance && e.cle !== "audio" && e.cle !== "mots" && suite.etapes[3].etat !== "fait" ? <span className={meta}>pratiques avant le {jourCourt(echeance)}</span> : null}
      {a ? (
        <Link href={a.href} className="t-action inline-flex min-h-[44px] items-center text-[14px] text-violet underline underline-offset-[3px]">
          {a.libelle}
        </Link>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// La séance suivante, hors file : toujours visible et modifiable, ne bloque aucune étape.
// ---------------------------------------------------------------------------------------------
export function CarteSeanceSuivante({ suite, aujourdhui, parcoursId }: { suite: EtatSuite; aujourdhui: string; parcoursId?: string }) {
  const { dateSuivante, echeances } = suite;
  const pratiquesFaites = suite.etapes[3].etat === "fait";
  const restant = echeances.pratiques ? ecartJours(aujourdhui, echeances.pratiques) : null;
  const pastille = restant === null || pratiquesFaites ? null : restant < 0 ? "en retard" : restant === 0 ? "aujourd’hui" : restant === 1 ? "demain" : null;
  return (
    <div className="carte-blanche flex flex-col gap-0.5 rounded-[10px] px-4 pb-3.5 pt-3">
      <div className="flex items-center justify-between gap-2.5">
        <span className={titreLigne}>
          Séance {dateSuivante.numero} · {dateSuivante.date ? jourHeureIso(dateSuivante.date) : "date à fixer"}
        </span>
      </div>
      {echeances.pratiques && !pratiquesFaites ? (
        <div className="flex items-center justify-between gap-2.5">
          <span className={meta}>Pratiques à envoyer avant le {jourLong(echeances.pratiques)}</span>
          {pastille ? <EnRetard>{pastille}</EnRetard> : null}
        </div>
      ) : dateSuivante.etat === "en_retard" ? (
        <div className="flex items-center justify-between gap-2.5">
          <span className={meta}>pratiques envoyées, date toujours à fixer</span>
          <EnRetard />
        </div>
      ) : null}
      {parcoursId ? (
        <div className="flex flex-wrap">
          <Depliant classeBouton="inline-flex min-h-[44px] items-center text-[14px] text-violet underline underline-offset-[3px]" libelle={dateSuivante.date ? "Modifier" : "Fixer la date"}>
            <FormAction action={fixerSeanceSuivante} bouton="Enregistrer">
              <input type="hidden" name="parcours_id" value={parcoursId} />
              <input type="hidden" name="numero" value={dateSuivante.numero} />
              <label className="etiquette">
                séance {dateSuivante.numero}, date et heure
                <input type="datetime-local" name="date" defaultValue={dateSuivante.date ? pourInputDateHeure(dateSuivante.date) : ""} className="champ" />
              </label>
            </FormAction>
          </Depliant>
        </div>
      ) : null}
    </div>
  );
}
