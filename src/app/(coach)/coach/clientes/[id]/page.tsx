import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Marque, PageCoach } from "@/components/coach/base";
import { Barre } from "@/components/coach/Entete";
import { EnvoiLienAcces } from "@/components/coach/EnvoiLienAcces";
import { Depliant, DepotFichier, FormAction } from "@/components/coach/interactifs";
import { CarteSeanceSuivante, EnRetard, SuiteEntiere, SuiteLigne } from "@/components/coach/Suite";
import { NoteParcours } from "@/components/coach/VueEquipe";
import { VoixCliente } from "@/components/coach/VoixCliente";
import { TraceChemin } from "@/components/espace/TraceChemin";
import { choisirCouverture, couvertureDeposee, modifierDateDebut, modifierFiche, modifierIntention, noteEmilienDeposee, relierDrive } from "@/lib/actions/clientes";
import { BANQUE_COUVERTURES, urlCouverture } from "@/lib/couvertures";
import { partagerRessource } from "@/lib/actions/ressources";
import { enregistrerChemin } from "@/lib/actions/seances";
import { fixerSeanceSuivante } from "@/lib/actions/suite";
import { exigerEquipe } from "@/lib/auth";
import { debutDuParcours } from "@/lib/chemin";
import { avantOuverture, jourEtMois, jourEtMoisCourt, moisAnnee, pourInputDateHeure } from "@/lib/dates";
import { cartesRessources, meteoDuJour } from "@/lib/db/cliente";
import { chargerVueEquipe, filDe, motsRecurrents, parcoursCliente, texteSeance } from "@/lib/db/coach";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { ecartJours, ecritsAvant, entreeSuite, etatCliente, jourParis, ligneSuite, suiteDeSeance, type Suite } from "@/lib/suite";
import type { JournalEntree, Seance } from "@/lib/supabase/types";
import { texteRetour } from "@/lib/retour";
import { extrait, minutesDeLecture, titrePropre } from "@/lib/textes";

export const metadata = { title: "Fiche" };

// La fiche d'une cliente (docs/REFONTE-PAR-SEANCE.md, 5.3 ; maquettes refonte-3-fiche).
// Trois onglets : Maintenant (l'intervalle en cours), Avant (les séances passées), Elle (coordonnées, notes, stations).
// Un seul bouton rouge : l'étape en cours.

type Onglet = "maintenant" | "avant" | "elle";
const ONGLETS: { cle: Onglet; libelle: string }[] = [
  { cle: "maintenant", libelle: "Maintenant" },
  { cle: "avant", libelle: "Avant" },
  { cle: "elle", libelle: "Elle" },
];
const SUIVI = { a_voir: "à découvrir", commence: "commencé", termine: "terminé" } as const;
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "Europe/Paris" });
const jourLong = (d: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(d));
const heure = (d: string) => fmt({ hour: "numeric", minute: "2-digit" }).format(new Date(d)).replace(":", "h"); // « 18h30 »
const jourCourtJour = (jour: string) => fmt({ day: "numeric", month: "short" }).format(new Date(`${jour}T12:00:00Z`));
const surtitre = "font-titre text-[12px] font-semibold uppercase tracking-[0.09em] text-violet";
const ligneFine = "border-t border-[var(--filet-papier)]";

function Pli({ titre, sous, children }: { titre: string; sous?: string; children: React.ReactNode }) {
  return (
    <details className={`group ${ligneFine}`}>
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">{titre}</span>
          {sous ? <span className="text-[14px] text-violet">{sous}</span> : null}
        </span>
        <span aria-hidden className="text-[14px] text-violet transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="flex flex-col gap-3 pb-5">{children}</div>
    </details>
  );
}

// La frise entre la dernière séance et la prochaine : aujourd'hui, et l'échéance des pratiques.
function Frise({ de, a, numeroDe, numeroA, aujourdhui, echeance, pratiquesFaites }: { de: string; a: string; numeroDe: number; numeroA: number; aujourdhui: string; echeance: string | null; pratiquesFaites: boolean }) {
  const jDe = jourParis(de);
  const jA = jourParis(a);
  const total = Math.max(1, ecartJours(jDe, jA));
  const pos = (j: string) => Math.min(100, Math.max(0, (ecartJours(jDe, j) / total) * 100));
  const ici = pos(aujourdhui);
  const reste = echeance && !pratiquesFaites ? ecartJours(aujourdhui, echeance) : null;
  const libelle = reste === null ? null : reste < 0 ? "pratiques en retard" : reste === 0 ? "pratiques à envoyer aujourd’hui" : reste === 1 ? "pratiques à envoyer demain" : `pratiques à envoyer avant le ${jourCourtJour(echeance!)}`;
  const proche = reste !== null && reste <= 1;
  return (
    <div className="flex flex-col gap-2" aria-label={`De la séance ${numeroDe} à la séance ${numeroA}`}>
      <div className="relative h-4">
        <span className="absolute inset-x-0 top-[7px] h-[1.5px] bg-violet/35" />
        <span className="absolute left-0 top-[7px] h-[1.5px] bg-violet" style={{ width: `${ici}%` }} />
        <span className="absolute left-0 top-px size-3.5 rounded-full bg-violet" />
        {echeance && !pratiquesFaites ? <span title="échéance des pratiques" className="absolute top-[3px] h-2.5 w-[2px] bg-violet" style={{ left: `calc(${pos(echeance)}% - 1px)` }} /> : null}
        <span className="absolute top-px size-3.5 rounded-full border-2 border-papier bg-rouge" style={{ left: `calc(${ici}% - 7px)` }} />
        <span className="absolute right-0 top-px size-3.5 rounded-full border-[1.5px] border-violet bg-papier" />
      </div>
      <div className="flex items-start justify-between gap-2 text-[14px] text-violet">
        <span>
          séance {numeroDe}
          <br />
          {jourCourtJour(jDe)}
        </span>
        <span className={`text-center ${proche ? "text-rouge" : ""}`}>
          aujourd’hui
          {libelle ? (
            <>
              <br />
              {libelle}
            </>
          ) : null}
        </span>
        <span className="text-right">
          séance {numeroA}
          <br />
          {jourCourtJour(jA)}
        </span>
      </div>
    </div>
  );
}

export default async function Fiche({ params, searchParams }: PageProps<"/coach/clientes/[id]">) {
  const moi = await exigerEquipe();
  const estCoach = moi.role === "coach";
  const { id } = await params;
  const brut = (await searchParams).onglet;
  const onglet: Onglet = brut === "avant" || brut === "elle" ? brut : "maintenant";
  const maintenant = new Date();
  const aujourdhui = jourParis(maintenant);

  const supabase = await createClient();
  const annexes = parcoursCliente(id).then((pc) =>
    Promise.all([
      pc ? cartesRessources(pc.id, id) : Promise.resolve([] as Awaited<ReturnType<typeof cartesRessources>>),
      filDe(id, "", pc?.id ?? null),
      pc ? supabase.from("pratiques_series").select("id, seance_id, publiee_at").eq("parcours_id", pc.id).returns<{ id: string; seance_id: string | null; publiee_at: string | null }[]>() : Promise.resolve({ data: [] }),
      supabase.from("journal").select("*").eq("cliente_id", id).order("created_at", { ascending: false }).returns<JournalEntree[]>(),
    ]),
  );
  const [d, { etats, meteo, traces }, [cartes, filBrut, { data: seriesIds }, { data: journal }]] = await Promise.all([chargerVueEquipe(id, moi), meteoDuJour(id), annexes]);
  if (!d) notFound();
  const { profil, parcours, seances, objets, note, notes, bibliotheque, aEcrit } = d;
  const p = profil.prenom;
  const parNumero = [...seances].reverse();
  const lienSeance = (s: Seance) => (estCoach ? `/coach/clientes/${id}/seances/${s.id}` : `/emilien/seances/${s.id}`);
  const lienPreparer = (s: { id: string }) => `/coach/clientes/${id}/seances/${s.id}/preparer`;

  // L'état de l'intervalle en cours : le même calcul que celui de la cliente.
  const etat = etatCliente(parNumero, seriesIds ?? [], maintenant, "equipe");
  const derniere = etat.derniere ? parNumero.find((s) => s.id === etat.derniere!.id)! : null;
  const prochaine = etat.prochaine ? (parNumero.find((s) => s.numero === etat.prochaine!.numero && s.statut !== "annulee") ?? null) : null;
  const suiteDe = (s: Seance): Suite => {
    const o = objets.get(s.id)!;
    return suiteDeSeance(entreeSuite(s, parNumero, o.retours[0]?.envoye_at ?? null, o.lettre ?? o.brouillon), maintenant);
  };
  const suite = derniere ? suiteDe(derniere) : null;
  const od = derniere ? objets.get(derniere.id)! : null;
  const etapesFaites = (s: Suite, ...cles: string[]) => cles.every((c) => s.etapes.find((e) => e.cle === c)?.etat === "fait");
  // Les pratiques sont envoyées et elle est prévenue : l'action principale devient « Préparer la séance N+1 ».
  const aPreparer = Boolean(suite && etapesFaites(suite, "pratiques", "prevenir") && prochaine && estCoach);
  const adresseGoogle = estCoach && onglet === "elle" ? ((((await createServiceClient().auth.admin.getUserById(id)).data.user?.identities ?? []).find((i) => i.provider === "google")?.identity_data?.email as string | undefined) ?? null) : null;

  // ---- En-tête violet : prénom, prochaine séance, « Voir comme elle », trois onglets.
  const ligneProchaine = prochaine?.date ? `Séance ${prochaine.numero} · ${jourLong(prochaine.date)} à ${heure(prochaine.date)}${etat.sousTitre ? ` · ${etat.sousTitre}` : ""}` : `Séance ${etat.prochaine?.numero ?? 1} · date à fixer`;
  const entete = (
    <div className="bg-violet px-[22px] pb-5 pt-1.5 text-creme lg:px-20 lg:pb-[30px] lg:pt-[22px]">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-end justify-between gap-2.5 lg:justify-start lg:gap-4">
            <h1 className="m-0 font-titre text-[48px] font-semibold leading-[0.9] tracking-[-0.03em] text-creme lg:text-[92px] lg:leading-[0.86]">{p}</h1>
            {aEcrit ? <Marque className="lg:mb-2">a écrit · {jourEtMoisCourt(aEcrit)}</Marque> : null}
          </div>
          <p className="m-0 text-[15px] lg:text-[16px]">{ligneProchaine}</p>
        </div>
        <div className="flex flex-col gap-3 lg:items-end">
          <div className="flex flex-wrap items-center gap-x-5">
            <Link href={`/coach/clientes/${id}/espace`} className="inline-flex min-h-[44px] items-center text-[14px] text-rose underline underline-offset-[3px]">
              Voir comme elle
            </Link>
            {!estCoach && derniere && !od?.monRetour?.envoye_at && !avantOuverture(derniere.date) ? (
              <Link href={`/emilien/seances/${derniere.id}`} className="pilule pilule-rouge min-h-[44px]">
                Écrire mon retour · séance {derniere.numero}
              </Link>
            ) : null}
          </div>
          <nav aria-label="Onglets de la fiche" className="flex overflow-hidden rounded-full border border-creme/50 lg:w-[420px]">
            {ONGLETS.map((o) => (
              <Link key={o.cle} href={o.cle === "maintenant" ? `/coach/clientes/${id}` : `/coach/clientes/${id}?onglet=${o.cle}`} aria-current={onglet === o.cle ? "page" : undefined} className={`flex min-h-[44px] flex-1 items-center justify-center pb-[11px] pt-[13px] font-titre text-[15px] font-semibold ${onglet === o.cle ? "bg-creme text-violet" : "text-creme"}`}>
                {o.libelle}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );

  // ---- Maintenant : l'intervalle en cours, entièrement déplié.
  const maintenantVue = () => {
    if (!derniere || !suite || !od) {
      return (
        <div className="flex flex-col gap-5">
          <p className="m-0 text-[16px] text-encre">Avant la séance 1.</p>
          {prochaine && estCoach ? (
            <Link href={lienPreparer(prochaine)} className="bouton-rouge inline-flex min-h-[48px] items-center self-start">
              Préparer la séance {prochaine.numero}
            </Link>
          ) : null}
          {!prochaine?.date && parcours && estCoach ? (
            <div className="flex flex-wrap">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle={`Fixer la date de la séance ${etat.prochaine?.numero ?? 1}`}>
                <FormAction action={fixerSeanceSuivante} bouton="Enregistrer">
                  <input type="hidden" name="parcours_id" value={parcours.id} />
                  <input type="hidden" name="numero" value={etat.prochaine?.numero ?? 1} />
                  <label className="etiquette">
                    date et heure
                    <input type="datetime-local" name="date" className="champ" />
                  </label>
                </FormAction>
              </Depliant>
            </div>
          ) : null}
        </div>
      );
    }
    const ecrits = etat.prochaine ? ecritsAvant(etat.prochaine.numero, parNumero, seriesIds ?? [], [...(journal ?? [])].reverse()).reverse() : [];
    // Ce qu'elle avait écrit pour la séance qui vient d'avoir lieu : reste sous les yeux tant que son suivi n'est pas fini
    // (sinon, dès l'heure de la séance passée, ses écrits quittaient la fiche alors qu'on en a besoin pour la suite).
    const ecritsPourDerniere = suite.toutFait ? [] : ecritsAvant(derniere.numero, parNumero, seriesIds ?? [], [...(journal ?? [])].reverse()).reverse();
    const listeEcrits = (liste: typeof ecrits, marquerNouveaux: boolean) => (
      <>
        {liste.slice(0, 2).map((e) => (
          <VoixCliente key={e.id} prenom={p} date={avantOuverture(e.created_at) ? null : jourEtMois(e.created_at)} texte={e.contenu} aAborder={e.pour_prochaine_seance} nouveau={marquerNouveaux && estCoach && e.vu_par_coach_at === null} compact />
        ))}
        {liste.length > 2 ? (
          <details className="group flex flex-col">
            <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center text-[14px] text-violet underline underline-offset-[3px] group-open:hidden">Tout lire</summary>
            <div className="flex flex-col gap-2.5">
              {liste.slice(2).map((e) => (
                <VoixCliente key={e.id} prenom={p} date={avantOuverture(e.created_at) ? null : jourEtMois(e.created_at)} texte={e.contenu} aAborder={e.pour_prochaine_seance} compact />
              ))}
            </div>
          </details>
        ) : null}
      </>
    );
    const prepa = prochaine ? objets.get(prochaine.id)?.preparation : null;
    const envoyee = od.lettre;
    const liens = estCoach
      ? {
          audio: `${lienSeance(derniere)}`,
          mots: `${lienSeance(derniere)}`,
          prevenir: `${lienSeance(derniere)}`,
          ...(!envoyee ? { pratiques: `${lienSeance(derniere)}/pratiques` } : {}),
          ...(prochaine ? { preparer: lienPreparer(prochaine) } : {}),
        }
      : {};
    // L'audio est déposé, sans transcript : la fiche propose de lancer la transcription.
    const sansTranscript = Boolean(derniere.audio_path) && !texteSeance(derniere) && !derniere.transcript_pdf_path;
    const transcription = sansTranscript ? { seanceId: derniere.id, etat: od.enCours ? ("en_cours" as const) : od.transcriptionEnErreur ? ("erreur" as const) : ("a_lancer" as const) } : null;
    // Le retour d'Émilien se déplie sur la fiche : sa phrase clé ou son début, et un lien qui l'ouvre en grand sur la page séance.
    const retoursEcrits = od.retours.filter((r) => r.contenu.trim());
    const details = retoursEcrits.length
      ? {
          retour: (
            <div className="flex flex-col gap-2">
              {retoursEcrits.map((r, i) => (
                <div key={r.id} className="flex flex-col gap-1">
                  <p className="m-0 text-[16px] leading-[1.6] text-encre">{r.phrase_cle?.trim() || extrait(texteRetour(r), 240)}</p>
                  <Link href={`${lienSeance(derniere)}#lire-emilien-${i}`} className="aller self-start text-violet">
                    Lire le retour en entier · {minutesDeLecture(texteRetour(r))} min →
                  </Link>
                </div>
              ))}
            </div>
          ),
        }
      : undefined;
    const proprietes = { suite, transcription, details, numero: derniere.numero, prenom: p, aujourdhui, liens, lectureSeule: !estCoach, serieId: envoyee?.id ?? null, mots: { valides: derniere.mots_cles, proposes: derniere.mots_proposes } };
    return (
      <div className="flex flex-col gap-[26px]">
        {derniere.date && prochaine?.date ? (
          <div className="flex flex-col gap-1">
            <Frise de={derniere.date} a={prochaine.date} numeroDe={derniere.numero} numeroA={prochaine.numero} aujourdhui={aujourdhui} echeance={suite.echeances.pratiques} pratiquesFaites={etapesFaites(suite, "pratiques")} />
            {/* La date et l'heure de la prochaine séance restent modifiables une fois fixées. Personne n'est prévenu. */}
            {estCoach && parcours ? (
              <div className="flex flex-wrap items-center gap-x-3">
                <span className="text-[14px] text-violet">
                  Séance {prochaine.numero} : {jourLong(prochaine.date)} à {heure(prochaine.date)}
                </span>
                <Depliant classeBouton="inline-flex min-h-[44px] items-center text-[14px] text-violet underline underline-offset-[3px]" libelle="Modifier la date ou l’heure">
                  <FormAction action={fixerSeanceSuivante} bouton="Enregistrer">
                    <input type="hidden" name="parcours_id" value={parcours.id} />
                    <input type="hidden" name="numero" value={prochaine.numero} />
                    <label className="etiquette">
                      séance {prochaine.numero}, date et heure
                      <input type="datetime-local" name="date" required defaultValue={pourInputDateHeure(prochaine.date)} className="champ" />
                    </label>
                    <p className="m-0 text-[14px] text-violet/80">Ni email ni notification : c’est toi qui préviens {p}. Son espace affiche la nouvelle date tout de suite.</p>
                  </FormAction>
                </Depliant>
              </div>
            ) : null}
          </div>
        ) : estCoach && parcours ? (
          <CarteSeanceSuivante suite={suite} aujourdhui={aujourdhui} parcoursId={parcours.id} />
        ) : null}

        {aPreparer ? (
          <Link href={lienPreparer(prochaine!)} className="bouton-rouge inline-flex min-h-[48px] items-center self-start">
            Préparer la séance {prochaine!.numero}
          </Link>
        ) : null}

        <div className="flex flex-col">
          {suite.toutFait ? (
            <>
              <SuiteLigne {...proprietes} />
              {envoyee ? (
                <div className={`flex min-h-[52px] items-center gap-3 border-b ${ligneFine}`}>
                  <span className="flex-1 pl-[34px] font-titre text-[17px] font-semibold leading-[1.15] text-encre">Pratiques envoyées{envoyee.publiee_at && !avantOuverture(envoyee.publiee_at) ? ` le ${jourEtMoisCourt(envoyee.publiee_at)}` : ""}</span>
                  <Link href={estCoach ? `${lienSeance(derniere)}/pratiques` : lienSeance(derniere)} className="inline-flex min-h-[44px] items-center text-[14px] text-violet underline underline-offset-[3px]">
                    Voir
                  </Link>
                </div>
              ) : null}
            </>
          ) : (
            <SuiteEntiere {...proprietes} titre={`Après la séance ${derniere.numero}`} />
          )}
        </div>

        <section id="ecrits" className="flex scroll-mt-20 flex-col" aria-labelledby="dici">
          <h2 id="dici" className={`${surtitre} pb-2.5`}>
            D’ici la séance {etat.prochaine?.numero}
          </h2>
          <div className="flex flex-col gap-2.5 pb-4 pt-1">
            <div className="flex items-center justify-between">
              <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">Ce qu’elle a écrit</span>
              {ecrits.length > 2 ? <span className="text-[14px] text-violet">{ecrits.length} textes</span> : null}
            </div>
            {ecrits.length ? (
              listeEcrits(ecrits, true)
            ) : (
              <p className="m-0 text-[14px] text-violet">rien pour l’instant</p>
            )}
          </div>
          {ecritsPourDerniere.length ? (
            <div className={`flex flex-col gap-2.5 pb-4 pt-3 ${ligneFine}`}>
              <div className="flex items-center justify-between">
                <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">Ce qu’elle avait écrit pour la séance {derniere.numero}</span>
                {ecritsPourDerniere.length > 2 ? <span className="text-[14px] text-violet">{ecritsPourDerniere.length} textes</span> : null}
              </div>
              {listeEcrits(ecritsPourDerniere, true)}
            </div>
          ) : null}
          <Link href={`/coach/clientes/${id}/carnet`} className="inline-flex min-h-[44px] items-center self-start font-titre text-[14px] font-semibold text-violet">
            Tout son carnet →
          </Link>
          {estCoach && prochaine ? (
            <Link href={lienPreparer(prochaine)} className={`flex min-h-[56px] items-center gap-3 py-2.5 ${ligneFine}`}>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">Ma préparation</span>
                <span className="text-[14px] text-violet">{prepa?.contenu.trim() ? "écrite" : "rien d’écrit"}</span>
              </span>
              <span className="font-titre text-[14px] font-semibold text-violet">Ouvrir →</span>
            </Link>
          ) : null}
        </section>
      </div>
    );
  };

  // ---- Avant : les séances passées, chacune ouvre sa page. Puis ce qui se lit sur la durée.
  const passees = parNumero.filter((s) => s.statut !== "annulee" && (s.statut === "faite" || (derniere && s.numero <= derniere.numero))).reverse();
  const recurrents = motsRecurrents(seances);
  const fil = filBrut.map((e) => (e.qui ? e : { ...e, qui: p }));
  const avantVue = (
    <div className="flex flex-col">
      {passees.length ? null : <p className="m-0 py-3 text-[15px] text-violet">Aucune séance passée.</p>}
      {passees.map((s) => {
        const su = suiteDe(s);
        return (
          <Link key={s.id} href={lienSeance(s)} className={`flex min-h-[56px] items-center gap-3 py-3 text-encre ${ligneFine}`}>
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span className="font-titre text-[20px] font-semibold leading-[1.1] tracking-[-0.01em] text-violet">
                Séance {s.numero}
                <span className="font-sans text-[14px] font-normal"> · {s.date ? jourEtMoisCourt(s.date) : "sans date"}</span>
              </span>
              {s.mots_cles.length ? (
                <span className="font-italique text-[14px] italic text-violet">{s.mots_cles.join(", ")}</span>
              ) : s.mots_proposes.length ? (
                <span className="text-[14px] text-violet/80">proposés : {s.mots_proposes.join(", ")}</span>
              ) : null}
            </span>
            {su.retard ? <EnRetard /> : null}
            <span className="shrink-0 text-right text-[14px] text-violet">{su.toutFait ? "tout est fait" : s.id === derniere?.id ? "en cours" : ligneSuite(su, s.numero)}</span>
            <span aria-hidden className="font-titre text-[14px] font-semibold text-violet">→</span>
          </Link>
        );
      })}
      <div className="mt-6 flex flex-col border-b border-[var(--filet-papier)]">
        {recurrents.lignes.length ? (
          <Pli titre="Les mots qui reviennent" sous={`${recurrents.lignes.map((l) => l.mot.toLowerCase()).slice(0, 3).join(", ")}…`}>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
              {recurrents.lignes.map((l) => (
                <li key={l.mot} className="flex flex-col gap-1">
                  <span className="font-titre text-[15px] font-semibold text-encre">{l.mot}</span>
                  <span className="flex flex-wrap gap-1" role="img" aria-label={`présent dans ${l.presences.filter(Boolean).length} séances sur ${l.presences.length}`}>
                    {l.presences.map((x, i) => (
                      <span key={i} title={`séance ${recurrents.numeros[i]}`} className={`size-2.5 rounded-full border-[1.5px] border-violet ${x ? "bg-violet" : "opacity-35"}`} />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Pli>
        ) : null}
        {fil.length ? (
          <Pli titre="Le fil" sous={`${fil.length} moments depuis l’ouverture`}>
            <ol className="m-0 flex list-none flex-col p-0">
              {fil.map((e, i) => (
                <li key={i} className="flex gap-3 border-t border-[var(--filet-papier)] py-2 first:border-t-0">
                  <span className="w-[52px] shrink-0 text-[14px] text-violet">{jourEtMoisCourt(e.date)}</span>
                  <span className="text-[14px] leading-[1.5]">
                    <strong className="font-semibold">{e.qui}</strong> {e.quoi}
                  </span>
                </li>
              ))}
            </ol>
          </Pli>
        ) : null}
        {estCoach ? (
          <Link href={`/coach/clientes/${id}/bilan`} className={`flex min-h-[56px] items-center gap-3 py-3 ${ligneFine}`}>
            <span className="flex flex-1 flex-col gap-[3px]">
              <span className="font-titre text-[17px] font-semibold leading-[1.15] text-encre">Bilan de cycle</span>
              <span className="text-[14px] text-violet">mots, pratiques, ce qu’elle a écrit, en PDF</span>
            </span>
            <span className="font-titre text-[14px] font-semibold text-violet">Préparer</span>
          </Link>
        ) : null}
      </div>
    </div>
  );

  // ---- Elle : coordonnées, notes privées, stations, et ce qui la concerne en propre.
  const faites = parNumero.filter((s) => s.statut === "faite");
  const debut = debutDuParcours(parcours?.date_debut, seances);
  const derniereMeteo = meteo ?? traces[0] ?? null;
  const nomDe = (code: string) => etats.find((e) => e.code === code)?.libelle ?? "";
  const elleVue = (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-[60px]">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2" aria-labelledby="coordonnees">
          <h2 id="coordonnees" className={surtitre}>
            Coordonnées
          </h2>
          <p className="m-0 text-[15px]">
            {profil.prenom} {profil.nom}
          </p>
          <p className="m-0 text-[15px]">{profil.email}</p>
          {estCoach ? (
            <>
              <p className="m-0 text-[14px] text-violet">{adresseGoogle ? `Google relié : ${adresseGoogle}` : `Google : pas relié (${p} peut le faire dans « Mon compte »).`}</p>
              <p className="m-0 text-[14px] text-violet">{parcours?.drive_folder_id ? `Dossier Drive : ${parcours.drive_folder_nom ?? parcours.drive_folder_id}` : "Pas encore de dossier Drive relié."}</p>
              <div className="flex flex-wrap items-center gap-x-[18px]">
                <EnvoiLienAcces surPapier email={profil.email} prenom={p} />
                <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Modifier la fiche">
                  <FormAction action={modifierFiche} bouton="Enregistrer">
                    <input type="hidden" name="id" value={id} />
                    <label className="etiquette">
                      prénom
                      <input name="prenom" defaultValue={profil.prenom} className="champ" />
                    </label>
                    <label className="etiquette">
                      nom
                      <input name="nom" defaultValue={profil.nom} className="champ" />
                    </label>
                    <label className="flex min-h-[44px] items-center gap-2 text-[14px] text-violet">
                      <input type="checkbox" name="actif" defaultChecked={profil.actif} /> elle apparaît dans l’agenda
                    </label>
                  </FormAction>
                </Depliant>
                {parcours ? (
                  <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Relier le dossier Drive">
                    <FormAction action={relierDrive} bouton="Enregistrer">
                      <input type="hidden" name="parcours_id" value={parcours.id} />
                      <label className="etiquette">
                        lien ou identifiant du dossier
                        <input name="drive" defaultValue={parcours.drive_folder_id ?? ""} className="champ" />
                      </label>
                      <label className="etiquette">
                        son nom, pour t’y retrouver
                        <input name="drive_nom" defaultValue={parcours.drive_folder_nom ?? ""} className="champ" />
                      </label>
                    </FormAction>
                  </Depliant>
                ) : null}
              </div>
            </>
          ) : null}
          <Link href={`/coach/chercher?cliente=${id}`} className="inline-flex min-h-[44px] items-center self-start text-[14px] text-violet underline underline-offset-[3px]">
            Chercher chez elle
          </Link>
        </section>

        <section className="flex flex-col gap-2" aria-labelledby="notes-privees">
          <h2 id="notes-privees" className={surtitre}>
            Notes privées
          </h2>
          {parcours ? <NoteParcours parcoursId={parcours.id} texte={note?.note_equipe ?? ""} signature={note?.note_equipe.trim() ? `${note.auteur ?? "l’équipe"} · ${jourEtMoisCourt(note.note_equipe_modifiee_at)}` : null} /> : null}
          <details className="group">
            <summary className="cursor-pointer text-[15px] leading-[1.55]">
              <span className="font-titre font-semibold text-violet">Intention.</span> <span className="group-open:hidden">{(parcours?.intention.trim() || "pas encore écrite.").slice(0, 60)}{(parcours?.intention.trim().length ?? 0) > 60 ? "…" : ""}</span>
            </summary>
            <div className="flex flex-col gap-1 pt-1">
              <p className="m-0 text-[15px] leading-[1.55]">{parcours?.intention.trim() || "Pas encore écrite."}</p>
            </div>
          </details>
          {estCoach && parcours ? (
            <div className="flex flex-wrap items-center gap-x-4">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Modifier l’intention">
                <FormAction action={modifierIntention} bouton="Enregistrer">
                  <input type="hidden" name="parcours_id" value={parcours.id} />
                  <textarea name="intention" aria-label="L’intention du parcours" defaultValue={parcours.intention} className="champ-zone min-h-[120px]" />
                </FormAction>
              </Depliant>
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle={parcours.date_debut ? `début : ${moisAnnee(parcours.date_debut)}` : "date de début"}>
                <FormAction action={modifierDateDebut} bouton="Enregistrer" className="flex-row items-end">
                  <input type="hidden" name="parcours_id" value={parcours.id} />
                  <label className="etiquette min-w-0 flex-1">
                    début du parcours
                    <input type="date" name="date_debut" defaultValue={parcours.date_debut ?? ""} className="champ" />
                  </label>
                </FormAction>
              </Depliant>
            </div>
          ) : null}
          <p className="m-0 text-[14px]">
            Météo :{" "}
            {derniereMeteo ? (
              <>
                <span className="font-titre font-semibold text-violet">{nomDe(derniereMeteo.etat_code)}</span> <span className="text-violet">· {meteo ? "aujourd’hui" : jourEtMoisCourt(derniereMeteo.date)}</span>
              </>
            ) : (
              <span className="text-violet">pas encore</span>
            )}
          </p>
        </section>

        <section className="flex flex-col gap-2" aria-labelledby="couverture">
          <h2 id="couverture" className={surtitre}>
            Couverture
          </h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urlCouverture(parcours?.couverture_path ?? null)} alt="La couverture de son espace" className="h-[120px] w-full rounded-[6px] object-cover" />
          {estCoach && parcours ? (
            <div className="flex flex-wrap items-center">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Changer la couverture">
                <FormAction action={choisirCouverture} bouton="Choisir cette image">
                  <input type="hidden" name="parcours_id" value={parcours.id} />
                  <div className="grid grid-cols-3 gap-2">
                    {BANQUE_COUVERTURES.map((c) => (
                      <label key={c.chemin} className="choix-image">
                        <input type="radio" name="couverture" value={c.chemin} defaultChecked={c.chemin === parcours.couverture_path} aria-label={c.nom} className="sr-only" />
                        <Image src={c.chemin} alt="" width={120} height={72} unoptimized className="h-[72px] w-full object-cover" />
                      </label>
                    ))}
                  </div>
                </FormAction>
                <DepotFichier genre="couverture" cible={parcours.id} accept="image/jpeg,image/png,image/webp" titre="Déposer une image" aide="une photo à toi, en grand format" apres={couvertureDeposee.bind(null, parcours.id)} />
              </Depliant>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-2" aria-labelledby="stations">
          <h2 id="stations" className={surtitre}>
            Stations
          </h2>
          <p className="m-0 text-[14px] text-violet">Le chemin qu’elle voit sur la photo de son espace.</p>
          <TraceChemin bande debut={debut} stations={faites.map((s) => ({ id: s.id, nom: s.station_validee ?? s.mots_cles[0] ?? null }))} graine={parcours?.id ?? id} />
          {estCoach && faites.length ? (
            <div className="flex flex-wrap items-center">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Modifier le chemin">
                <FormAction action={enregistrerChemin} bouton="Enregistrer">
                  {faites.map((s) => (
                    <label key={s.id} className="etiquette">
                      séance {s.numero}
                      <input name={`station_${s.id}`} defaultValue={s.station_validee ?? ""} placeholder={s.station_proposee ? `proposée : ${s.station_proposee}` : "le nom de cette station"} className="champ" />
                    </label>
                  ))}
                </FormAction>
              </Depliant>
            </div>
          ) : null}
        </section>
      </div>

      <div className="flex flex-col border-b border-[var(--filet-papier)]">
        <Pli titre="Ses ressources" sous={cartes.length ? `${cartes.length} partagée${cartes.length > 1 ? "s" : ""}` : "aucune partagée"}>
          {estCoach && parcours ? (
            <div className="flex flex-wrap items-center">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Partager une ressource">
                <FormAction action={partagerRessource} bouton="Partager">
                  <input type="hidden" name="parcours_id" value={parcours.id} />
                  <label className="etiquette">
                    dans la bibliothèque
                    <select name="ressource_id" className="champ">
                      {bibliotheque.map((r) => (
                        <option key={r.id} value={r.id}>
                          {titrePropre(r.titre)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="etiquette">
                    ton mot, pourquoi pour elle
                    <textarea name="pourquoi" className="champ-zone min-h-[90px]" />
                  </label>
                </FormAction>
              </Depliant>
            </div>
          ) : null}
          {cartes.map(({ a, r, statut }) => (
            <div key={a.id} className="flex items-center gap-3">
              {r.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.image_url} alt="" className={`size-11 shrink-0 rounded-[4px] object-cover ${statut === "a_voir" ? "opacity-45" : ""}`} />
              ) : (
                <span aria-hidden className="size-11 shrink-0 rounded-[4px] bg-beige" />
              )}
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="break-words font-titre text-[15px] font-semibold leading-[1.15]">{titrePropre(r.titre)}</span>
                <span className="text-[14px] text-violet">{[SUIVI[statut], a.seance_id ? `séance ${parNumero.find((s) => s.id === a.seance_id)?.numero ?? ""}` : null].filter(Boolean).join(" · ")}</span>
              </span>
            </div>
          ))}
        </Pli>
        <Pli titre="Essais d’Émilien" sous={notes.length ? `${notes.length} essai${notes.length > 1 ? "s" : ""}` : "aucun"}>
          {notes.map((n) => (
            <div key={n.id} className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-titre text-[16px] font-semibold leading-[1.1]">{n.titre}</span>
                <span className="text-[14px] text-violet">déposé le {jourEtMois(n.deposee_at)}</span>
              </span>
              {n.lien ? (
                <a href={n.lien} target="_blank" rel="noreferrer" className="outil inline-flex min-h-[44px] shrink-0 items-center text-[14px]">
                  ouvrir
                </a>
              ) : null}
            </div>
          ))}
          {estCoach ? (
            <div className="flex flex-wrap items-center">
              <Depliant classeBouton="outil min-h-[44px] text-[14px]" libelle="Déposer un essai">
                <DepotFichier avecTitre genre="note" cible={id} accept="application/pdf" titre="Choisir le PDF" aide="elle le retrouvera sous la séance" apres={noteEmilienDeposee.bind(null, id)} />
              </Depliant>
            </div>
          ) : null}
        </Pli>
      </div>
    </div>
  );

  return (
    <PageCoach>
      <Barre retour={estCoach ? { href: "/coach", libelle: "Agenda" } : { href: "/emilien", libelle: "Séances à lire" }} cliente={p} />
      {entete}
      <div className="mx-auto w-full max-w-[1200px] px-[22px] pb-16 pt-[22px] lg:px-20 lg:pt-[34px]">
        {onglet === "maintenant" ? <div className="lg:max-w-[720px]">{maintenantVue()}</div> : onglet === "avant" ? <div className="lg:max-w-[720px]">{avantVue}</div> : elleVue}
      </div>
    </PageCoach>
  );
}
