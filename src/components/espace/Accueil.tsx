import Image from "next/image";
import Link from "next/link";
import type { DonneesAccueil } from "@/lib/db/accueil";
import { libelleType } from "@/lib/ressources";
import { titrePropre } from "@/lib/textes";
import { DIciLa } from "./DIciLa";
import { Logo } from "./Logo";

// L'accueil de la cliente (docs/REFONTE-PAR-SEANCE.md, section 5.1 ; maquettes refonte-1-accueil-cliente).
// Trois états, donnés par etatCliente : pratiques reçues, en attente, avant la séance 1.
// Pas de chemin, pas de nom de station, pas de retard, aucun compteur.

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("fr-FR", { ...o, timeZone: "Europe/Paris" });
const jourSemaine = (d: string) => fmt({ weekday: "long" }).format(new Date(d));
const jourMois = (d: string) => fmt({ day: "numeric", month: "long" }).format(new Date(d));
const jourComplet = (d: string) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(new Date(d));

const surtitre = "font-titre text-[12px] font-semibold uppercase tracking-[0.09em]";
const titreZone = "font-titre text-[26px] font-semibold leading-none tracking-[-0.02em] text-violet md:text-[32px]";
const boutonFantome = "inline-flex min-h-[48px] items-center self-start rounded-full border border-violet/40 px-[18px] pb-2.5 pt-3 font-titre text-[15px] font-semibold text-violet";

export type LiensAccueil = {
  relire: (seanceId: string) => string;
  carnet: string | null; // null en aperçu
  ressources: string;
};

export function Accueil({ prenom, donnees, liens, apercu = false }: { prenom: string; donnees: DonneesAccueil; liens: LiensAccueil; apercu?: boolean }) {
  const { etat, pratiques, ressources, transcriptPret, vecues } = donnees;
  const { prochaine, derniere } = etat;

  const ecrireCarnet = liens.carnet ? (
    <Link href={liens.carnet} className={boutonFantome}>
      Écrire dans mon carnet
    </Link>
  ) : null;

  // ---- En-tête violet : la prochaine séance, puis les trois mots de la dernière.
  const entete = (
    <header className="flex flex-col gap-[26px] bg-violet px-[22px] pb-[30px] pt-4 md:gap-10 md:px-20 md:pb-[46px] md:pt-[18px]">
      <div className="flex items-center justify-between">
        <span className="md:hidden">
          <Logo couleur="clair" hauteur={32} />
        </span>
        <span className="hidden md:block">
          <Logo couleur="clair" hauteur={38} />
        </span>
        {apercu ? (
          <span className="font-titre text-[14px] font-semibold text-creme md:text-[15px]">{prenom}</span>
        ) : (
          <Link href="/compte" className="inline-flex min-h-[44px] items-center font-titre text-[14px] font-semibold text-creme md:text-[15px]" title="Mon compte">
            {prenom}
          </Link>
        )}
      </div>
      <div className="flex flex-col gap-[26px] md:flex-row md:items-end md:justify-between md:gap-[60px]">
        <div className="flex flex-col gap-2 md:gap-2.5">
          <span className={`${surtitre} text-rose`}>Ta prochaine séance</span>
          {prochaine?.date ? (
            <>
              <span className="font-titre text-[46px] font-semibold leading-[0.92] tracking-[-0.03em] text-creme md:text-[84px] md:leading-[0.9]">
                {jourSemaine(prochaine.date)}
                <br className="md:hidden" /> {jourMois(prochaine.date)}
              </span>
              {etat.sousTitre ? <span className="text-[15px] text-creme md:text-[17px]">{etat.sousTitre}</span> : null}
            </>
          ) : (
            <span className="font-titre text-[34px] font-semibold leading-[0.95] tracking-[-0.03em] text-creme md:text-[56px]">date à fixer avec Cloé</span>
          )}
        </div>
        {derniere && etat.mots.length ? (
          <div className="flex flex-col gap-2 border-t border-creme/28 pt-[18px] md:gap-2.5 md:border-l md:border-t-0 md:py-1 md:pl-8 md:pt-1">
            <span className={`${surtitre} text-rose`}>Les mots clés de ta séance {derniere.numero}</span>
            <span className="font-italique text-[27px] italic leading-[1.2] text-creme md:whitespace-nowrap md:text-[34px]">
              {etat.mots.map((m, i) => (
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

  // ---- Avant la séance 1 : la date de la première séance, rien d'autre.
  if (etat.etat === "avant_premiere") return entete;

  // ---- Le corps selon l'état.
  const corps =
    etat.etat === "pratiques_recues" && pratiques ? (
      <div className="flex flex-col gap-3.5">
        <h2 className={titreZone}>D’ici là</h2>
        <DIciLa serieId={pratiques.serieId} motDeCloe={pratiques.motDeCloe} exercices={pratiques.exercices} apercu={apercu} />
        {ressources.length ? (
          <>
            <h2 className={`${titreZone} pt-4 md:pt-[26px]`}>Tes ressources</h2>
            <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-3.5">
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
            </div>
          </>
        ) : null}
      </div>
    ) : (
      <div className="flex flex-col gap-4">
        <div className="carte-blanche flex flex-col gap-1.5 rounded-[10px] px-5 py-[22px]">
          <p className="m-0 font-titre text-[26px] font-semibold leading-[1.05] tracking-[-0.02em] text-violet">Cloé prépare tes pratiques.</p>
          <p className="m-0 text-[16px] text-encre">Elle te prévient dès qu’elles sont là.</p>
        </div>
        {derniere && transcriptPret ? (
          <Link href={liens.relire(derniere.id)} className={boutonFantome}>
            Relire ta séance {derniere.numero}
          </Link>
        ) : null}
      </div>
    );

  // ---- Mes séances : fil vertical, de la plus récente à la plus ancienne.
  const ligneSeance = (s: (typeof vecues)[number], premiere: boolean) => (
    <Link key={s.id} href={liens.relire(s.id)} className="relative flex items-start gap-3.5 pb-[22px] text-encre">
      <span aria-hidden className={`relative z-[1] mt-1 size-3.5 shrink-0 rounded-full border-[1.5px] border-violet ${premiere ? "bg-violet" : "bg-papier"}`} />
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="font-titre text-[20px] font-semibold leading-[1.1] tracking-[-0.01em] text-violet">
          Séance {s.numero}
          {s.date ? <span className="font-sans text-[14px] font-normal"> · {jourComplet(s.date)}</span> : null}
        </span>
        {s.mots_cles.length ? <span className="font-italique text-[14px] italic text-violet">{s.mots_cles.slice(0, 3).join(", ")}</span> : null}
      </span>
      <span className="inline-flex min-h-[44px] shrink-0 font-titre text-[14px] font-semibold text-violet">Relire →</span>
    </Link>
  );
  const mesSeances = vecues.length ? (
    <section className="flex flex-col gap-[18px]" aria-labelledby="mes-seances">
      <h2 id="mes-seances" className={titreZone}>
        Mes séances
      </h2>
      <div className="relative flex flex-col">
        <span aria-hidden className="absolute bottom-10 left-1.5 top-2.5 w-[1.5px] bg-violet/35" />
        {vecues.slice(0, 4).map((s, i) => ligneSeance(s, i === 0))}
        {vecues.length > 4 ? (
          <details className="group">
            <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center pl-7 text-[14px] text-violet underline underline-offset-[3px] group-open:hidden">Les séances d’avant</summary>
            {vecues.slice(4).map((s) => ligneSeance(s, false))}
          </details>
        ) : null}
        <Link href={liens.ressources} className="inline-flex min-h-[44px] items-center pl-7 text-[14px] text-violet underline underline-offset-[3px]">
          Toutes mes ressources
        </Link>
      </div>
    </section>
  ) : null;

  return (
    <>
      {entete}
      <div className="papier flex flex-1 flex-col text-encre">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col md:flex-row md:items-start md:justify-between md:gap-[60px] md:px-20 md:pb-20 md:pt-12">
          <div className="flex flex-col px-[22px] pt-[30px] md:w-[660px] md:max-w-full md:p-0">
            {corps}
            {ecrireCarnet ? <div className="flex pt-[26px] md:hidden">{ecrireCarnet}</div> : null}
          </div>
          <div aria-hidden className="mx-[22px] mt-[34px] h-px bg-violet/18 md:hidden" />
          <div className="flex flex-col gap-3.5 px-[22px] pb-[50px] pt-[34px] md:w-[380px] md:shrink-0 md:p-0">
            {mesSeances}
            {ecrireCarnet ? <div className="hidden pt-2.5 md:flex">{ecrireCarnet}</div> : null}
          </div>
        </div>
      </div>
    </>
  );
}
