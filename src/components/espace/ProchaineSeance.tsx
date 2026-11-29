import { jourEtHeure } from "@/lib/dates";
import { Calendrier } from "./Calendrier";

// « surPapier » : en tête de la carte qui réunit la prochaine séance et les pratiques (dashboard v2).
export function ProchaineSeance({ date, point, surPapier = false }: { date: string | null; point: string | null; surPapier?: boolean }) {
  const etiquette = surPapier ? "font-titre text-[12px] font-semibold uppercase tracking-[0.09em] text-violet" : "text-[14px] tracking-[0.02em] text-rose";
  const quand = surPapier ? "font-titre text-[22px] font-semibold leading-[1.05] tracking-[-0.01em] text-encre md:text-[26px]" : "t-seance text-creme md:text-[30px]!";
  const entre = surPapier ? "font-italique text-[14px] italic text-violet" : "font-italique text-[14px] italic text-creme/70";
  if (!date) {
    return (
      <div className="flex flex-col gap-1">
        <p className={etiquette}>Prochaine séance</p>
        <p className={quand}>date à fixer avec Cloé</p>
        {point ? <p className={entre}>{point}</p> : null}
      </div>
    );
  }
  return (
    <div className={`flex items-center ${surPapier ? "gap-3.5" : "gap-4 md:gap-5"}`}>
      <Calendrier date={date} prochaine={!surPapier} surPapier={surPapier} />
      <div className="flex flex-col gap-1">
        <p className={etiquette}>Prochaine séance</p>
        <p className={quand}>{jourEtHeure(date)}</p>
        {point ? <p className={entre}>{point}</p> : null}
      </div>
    </div>
  );
}
