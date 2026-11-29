import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/espace/Logo";
import { TexteLettre } from "@/components/espace/TexteLettre";
import { exigerCliente } from "@/lib/auth";
import { jourCalendrier, jourComplet, jourEtMois, moisCalendrier } from "@/lib/dates";
import { maSeance } from "@/lib/db/cliente";
import { urlSignee } from "@/lib/fichiers";
import { libelleType } from "@/lib/ressources";
import { titrePropre } from "@/lib/textes";

// La page d'une séance, côté cliente (docs/REFONTE-PAR-SEANCE.md, 5.1 bis ; maquettes D-v2-seance-cliente).
// C'est ici, et seulement ici, que l'en-tête porte les trois mots.

export const metadata = { title: "Ta séance" };

function duree(sec: number | null) {
  if (!sec) return null;
  const min = Math.round(sec / 60);
  const h = Math.floor(min / 60);
  return h ? `${h}h${String(min % 60).padStart(2, "0")}` : `${min} min`;
}

const titreZone = "m-0 font-titre text-[26px] font-semibold leading-none tracking-[-0.02em] text-violet";
const surtitre = "font-titre text-[12px] font-semibold uppercase tracking-[0.09em]";
const locuteur = "font-titre text-[12px] font-semibold tracking-[0.04em] text-violet";
const estCloe = (nom: string) => /^clo[ée]/i.test(nom);

export default async function MaSeance({ params, searchParams }: PageProps<"/espace/seance/[id]">) {
  const { id } = await params;
  const toute = (await searchParams).lire === "tout";
  const profil = await exigerCliente();
  const donnees = await maSeance(id, profil.id);
  if (!donnees) notFound();
  const { seance, lettre, exercices, ecrits, aFaire, prochaine, ressources, ecrit } = donnees;
  const segments = seance.transcript_segments ?? [];
  // La RLS vient de confirmer que cette séance est la sienne.
  const pdf = !segments.length && !seance.transcript_formate && seance.transcript_pdf_path ? await urlSignee("transcripts", seance.transcript_pdf_path) : null;
  const mots = seance.mots_cles.slice(0, 3);
  const temps = duree(seance.audio_duree_sec);

  // ---- En-tête violet : retour, vignette, « Séance N », puis les trois mots.
  const entete = (
    <header className="flex flex-col gap-6 bg-violet px-[22px] pb-7 pt-3.5 md:gap-9 md:px-20 md:pb-11 md:pt-[18px]">
      <div className="flex items-center justify-between">
        <Link href="/espace" className="inline-flex min-h-[44px] items-center font-titre text-[14px] font-semibold text-creme md:text-[15px]">
          ← Mon espace
        </Link>
        <span className="md:hidden">
          <Logo couleur="clair" hauteur={32} />
        </span>
        <span className="hidden md:block">
          <Logo couleur="clair" hauteur={38} />
        </span>
      </div>
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-[60px]">
        <div className="flex items-center gap-4 md:gap-[22px]">
          {seance.date ? (
            <div aria-hidden className="w-[52px] shrink-0 overflow-hidden rounded-[6px] border border-creme/35 text-center font-titre font-semibold md:w-16">
              <div className="bg-rose pb-[3px] pt-[5px] text-[10px] uppercase tracking-[0.08em] text-violet-nuit">{moisCalendrier(seance.date)}</div>
              <div className="pb-1 pt-[7px] text-[26px] leading-none text-creme md:text-[32px]">{jourCalendrier(seance.date)}</div>
            </div>
          ) : null}
          <div className="flex flex-col gap-1 md:gap-1.5">
            <h1 className="m-0 whitespace-nowrap font-titre text-[46px] font-semibold leading-[0.92] tracking-[-0.03em] text-creme md:text-[64px] md:leading-[0.9] lg:text-[84px]">Séance {seance.numero}</h1>
            {seance.date ? <span className="font-italique text-[14px] italic text-creme/85 md:text-[16px]">{jourComplet(seance.date)}</span> : null}
          </div>
        </div>
        {mots.length ? (
          <div className="flex flex-col gap-2 border-t border-creme/28 pt-[18px] md:gap-2.5 md:border-l md:border-t-0 md:py-1 md:pl-8">
            <span className={`${surtitre} text-rose`}>Les mots clés de ta séance {seance.numero}</span>
            <span className="font-italique text-[27px] italic leading-[1.2] text-creme md:text-[28px] lg:whitespace-nowrap lg:text-[34px]">
              {mots.map((m, i) => (
                <span key={i}>
                  {i ? <span className="text-rose"> · </span> : null}
                  {m}
                </span>
              ))}
            </span>
          </div>
        ) : null}
      </div>
    </header>
  );

  // ---- Relire la séance : le début, puis toute la séance sur demande.
  const debut = segments.slice(0, 3);
  const extraitFormate = !segments.length && seance.transcript_formate ? seance.transcript_formate.split(/\n\s*\n/).slice(0, 2).join("\n\n") : null;
  const lireTout = (
    <div className="flex items-center justify-between border-t border-violet/12">
      <Link href={`/espace/seance/${id}?lire=tout#relire`} className="inline-flex min-h-[48px] items-center font-titre text-[16px] font-semibold text-violet">
        Lire toute la séance →
      </Link>
      {temps ? <span className="text-[14px] text-violet">{temps}</span> : null}
    </div>
  );
  const relire = (
    <section id="relire" className="flex scroll-mt-4 flex-col gap-3">
      <h2 className={titreZone}>Relire la séance</h2>
      {toute && (segments.length || seance.transcript_formate) ? (
        <div className="carte-blanche flex flex-col gap-[22px] rounded-[10px] p-5">
          {segments.map((s, i) => (
            <div key={i} className={estCloe(s.locuteur) ? "" : "border-l-2 border-rose pl-4"}>
              <p className={locuteur}>{s.locuteur}</p>
              <p className="t-lecture m-0 whitespace-pre-line">{s.texte}</p>
            </div>
          ))}
          {!segments.length && seance.transcript_formate ? <TexteLettre encadres={false}>{seance.transcript_formate}</TexteLettre> : null}
        </div>
      ) : debut.length || extraitFormate ? (
        <div className="carte-blanche flex flex-col gap-4 overflow-hidden rounded-[10px] px-5 pb-2 pt-5">
          {debut.map((s, i) => (
            <div key={i} className={`${estCloe(s.locuteur) ? "" : "border-l-2 border-rose pl-4"} ${i === 2 ? "opacity-35" : ""}`}>
              <p className={locuteur}>{s.locuteur}</p>
              <p className="m-0 line-clamp-4 text-[17px] leading-[1.65] text-encre">{s.texte}</p>
            </div>
          ))}
          {extraitFormate ? (
            <div className="relative max-h-[168px] overflow-hidden after:absolute after:inset-x-0 after:bottom-0 after:h-[70px] after:bg-gradient-to-b after:from-transparent after:to-white">
              <TexteLettre encadres={false}>{extraitFormate}</TexteLettre>
            </div>
          ) : null}
          {lireTout}
        </div>
      ) : pdf ? (
        <p className="t-lecture m-0">
          Le texte de cette séance est dans son document.{" "}
          <a href={pdf} target="_blank" rel="noreferrer" className="t-action text-rouge">
            Ouvrir le transcript →
          </a>
        </p>
      ) : (
        <p className="t-lecture m-0 text-encre/70">Le texte de cette séance n’est pas encore là.</p>
      )}
    </section>
  );

  // ---- Tes pratiques après cette séance : à faire en ce moment, ou simple lecture.
  let rang = 0;
  const pratiques = lettre ? (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-[3px]">
        <h2 className={titreZone}>Tes pratiques après cette séance</h2>
        {aFaire && prochaine?.date ? <span className="text-[14px] text-violet">à faire d’ici le {jourComplet(prochaine.date)}</span> : null}
      </div>
      <div className="carte-blanche flex flex-col rounded-[10px] px-5 pb-5 pt-2">
        {exercices.map((e, i) => (
          <div key={e.id} className={`flex items-baseline justify-between gap-3 py-[13px] ${i < exercices.length - 1 ? "border-b border-violet/12" : ""}`}>
            <span className="font-titre text-[19px] font-semibold leading-[1.15] text-encre">
              {e.bonus ? "+ " : `${++rang}. `}
              {titrePropre(e.titre) || `Exercice ${i + 1}`}
            </span>
            {ecrits.has(e.id) ? <span className="shrink-0 text-[14px] text-violet">tu as écrit</span> : null}
          </div>
        ))}
        {aFaire ? (
          <Link href={`/espace/pratiques/${lettre.id}`} className="bouton-rouge mt-2 inline-flex items-center self-start">
            Ouvrir mes pratiques
          </Link>
        ) : (
          <Link href={`/espace/pratiques/${lettre.id}`} className="t-action mt-2 inline-flex min-h-[44px] items-center self-start text-[16px] text-violet">
            Relire ces pratiques →
          </Link>
        )}
      </div>
    </section>
  ) : null;

  // ---- Tes ressources : celles envoyées après cette séance.
  const tesRessources = ressources.length ? (
    <section className="flex flex-col gap-3">
      <h2 className={titreZone}>Tes ressources</h2>
      {ressources.map(({ a, r, lien }) => (
        <a key={a.id} href={lien ?? undefined} target="_blank" rel="noreferrer" className="carte-blanche flex items-center gap-3.5 rounded-[10px] p-2.5 text-encre">
          {r.image_url ? (
            <Image src={r.image_url} alt="" width={72} height={72} unoptimized className="size-[72px] shrink-0 rounded-[6px] object-cover" />
          ) : (
            <span aria-hidden className="size-[72px] shrink-0 rounded-[6px] bg-beige" />
          )}
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className={`${surtitre} text-[11px] text-rouge`}>{libelleType(r.type)}</span>
            <span className="font-titre text-[18px] font-semibold leading-[1.1] [overflow-wrap:anywhere]">{titrePropre(r.titre)}</span>
            {r.auteur ? <span className="text-[14px] text-violet">{r.auteur}</span> : null}
          </span>
        </a>
      ))}
    </section>
  ) : null;

  // ---- Ce que tu as écrit : sous les exercices, et dans le carnet pendant cette période.
  const ceQueTuAsEcrit = (classe: string) =>
    ecrit.length ? (
      <section className={`flex-col gap-3 ${classe}`}>
        <h2 className={titreZone}>Ce que tu as écrit</h2>
        {ecrit.map((e) => (
          <div key={e.id} className="flex flex-col gap-1.5 rounded-r-[6px] border border-l-[3px] border-violet/14 border-l-rose bg-white px-4 pb-4 pt-3.5">
            <p className="m-0 font-titre text-[14px] font-semibold text-violet">
              Tu as écrit{" "}
              <span className="font-sans font-normal opacity-80">
                · {jourEtMois(e.date)}, {e.exercice ? `sous « ${titrePropre(e.exercice)} »` : e.serie_id ? "avec tes pratiques" : "dans ton carnet"}
              </span>
            </p>
            {e.contenu ? <p className="m-0 whitespace-pre-line text-[16px] leading-[1.6] text-encre">{e.contenu}</p> : null}
            {e.audio ? <audio controls preload="none" src={e.audio} className="w-full" /> : null}
          </div>
        ))}
      </section>
    ) : null;

  return (
    <div className="papier papier-page flex flex-1 flex-col">
      {entete}
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-[34px] px-[22px] pb-14 pt-[30px] md:flex-row md:items-start md:justify-between md:gap-[60px] md:px-20 md:pb-20 md:pt-12">
        <div className="flex flex-col gap-[34px] md:w-[620px] md:max-w-full md:gap-[38px]">
          {relire}
          {ceQueTuAsEcrit("hidden md:flex")}
        </div>
        <div className="flex flex-col gap-[34px] md:w-[440px] md:shrink-0 md:gap-[38px]">
          {pratiques}
          {tesRessources}
          {ceQueTuAsEcrit("flex md:hidden")}
        </div>
      </div>
    </div>
  );
}
