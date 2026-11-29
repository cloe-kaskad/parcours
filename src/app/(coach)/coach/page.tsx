import Link from "next/link";
import { redirect } from "next/navigation";
import { Marque, PageCoach, TitreSection } from "@/components/coach/base";
import { SuiteReduite } from "@/components/coach/Suite";
import { Barre } from "@/components/coach/Entete";
import { FormAction } from "@/components/coach/interactifs";
import { Calendrier } from "@/components/espace/Calendrier";
import { creerSeance, enregistrerDate } from "@/lib/actions/seances";
import { estAVenir, nomSemaine, phraseRetards } from "@/lib/agenda";
import { jourParis } from "@/lib/suite";
import { aConfirmer, avantOuverture, jourEtMoisCourt } from "@/lib/dates";
import { getProfil } from "@/lib/supabase/server";
import { chargerAgenda } from "@/lib/db/coach";

export const metadata = { title: "Agenda" };

const heure = (d: string) => new Intl.DateTimeFormat("fr-FR", { hour: "numeric", timeZone: "Europe/Paris" }).format(new Date(d)).replace(" ", "");
const jourCourt = (d: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "Europe/Paris" }).format(new Date(d));

type Ligne = Awaited<ReturnType<typeof chargerAgenda>>["lignes"][number];

// Une ligne de l'agenda : le prénom ouvre la fiche ; dessous, l'étape en cours de la suite
// de sa dernière séance, son action et l'échéance des pratiques (la suite réduite), ou « Préparer ».
function LigneAgenda({ l, sousTitre, marque, suite, aDeposer = false, preparer = false }: { l: Ligne; sousTitre: string; marque: string | null; suite: Ligne | null; aDeposer?: boolean; preparer?: boolean }) {
  const retard = Boolean(suite?.suite?.retard) || aDeposer;
  const seance = (x: Ligne) => `/coach/clientes/${x.cliente.id}/seances/${x.seance.id}`;
  const classe = (rouge: boolean) => `${rouge ? "bouton-rouge" : "bouton-fantome"} inline-flex shrink-0 items-center !px-4 !text-[15px]`;
  return (
    <div className={`flex items-start gap-3 border-t border-[var(--filet-papier)] py-3.5 ${l.pause ? "opacity-55" : ""}`}>
      {l.seance.date ? <Calendrier date={l.seance.date} surPapier retard={retard} /> : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link href={`/coach/clientes/${l.cliente.id}`} className="flex flex-col gap-1">
          <span className="font-titre text-[19px] font-semibold leading-none text-encre">
            {l.cliente.prenom} <span className="font-normal opacity-60">· séance {l.seance.numero}</span>
          </span>
          <span className={`text-[14px] ${aDeposer ? "font-medium text-rouge" : "text-violet"}`}>{sousTitre}</span>
        </Link>
        {marque ? <Marque className="self-start">{marque}</Marque> : null}
        {suite?.suite && !suite.suite.toutFait ? (
          <SuiteReduite
            suite={suite.suite}
            numero={suite.seance.numero}
            prenom={l.cliente.prenom}
            aujourdhui={jourParis(new Date())}
            liens={{
              audio: `${seance(suite)}#audio`,
              mots: seance(suite),
              pratiques: suite.serie && !suite.serie.publiee_at ? `/coach/clientes/${l.cliente.id}/lettre/${suite.serie.id}` : seance(suite),
              prevenir: seance(suite),
            }}
          />
        ) : null}
      </div>
      {aDeposer ? (
        <Link href={`${seance(l)}#audio`} className={classe(true)}>
          Déposer l’audio
        </Link>
      ) : preparer && (!suite?.suite || suite.suite.toutFait) ? (
        <Link href={`${seance(l)}/avant`} className={classe(false)}>
          Préparer
        </Link>
      ) : null}
    </div>
  );
}

export default async function Agenda() {
  const profil = (await getProfil())!;
  if (profil.role === "relecteur") redirect("/emilien");
  const { lignes, choix, aEcrit } = await chargerAgenda();
  // La marque « a écrit » se pose une fois par cliente, sur sa première ligne à l'écran.
  const marquees = new Set<string>();
  const marque = (clienteId: string) => {
    const d = aEcrit.get(clienteId);
    if (!d || marquees.has(clienteId)) return null;
    marquees.add(clienteId);
    return `a écrit · ${jourEtMoisCourt(d)}`;
  };
  const lienSeance = (l: Ligne) => `/coach/clientes/${l.cliente.id}/seances/${l.seance.id}`;

  // La suite en cours de chaque cliente : celle de sa dernière séance vécue.
  const courante = new Map<string, Ligne>();
  for (const l of lignes) if (l.seance.statut === "faite" && (!courante.get(l.cliente.id) || courante.get(l.cliente.id)!.seance.numero < l.seance.numero)) courante.set(l.cliente.id, l);
  const enCours = [...courante.values()].filter((l) => l.suite && !l.suite.toutFait && !l.pause);
  // La suite s'affiche sur la ligne de la séance suivante ; sans elle, dans « Il reste à faire ».
  const suitePour = (l: Ligne) => {
    const c = courante.get(l.cliente.id);
    return c && c.seance.numero === l.seance.numero - 1 ? c : null;
  };

  const retards = enCours.filter((l) => l.suite!.retard);
  // Planifiées dont l'heure est passée : ni à venir, ni faites. En tête, avec « Déposer l'audio ».
  const aDeposer = lignes.filter((l) => aConfirmer(l.seance));
  const aVenir = lignes.filter((l) => l.seance.statut === "planifiee" && l.seance.date && estAVenir(l.seance.date));
  const surUneLigne = new Set(aVenir.flatMap((l) => (suitePour(l) ? [suitePour(l)!.seance.id] : [])));
  const sansLigne = enCours.filter((l) => !surUneLigne.has(l.seance.id)).sort((a, b) => Number(b.suite!.retard) - Number(a.suite!.retard));
  const passees = lignes.filter((l) => l.seance.statut === "faite" && l.seance.date && !sansLigne.includes(l)).reverse();
  const aDater = lignes.filter((l) => !l.seance.date);
  const semaines = ["Cette semaine", "La semaine prochaine", "Plus tard"].map((nom) => ({ nom, lignes: aVenir.filter((l) => nomSemaine(l.seance.date!) === nom) })).filter((s) => s.lignes.length);
  const quand = (d: string | null) => (d ? `${jourCourt(d)} ${heure(d)}` : "date à fixer");

  return (
    <PageCoach>
      <Barre />

      <div className="mx-auto w-full max-w-[1120px] px-[22px] md:px-10">
        <div className="flex flex-col gap-2 pt-8">
          <h1 className="m-0 font-titre text-[38px] font-semibold leading-none tracking-[-0.03em] text-violet md:text-[60px]">Bonjour {profil.prenom}</h1>
          <p className={`m-0 font-titre text-[17px] font-semibold ${retards.length ? "text-rouge" : "text-violet"}`}>{phraseRetards(retards.length)}</p>
        </div>

        <div className="md:grid md:grid-cols-2 md:gap-x-[70px]">
          <div className="flex flex-col">
            {aDeposer.length || sansLigne.length ? (
              <section className="flex flex-col pt-8">
                <TitreSection className="pb-2.5">Il reste à faire</TitreSection>
                {aDeposer.map((l) => (
                  <LigneAgenda key={l.seance.id} l={l} aDeposer suite={null} sousTitre={`${quand(l.seance.date)} · a eu lieu ? audio à déposer`} marque={marque(l.cliente.id)} />
                ))}
                {sansLigne.map((l) => (
                  <LigneAgenda key={l.seance.id} l={l} suite={l} sousTitre={[l.seance.date ? quand(l.seance.date) : null, `séance ${l.seance.numero + 1} : date à fixer`].filter(Boolean).join(" · ")} marque={marque(l.cliente.id)} />
                ))}
              </section>
            ) : null}

            {semaines.map((s) => (
              <section key={s.nom} className="flex flex-col pt-10">
                <TitreSection className="pb-2.5">{s.nom}</TitreSection>
                {s.lignes.map((l) => (
                  <LigneAgenda key={l.seance.id} l={l} preparer suite={suitePour(l)} sousTitre={quand(l.seance.date)} marque={marque(l.cliente.id)} />
                ))}
              </section>
            ))}

            <section className="flex flex-col gap-3 pt-11">
              <details className="group">
                <summary className="bouton-rouge inline-flex cursor-pointer items-center group-open:hidden">Nouvelle séance</summary>
              <FormAction action={creerSeance} bouton="Créer la séance" rouge>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="etiquette">
                    avec
                    <select name="parcours_id" className="champ">
                      {choix.map((c) => (
                        <option key={c.parcoursId} value={c.parcoursId}>
                          {c.prenom}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="etiquette">
                    date et heure
                    <input type="datetime-local" name="date" className="champ" />
                  </label>
                </div>
              </FormAction>
              </details>
            </section>
          </div>

          <div className="flex flex-col">
            {passees.length ? (
              <details className="group flex flex-col pt-10">
                <summary className="flex min-h-[44px] cursor-pointer items-center justify-between pb-2.5 font-titre text-[22px] font-semibold tracking-[-0.02em]">
                  Passées ({passees.length})
                  <span className="text-[14px] text-violet group-open:hidden">déplier</span>
                  <span className="hidden text-[14px] text-violet group-open:inline">replier</span>
                </summary>
                {passees.map((l) => (
                  <LigneAgenda key={l.seance.id} l={l} suite={null} sousTitre={l.seance.date && avantOuverture(l.seance.date) ? "reprise de Notion" : l.seance.mots_cles.slice(0, 3).join(" · ") || quand(l.seance.date)} marque={marque(l.cliente.id)} />
                ))}
              </details>
            ) : null}

            {aDater.length ? (
              <details className="group flex flex-col pt-10">
                <summary className="flex min-h-[44px] cursor-pointer items-center justify-between font-titre text-[22px] font-semibold tracking-[-0.02em]">
                  À dater ({aDater.length})
                  <span className="text-[14px] text-violet group-open:hidden">déplier</span>
                  <span className="hidden text-[14px] text-violet group-open:inline">replier</span>
                </summary>
                <p className="pb-2 text-[14px] text-violet/80">Ces séances viennent de Notion, sans date. La date s’affiche ensuite chez ta cliente.</p>
                {aDater.map((l) => (
                  <div key={l.seance.id} className="flex flex-col gap-2 border-t border-[var(--filet-papier)] py-3">
                    <Link href={lienSeance(l)} className="font-titre text-[18px] font-semibold leading-none">
                      {l.cliente.prenom} <span className="font-normal opacity-60">· séance {l.seance.numero}</span>
                    </Link>
                    <FormAction action={enregistrerDate} bouton="OK" className="flex-row items-end">
                      <input type="hidden" name="id" value={l.seance.id} />
                      <input type="datetime-local" name="date" aria-label={`Date de la séance ${l.seance.numero} de ${l.cliente.prenom}`} className="champ min-w-0 flex-1 sm:max-w-[260px]" />
                    </FormAction>
                  </div>
                ))}
              </details>
            ) : null}
          </div>
        </div>

        <div className="py-10" />
      </div>
    </PageCoach>
  );
}
