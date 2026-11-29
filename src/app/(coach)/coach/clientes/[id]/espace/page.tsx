import Link from "next/link";
import { notFound } from "next/navigation";
import { Accueil } from "@/components/espace/Accueil";
import { exigerEquipe } from "@/lib/auth";
import { chargerAccueil } from "@/lib/db/accueil";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/supabase/types";

export const metadata = { title: "Voir comme elle" };

// Son accueil tel qu'elle le voit (même composant, mêmes données), en aperçu : rien ne s'enregistre.
// Les outils de Cloé sont sur la fiche (onglet « Elle »).
export default async function VoirCommeElle({ params }: PageProps<"/coach/clientes/[id]/espace">) {
  const moi = await exigerEquipe();
  const estCoach = moi.role === "coach";
  const { id } = await params;
  const supabase = await createClient();
  const { data: profil } = await supabase.from("profiles").select("*").eq("id", id).maybeSingle<Profile>();
  if (!profil || profil.role !== "cliente") notFound();
  const donnees = await chargerAccueil(id, new Date());
  return (
    <div className="flex flex-1 flex-col bg-violet">
      <div className="papier flex min-h-[44px] items-center justify-between gap-3 px-[22px] py-1 md:px-10">
        <Link href={`/coach/clientes/${id}`} className="inline-flex min-h-[44px] items-center font-titre text-[14px] font-semibold text-violet">
          ← Fiche de {profil.prenom}
        </Link>
        <span className="text-[14px] text-violet">comme {profil.prenom} le voit, rien ne s’enregistre</span>
      </div>
      <Accueil
        apercu
        prenom={profil.prenom}
        donnees={donnees}
        liens={{ relire: (s) => (estCoach ? `/coach/clientes/${id}/seances/${s}` : `/emilien/seances/${s}`), carnet: null, ressources: `/coach/clientes/${id}?onglet=elle` }}
      />
    </div>
  );
}
