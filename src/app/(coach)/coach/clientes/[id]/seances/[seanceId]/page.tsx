import Link from "next/link";
import { ACCEPT_AUDIO } from "@/lib/depot";
import { notFound, redirect } from "next/navigation";
import { PageCoach } from "@/components/coach/base";
import { Barre } from "@/components/coach/Entete";
import { DepotFichier, FormAction, LecteurAudio } from "@/components/coach/interactifs";
import { Liseuse, OuvrirLecture, type TexteLiseuse } from "@/components/coach/Liseuse";
import { MotsStation } from "@/components/coach/MotsStation";
import { ResumeSeance } from "@/components/coach/ResumeSeance";
import { CarteSeanceSuivante, SuiteEntiere } from "@/components/coach/Suite";
import { TexteLecture, TexteOrigine } from "@/components/coach/TexteLecture";
import { VoixCliente } from "@/components/coach/VoixCliente";
import { FilEchanges } from "@/components/coach/FilEchanges";
import { texteRetour, texteStructure } from "@/lib/retour";
import { preparationLisible } from "@/lib/version-seance";
import { creerLettre } from "@/lib/actions/lettres";
import { annulerSeance, audioDepose, marquerEuLieu, relancerTranscription, reporterSeance, enregistrerDate, enregistrerTranscript, modifierSeance, pdfTranscriptDepose } from "@/lib/actions/seances";
import { exigerEquipe } from "@/lib/auth";
import { aConfirmer, avantOuverture, jourComplet, jourEtMois, pourInputDateHeure } from "@/lib/dates";
import { echangesDe, resumesDe, texteSeance } from "@/lib/db/coach";
import { chargerPageSeance } from "@/lib/db/page-seance";
import { jourParis } from "@/lib/suite";
import { extrait, minutesDeLecture, titrePropre } from "@/lib/textes";

export const metadata = { title: "La séance" };

// La page d'une séance côté Cloé (docs/REFONTE-PAR-SEANCE.md, 5.2 ; maquettes refonte-2-seance-cloe).
// « Après la séance » : la suite entière. À côté : la séance suivante, le transcript, « Avant cette séance ».

function Pli({ titre, sous, children, ouvert = false }: { titre: string; sous?: string; children: React.ReactNode; ouvert?: boolean }) {
  return (
    <details className="group border-t border-[var(--filet-papier)]" open={ouvert}>
      <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">{titre}</span>
          {sous ? <span className="text-[14px] text-violet">{sous}</span> : null}
        </span>
        <span aria-hidden className="text-[14px] text-violet transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="flex flex-col gap-3 pb-5">{children}</div>
    </details>
  );
}

function PlusDe({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-[14px] text-violet underline underline-offset-[3px]">{libelle}</summary>
      <div className="flex flex-col gap-2 pt-1">{children}</div>
    </details>
  );
}

function duree(sec: number | null) {
  if (!sec) return "";
  const min = Math.round(sec / 60);
  return min >= 60 ? ` · ${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}` : ` · ${min} min`;
}

export default async function SeanceCoach({ params }: PageProps<"/coach/clientes/[id]/seances/[seanceId]">) {
  const profil = await exigerEquipe();
  const { id, seanceId } = await params;
  if (profil.role === "relecteur") redirect(`/emilien/seances/${seanceId}`);
  const maintenant = new Date();
  const d = await chargerPageSeance(seanceId, maintenant);
  if (!d || d.cliente.id !== id) notFound();
  const { seance, cliente, parcours, transcription, retours, audio, pdf, suite, envoyee, brouillon, suivante, ecrits, preparation } = d;
  const p = cliente.prenom;
  const aujourdhui = jourParis(maintenant);
  const faite = seance.statut === "faite";
  const annulee = seance.statut === "annulee";
  const passee = aConfirmer(seance);
  const vecue = faite || passee;
  const enCours = transcription?.statut === "en_cours" || transcription?.statut === "en_attente";
  const texte = texteSeance(seance);
  const enErreur = transcription?.statut === "erreur" && !texte && !pdf;
  const ecritsRetour = retours.filter((r) => r.contenu.trim());
  const [echanges, resumes] = await Promise.all([echangesDe([seance.id]).then((e) => e.filter((x) => !x.pratique_id)), resumesDe([seance.id])]);
  const resume = resumes.get(seance.id) ?? null;
  const dateReelle = (x: string | null) => (x && !avantOuverture(x) ? jourEtMois(x) : null);

  // Les textes de la séance, dans la liseuse.
  const textes: TexteLiseuse[] = [];
  ecritsRetour.forEach((r, i) => {
    const t = texteRetour(r);
    textes.push({
      cle: `emilien-${i}`,
      source: "retour",
      onglet: "Retour d’Émilien",
      annonce: "le retour d’Émilien",
      titre: `Séance ${seance.numero} de ${p}`,
      meta: ["Émilien", dateReelle(r.envoye_at), `${minutesDeLecture(t)} min de lecture`].filter(Boolean).join(" · "),
      contenu: (
        <>
          <TexteLecture>{t}</TexteLecture>
          {r.contenu_lisible ? <TexteOrigine texte={r.contenu} /> : null}
        </>
      ),
    });
  });
  if (texte) textes.push({ cle: "transcript", source: "transcript", onglet: "Transcript", annonce: "le transcript", titre: `Séance ${seance.numero} de ${p}`, meta: `Le transcript · ${minutesDeLecture(texte)} min de lecture`, contenu: <TexteLecture>{texteStructure(texte)}</TexteLecture> });
  if (envoyee) {
    const l = envoyee.contenu || envoyee.intro;
    textes.push({ cle: "lettre", source: "lettre", onglet: "Pratiques", annonce: "les pratiques", titre: titrePropre(envoyee.titre), meta: [dateReelle(envoyee.publiee_at) ? `envoyées le ${dateReelle(envoyee.publiee_at)}` : null, `${minutesDeLecture(l)} min de lecture`].filter(Boolean).join(" · "), contenu: <TexteLecture>{l}</TexteLecture> });
  }
  if (preparation?.contenu.trim()) textes.push({ cle: "prepa", onglet: "Ma préparation", annonce: "ta préparation", titre: `Ma préparation, séance ${seance.numero}`, meta: "toi seule", contenu: <TexteLecture>{preparationLisible(preparation.contenu)}</TexteLecture> });

  const deposerAudio = <DepotFichier genre="audio" cible={seance.id} accept={ACCEPT_AUDIO} titre="Déposer l’audio" aide="glisser ici, ou choisir un fichier depuis le téléphone" apres={audioDepose.bind(null, seance.id)} />;
  const etatTranscript = enCours ? "transcription en cours, reviens dans quelques minutes" : enErreur ? "la transcription n’a pas abouti" : null;

  const transcriptionALancer = audio && !texte && !pdf ? { seanceId: seance.id, etat: enCours ? ("en_cours" as const) : enErreur ? ("erreur" as const) : ("a_lancer" as const) } : null;
  const motsStation = <MotsStation id={seance.id} valides={seance.mots_cles} station={seance.station_validee} proposes={seance.mots_proposes} stationProposee={seance.station_proposee} prenom={p} />;
  // Ce qui se déplie sous chaque étape de la suite.
  const details = {
    audio: (
      <div className="flex flex-col gap-2.5">
        {audio ? <LecteurAudio src={audio} dureeConnue={seance.audio_duree_sec} /> : null}
        {etatTranscript ? <p className={`m-0 text-[14px] ${enErreur ? "text-rouge" : "text-violet"}`}>{etatTranscript}</p> : null}
        {/* Tant que les mots sont à poser, le bouton est sur l'étape 2, ouverte juste en dessous. */}
        {audio && !texte && !pdf && !enCours && seance.mots_cles.length ? (
          <FormAction action={relancerTranscription} bouton={enErreur ? "Relancer la transcription" : "Lancer la transcription"}>
            <input type="hidden" name="id" value={seance.id} />
          </FormAction>
        ) : null}
        {audio ? <PlusDe libelle="remplacer l’audio">{deposerAudio}</PlusDe> : deposerAudio}
        {!faite ? (
          <FormAction action={marquerEuLieu} bouton="Elle a eu lieu, sans audio" discret>
            <input type="hidden" name="id" value={seance.id} />
          </FormAction>
        ) : null}
      </div>
    ),
    // Sans transcript, le geste est de le lancer ; poser les mots à la main reste possible, replié.
    mots: !faite ? null : transcriptionALancer && !seance.mots_cles.length ? <PlusDe libelle="poser les mots à la main">{motsStation}</PlusDe> : motsStation,
    retour: ecritsRetour.length ? (
      <div className="flex flex-col gap-2">
        {ecritsRetour.map((r, i) => (
          <div key={r.id} className="flex flex-col gap-1">
            <p className="m-0 text-[16px] leading-[1.6]">{r.phrase_cle?.trim() || extrait(texteRetour(r), 240)}</p>
            <OuvrirLecture cle={`emilien-${i}`} className="self-start text-violet">
              Lire le retour en entier · {minutesDeLecture(texteRetour(r))} min →
            </OuvrirLecture>
          </div>
        ))}
      </div>
    ) : null,
    pratiques: envoyee ? (
      <div className="flex flex-wrap gap-x-5">
        <OuvrirLecture cle="lettre" className="text-violet">
          Lire les pratiques →
        </OuvrirLecture>
        <Link href={`/coach/clientes/${id}/seances/${seance.id}/pratiques`} className="inline-flex min-h-[44px] items-center text-[14px] text-violet underline underline-offset-[3px]">
          Ajouter une ressource ou corriger
        </Link>
      </div>
    ) : brouillon ? null : (
      <form action={creerLettre}>
        <input type="hidden" name="parcours_id" value={parcours.id} />
        <input type="hidden" name="cliente_id" value={id} />
        <input type="hidden" name="seance_id" value={seance.id} />
        <button type="submit" className="bouton-rouge inline-flex min-h-[48px] items-center">
          Écrire les pratiques
        </button>
      </form>
    ),
  };

  const carteSuivante = vecue && !annulee ? <CarteSeanceSuivante suite={suite} aujourdhui={aujourdhui} parcoursId={parcours.id} /> : null;

  const plis = (
    <div className="flex flex-col border-b border-[var(--filet-papier)]">
      {vecue ? (
        <Pli titre="Transcript" sous={texte ? `${minutesDeLecture(texte)} min de lecture` : etatTranscript ?? "pas encore de transcript"}>
          <ResumeSeance seanceId={seance.id} resume={resume?.resume ?? null} propose={resume?.resume_propose ?? null} estCoach />
          {texte ? (
            <>
              <p className="m-0 text-[16px] leading-[1.6]">{extrait(texteStructure(texte), 240)}</p>
              <OuvrirLecture cle="transcript" className="self-start text-violet">
                Lire le transcript · {minutesDeLecture(texte)} min →
              </OuvrirLecture>
            </>
          ) : null}
          {pdf ? (
            <a href={pdf} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center self-start text-[14px] text-violet underline underline-offset-[3px]">
              Lire le PDF
            </a>
          ) : null}
          <PlusDe libelle={texte ? "corriger" : "coller le texte"}>
            <FormAction action={enregistrerTranscript} bouton="Enregistrer">
              <input type="hidden" name="id" value={seance.id} />
              <textarea name="transcript" aria-label="Le transcript" defaultValue={seance.transcript_formate ?? ""} className="champ-zone min-h-[200px]" />
            </FormAction>
          </PlusDe>
          <PlusDe libelle={pdf ? "remplacer le PDF" : "déposer un PDF"}>
            <DepotFichier genre="pdf" cible={seance.id} accept="application/pdf" titre="Déposer le PDF" aide="le document du transcript" apres={pdfTranscriptDepose.bind(null, seance.id)} />
          </PlusDe>
        </Pli>
      ) : null}
      <Pli titre="Avant cette séance" sous="ma préparation, ce qu’elle avait écrit">
        <div className="flex flex-col gap-1">
          <h3 className="m-0 font-titre text-[15px] font-semibold text-violet">Ma préparation</h3>
          {preparation?.contenu.trim() ? (
            <>
              <p className="m-0 text-[15px] leading-[1.55]">{extrait(preparationLisible(preparation.contenu), 200)}</p>
              <OuvrirLecture cle="prepa" className="self-start text-violet">
                Lire en entier →
              </OuvrirLecture>
            </>
          ) : (
            <p className="m-0 text-[14px] text-violet">rien d’écrit</p>
          )}
        </div>
        <div className="flex flex-col gap-2.5 pt-2">
          <h3 className="m-0 font-titre text-[15px] font-semibold text-violet">Ce qu’elle avait écrit</h3>
          {ecrits.length ? ecrits.map((e) => <VoixCliente key={e.id} prenom={p} date={avantOuverture(e.created_at) ? null : jourEtMois(e.created_at)} texte={e.contenu} aAborder={e.pour_prochaine_seance} compact />) : <p className="m-0 text-[14px] text-violet">rien</p>}
        </div>
      </Pli>
      {vecue ? (
        <Pli titre="Avec Émilien, sur cette séance" sous={echanges.length ? `${echanges.length} message${echanges.length > 1 ? "s" : ""}` : "aucun message"}>
          <FilEchanges seanceId={seance.id} messages={echanges} invite="Un mot pour Émilien…" />
        </Pli>
      ) : null}
    </div>
  );

  // Les gestes rares : changer la date, dire qu'elle n'a pas eu lieu.
  const rares = (
    <div className="flex flex-wrap items-start gap-x-5">
      <PlusDe libelle={seance.date ? "modifier la date" : "ajouter la date"}>
        <FormAction action={seance.date ? modifierSeance : enregistrerDate} bouton="Enregistrer">
          <input type="hidden" name="id" value={seance.id} />
          <label className="etiquette">
            date et heure
            <input type="datetime-local" name="date" defaultValue={pourInputDateHeure(seance.date)} className="champ" />
          </label>
        </FormAction>
      </PlusDe>
      {!faite || (!audio && !texte) ? (
        <PlusDe libelle={annulee ? "la reporter" : "Elle n’a pas eu lieu"}>
          <FormAction action={reporterSeance} bouton="Reporter">
            <input type="hidden" name="id" value={seance.id} />
            <label className="etiquette">
              nouvelle date et heure
              <input type="datetime-local" name="date" className="champ" />
            </label>
          </FormAction>
          {!annulee ? (
            <FormAction action={annulerSeance} bouton="Annuler la séance" discret>
              <input type="hidden" name="id" value={seance.id} />
            </FormAction>
          ) : null}
          <p className="m-0 text-[14px] text-violet">Personne n’est prévenu : ni {p}, ni Émilien.</p>
        </PlusDe>
      ) : null}
    </div>
  );

  return (
    <PageCoach>
      <Barre retour={{ href: `/coach/clientes/${id}`, libelle: p }} cliente={p} />
      <Liseuse textes={textes} epingle={{ parcoursId: parcours.id, seanceId: null }}>
        <div className="mx-auto w-full max-w-[1200px] px-[22px] pb-16 lg:px-20">
          <header className="flex flex-col gap-1 pt-6 lg:pt-10">
            <h1 className="m-0 font-titre text-[52px] font-semibold leading-[0.9] tracking-[-0.03em] text-violet lg:text-[64px]">Séance {seance.numero}</h1>
            <p className="m-0 text-[15px] text-violet">
              {seance.date ? jourComplet(seance.date) : "sans date"}
              {duree(seance.audio_duree_sec)}
              {annulee ? " · annulée" : ""}
            </p>
            {rares}
          </header>

          {vecue && !annulee ? (
            <div className="flex flex-col gap-7 pt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-[60px] lg:pt-8">
              <div className="flex flex-col gap-7">
                <div className="lg:hidden">{carteSuivante}</div>
                <SuiteEntiere
                  suite={suite}
                  numero={seance.numero}
                  prenom={p}
                  aujourdhui={aujourdhui}
                  mots={{ valides: seance.mots_cles, proposes: seance.mots_proposes }}
                  transcription={transcriptionALancer}
                  serieId={envoyee?.id ?? null}
                  // Audio et trois mots : le geste est dans la carte ouverte (dépôt, validation), pas de lien en plus.
                  liens={{
                    ...(!envoyee ? { pratiques: `/coach/clientes/${id}/seances/${seance.id}/pratiques` } : {}),
                    ...(suivante ? { preparer: `/coach/clientes/${id}/seances/${suivante.id}/preparer` } : {}),
                  }}
                  details={details}
                />
              </div>
              <aside className="flex flex-col gap-5">
                <div className="hidden lg:block">
                  <p className="m-0 pb-2.5 font-titre text-[12px] font-semibold uppercase tracking-[0.09em] text-violet">La suite</p>
                  {carteSuivante}
                </div>
                {plis}
              </aside>
            </div>
          ) : (
            // Une séance à venir, ou annulée : pas de suite, sa préparation.
            <div className="flex flex-col gap-6 pt-6 lg:max-w-[640px]">
              {!annulee ? (
                <Link href={`/coach/clientes/${id}/seances/${seance.id}/preparer`} className="bouton-rouge inline-flex min-h-[48px] items-center self-start">
                  Préparer la séance {seance.numero}
                </Link>
              ) : null}
              {plis}
            </div>
          )}
        </div>
      </Liseuse>
    </PageCoach>
  );
}
