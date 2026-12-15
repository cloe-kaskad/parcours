import Link from "next/link";
import { notFound } from "next/navigation";
import { Deconnexion } from "@/components/Deconnexion";
import { EntreeCarnet } from "@/components/espace/EntreeCarnet";
import { exigerEquipe } from "@/lib/auth";
import { jourEtMois, prochaineSeance } from "@/lib/dates";
import { entreesCarnet, monParcours, type EntreeCarnetComplete } from "@/lib/db/cliente";
import { complementFiche } from "@/lib/db/coach";
import { origineEntree } from "@/lib/ressources";

export const metadata = { title: "Son carnet" };

// Tout ce qu'elle a écrit, rangé comme dans son carnet (src/app/(cliente)/espace/carnet/page.tsx), en lecture seule.
// Ses vocaux s'affichent par leur texte : le son reste à elle (règle de l'espace « vocaux »).
export default async function CarnetCommeElle({ params }: PageProps<"/coach/clientes/[id]/carnet">) {
  await exigerEquipe();
  const { id } = await params;
  const parcours = await monParcours(id);
  const [{ profil, seances }, entrees] = await Promise.all([complementFiche(id, parcours?.id ?? null), entreesCarnet(id)]);
  if (!profil || profil.role !== "cliente") notFound();
  const prochaine = prochaineSeance(seances);
  const aAborder = entrees.filter((e) => e.pour_prochaine_seance);
  const reste = entrees.filter((e) => !e.pour_prochaine_seance);

  const entree = (e: EntreeCarnetComplete, bordure = false) => {
    const origine = origineEntree(e);
    return (
      <EntreeCarnet
        key={e.id}
        id={e.id}
        date={e.date}
        contenu={e.contenu}
        aAborder={e.pour_prochaine_seance}
        origine={origine && e.lettre ? { ...origine, href: `/coach/clientes/${id}/pratiques/${e.lettre.id}` } : null}
        bordure={bordure}
        lectureSeule
      />
    );
  };

  return (
    <>
      <div className="papier papier-page flex min-h-[44px] items-center justify-between px-[22px] py-1 md:px-10">
        <Link href={`/coach/clientes/${id}/espace`} className="t-action inline-flex min-h-[44px] items-center text-[14px] text-violet">
          ← Son espace
        </Link>
        <div className="flex items-center gap-4">
          <Link href={`/coach/clientes/${id}`} className="t-action inline-flex min-h-[44px] items-center text-[14px] text-violet">
            Vue équipe
          </Link>
          <Deconnexion className="text-violet/70" />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[720px] flex-col px-[22px] pb-[60px]">
        <h1 className="t-page-violet pt-9 text-creme">le carnet de {profil.prenom}</h1>

        {aAborder.length ? (
          <section className="flex flex-col gap-3 pt-9">
            <h2 className="font-italique text-[14px] italic text-rose">{prochaine?.date ? `À aborder le ${jourEtMois(prochaine.date)}` : "À aborder en séance"}</h2>
            {aAborder.map((e) => entree(e, true))}
          </section>
        ) : null}

        {reste.length ? (
          <section className="flex flex-col gap-3 pt-10">
            <h2 className="font-italique text-[14px] italic text-rose">Depuis le début</h2>
            {reste.map((e) => entree(e))}
          </section>
        ) : null}

        {!entrees.length ? <p className="t-lecture pt-9 text-creme/70">Rien d’écrit pour l’instant.</p> : null}
      </div>
    </>
  );
}
