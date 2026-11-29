import { Accueil } from "@/components/espace/Accueil";
import { InvitationInstallation } from "@/components/espace/InvitationInstallation";
import { Pied } from "@/components/espace/Pied";
import { exigerCliente } from "@/lib/auth";
import { chargerAccueil } from "@/lib/db/accueil";

export const metadata = { title: "Ton espace" };

// L'accueil : la prochaine séance, ce qu'il y a à faire d'ici là, ses séances (docs/REFONTE-PAR-SEANCE.md, 5.1).
export default async function MonEspace() {
  const profil = await exigerCliente();
  const donnees = await chargerAccueil(profil.id, new Date());
  return (
    <>
      <Accueil prenom={profil.prenom} donnees={donnees} liens={{ relire: (id) => `/espace/seance/${id}`, carnet: "/espace/carnet", ressources: "/espace/ressources" }} />
      <InvitationInstallation />
      <Pied />
    </>
  );
}
