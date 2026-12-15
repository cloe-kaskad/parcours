import Image from "next/image";
import Link from "next/link";
import type { Station } from "@/lib/chemin";
import { avantOuverture, jourEtMois } from "@/lib/dates";
import { GesteEcrire } from "./GesteEcrire";
import { Logo } from "./Logo";
import { Papier } from "./Papier";
import { ProchaineSeance } from "./ProchaineSeance";
import { TraceChemin } from "./TraceChemin";
import { ZoneLettre, ZonePratiquesAttente } from "./ZoneLettre";
import { ZoneMeteo } from "./ZoneMeteo";

// Le dashboard de la cliente, mise en page v2 (docs/REFONTE-PAR-SEANCE.md, 5.1 ; maquettes A-v2-dashboard).
// Le même composant sert « Voir comme elle » (equipe) : exactement ce qu'elle voit, rien ne s'écrit.
// Téléphone, une colonne : en-tête, séance et pratiques, tes séances, ton carnet, pour toi.
// Ordinateur, deux colonnes : à gauche séance et pratiques puis pour toi, à droite tes séances puis ton carnet.

export type LigneSeance = { id: string; numero: number; date: string | null; station: string | null; mots: string[]; lien: string | null };

type Exercice = { id: string; titre: string; ecrit: boolean; bonus: boolean };

export type DonneesTableau = {
  prenom: string;
  couverture: string;
  chemin: { debut: string | null; stations: Station[]; graine: string };
  prochaine: { date: string | null; point: string | null };
  // null : avant la séance 1, pas de zone pratiques.
  pratiques: null | { titre: string; enCours: { date: string | null; exercices: Exercice[]; lien: string } | null; relire: { numero: number; lien: string } | null; precedentes: { numero: number; lien: string } | null };
  seances: LigneSeance[];
  notes: { id: string; titre: string; url: string | null }[];
  meteo: { etats: { code: string; libelle: string }[]; etatInitial: string | null; noteInitiale: string; musiques: { etat_code: string; titre: string; artiste: string; url: string }[]; traces: string[] };
  carnet: { id: string; date: string; contenu: string; origine: { texte: string; href: string } | null } | null;
  ressources: React.ReactNode[];
  liens: { carnet: string; ressources: string };
  equipe?: boolean;
};

function EnTete({ prenom, couverture, chemin }: Pick<DonneesTableau, "prenom" | "couverture" | "chemin">) {
  return (
    <header className="entree-couverture relative h-[264px] overflow-hidden bg-violet-nuit md:h-[310px]">
      <Image src={couverture} alt="Couverture choisie par Cloé" fill unoptimized priority className="object-cover md:object-[50%_35%]" />
      <div className="absolute inset-0 bg-gradient-to-b from-violet-nuit/5 via-violet-nuit/55 via-45% to-violet-nuit to-85%" />
      <div className="absolute inset-x-0 bottom-0 h-[206px] md:h-[220px]">
        <TraceChemin surPhoto debut={chemin.debut} stations={chemin.stations} graine={chemin.graine} />
      </div>
      <div className="absolute inset-x-[22px] top-[18px] flex items-start justify-between gap-4 md:inset-x-20 md:top-[22px]">
        <h1 className="font-titre text-[44px] font-semibold leading-[0.9] tracking-[-0.03em] text-creme md:text-[68px]">{prenom}</h1>
        <span className="mt-1 md:hidden">
          <Logo couleur="clair" hauteur={28} />
        </span>
        <span className="mt-1 hidden md:block">
          <Logo couleur="clair" hauteur={34} />
        </span>
      </div>
    </header>
  );
}

function Ligne({ s, cachee = false }: { s: LigneSeance; cachee?: string | false }) {
  const contenu = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-titre text-[20px] font-semibold leading-none text-creme">
          Séance {s.numero}
          {s.date && !avantOuverture(s.date) ? <span className="font-italique text-[14px] font-normal italic text-creme/75"> · {jourEtMois(s.date)}</span> : null}
        </span>
        {s.station ? <span className="font-titre text-[15px] font-medium text-rose">{s.station}</span> : null}
        {s.mots.length ? <span className="text-[14px] text-creme/70">{s.mots.slice(0, 3).join(" · ")}</span> : null}
      </span>
      {s.lien ? <span className="inline-flex min-h-[44px] shrink-0 items-center font-titre text-[14px] font-semibold text-rose">Lire →</span> : null}
    </>
  );
  const classe = `${cachee || "flex"} items-center gap-3 border-t border-[var(--filet-violet)] py-[13px]`;
  return s.lien ? (
    <Link href={s.lien} className={classe}>
      {contenu}
    </Link>
  ) : (
    <div className={classe}>{contenu}</div>
  );
}

function TesSeances({ seances, notes }: Pick<DonneesTableau, "seances" | "notes">) {
  // Les trois dernières sur téléphone, les quatre dernières sur ordinateur, puis toutes.
  const reste = seances.slice(3);
  return (
    <section id="memoire" aria-labelledby="tes-seances" className="flex scroll-mt-4 flex-col gap-3">
      <h2 id="tes-seances" className="font-titre text-[34px] font-semibold leading-[0.95] tracking-[-0.03em] text-creme">
        tes séances
      </h2>
      <div className="flex flex-col">
        {seances.slice(0, 3).map((s) => (
          <Ligne key={s.id} s={s} />
        ))}
        {seances[3] ? <Ligne s={seances[3]} cachee="hidden md:flex" /> : null}
        {reste.length ? (
          <details className={`group ${seances.length === 4 ? "md:hidden" : ""}`}>
            <summary className="flex min-h-[44px] cursor-pointer list-none items-center border-t border-[var(--filet-violet)] font-titre text-[15px] font-semibold text-creme group-open:hidden">Toutes tes séances →</summary>
            {reste.map((s, i) => (
              <Ligne key={s.id} s={s} cachee={i === 0 ? "flex md:hidden" : false} />
            ))}
          </details>
        ) : null}
        {notes.map((n) =>
          n.url ? (
            <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="flex flex-col gap-0.5 border-t border-[var(--filet-violet)] py-[13px]">
              <span className="font-italique text-[14px] italic text-rose">Une note d’Émilien pour toi</span>
              <span className="font-titre text-[18px] font-semibold leading-[1.1] text-creme">{n.titre}</span>
            </a>
          ) : null,
        )}
      </div>
    </section>
  );
}

function TonCarnet({ meteo, carnet, liens, equipe }: Pick<DonneesTableau, "meteo" | "carnet" | "liens" | "equipe">) {
  const titre = <h2 className="font-titre text-[30px] font-semibold leading-none tracking-[-0.02em] text-violet">ton carnet</h2>;
  return (
    <Papier className="flex flex-col gap-3.5 px-[22px] pb-3 pt-6 md:px-7 md:pt-[26px]">
      {equipe ? (
        <div className="flex items-center justify-between gap-3">
          {titre}
          <span className="bouton-contour inline-flex items-center" aria-disabled="true">
            Écrire
          </span>
        </div>
      ) : (
        <GesteEcrire pastille contour surPapier entete={titre} />
      )}
      <ZoneMeteo surPapier lectureSeule={equipe} {...meteo} />
      {carnet ? (
        <div className="flex flex-col gap-1.5 border-t border-[var(--carte-filet)] pt-3.5">
          {(() => {
            const date = avantOuverture(carnet.date) ? null : jourEtMois(carnet.date);
            const ligne = [date, carnet.origine?.texte].filter(Boolean).join(" · ");
            return ligne ? <span className="font-italique text-[14px] italic text-violet">{ligne}</span> : null;
          })()}
          <p className="line-clamp-5 whitespace-pre-line text-[16px] leading-[1.55] text-encre">{carnet.contenu}</p>
        </div>
      ) : (
        <p className="border-t border-[var(--carte-filet)] pt-3.5 text-[16px] leading-[1.55] text-encre/70">Rien pour l’instant. Ce que tu écris ici reste dans ton carnet.</p>
      )}
      <Link href={liens.carnet} className="t-action inline-flex min-h-[44px] items-center self-start text-[15px] text-violet">
        Tout le carnet →
      </Link>
    </Papier>
  );
}

function PourToi({ ressources, liens }: Pick<DonneesTableau, "ressources" | "liens">) {
  return (
    <section aria-labelledby="pour-toi" className="flex flex-col gap-3.5">
      <div className="flex items-end justify-between gap-3 px-[22px] md:px-0">
        <h2 id="pour-toi" className="font-titre text-[34px] font-semibold leading-[0.95] tracking-[-0.03em] text-creme">
          pour toi
        </h2>
        <Link href={liens.ressources} className="t-action inline-flex min-h-[44px] items-center text-[15px] text-rose">
          Toutes les ressources →
        </Link>
      </div>
      <div className="defile md:grid-cols-2!">{ressources}</div>
    </section>
  );
}

export function Tableau(d: DonneesTableau) {
  const prochaine = <ProchaineSeance surPapier date={d.prochaine.date} point={d.prochaine.point} />;
  const p = d.pratiques;
  const carte = !p ? (
    <Papier className="px-6 pb-[26px] pt-[30px] md:px-9">{prochaine}</Papier>
  ) : p.enCours ? (
    <ZoneLettre entete={prochaine} titre={p.titre} date={p.enCours.date} exercices={p.enCours.exercices} lien={p.enCours.lien} />
  ) : (
    <ZonePratiquesAttente entete={prochaine} titre={p.titre} relire={p.relire} precedentes={p.precedentes} />
  );
  const avecSeances = Boolean(p && (d.seances.length || d.notes.length));

  return (
    <>
      <EnTete prenom={d.prenom} couverture={d.couverture} chemin={d.chemin} />
      {/* Sur téléphone, les deux colonnes s'effacent (contents) et l'ordre suit la maquette mobile. */}
      <div className="entree-reste mx-auto flex w-full max-w-[1280px] flex-col gap-[30px] px-3.5 pb-12 pt-3.5 md:px-10 md:pt-9 lg:flex-row lg:items-start lg:gap-10 lg:px-20">
        <div className="contents lg:flex lg:w-[61%] lg:flex-col lg:gap-10">
          <div className="order-1">{carte}</div>
          {d.ressources.length ? <div className="order-4 -mx-3.5 md:mx-0">{<PourToi ressources={d.ressources} liens={d.liens} />}</div> : null}
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-9">
          {avecSeances ? (
            <div className="order-2 px-2 lg:px-0">
              <TesSeances seances={d.seances} notes={d.notes} />
            </div>
          ) : null}
          <div className="order-3">
            <TonCarnet meteo={d.meteo} carnet={d.carnet} liens={d.liens} equipe={d.equipe} />
          </div>
        </div>
      </div>
    </>
  );
}
