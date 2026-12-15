import { Bouton, Enveloppe, lienSite, Paragraphe } from "./commun";

// À Cloé, quand une cliente écrit. Le texte lui-même n'est jamais dans l'email : il reste sur la plateforme.
export function ClienteAEcrit({ prenom, clienteId, vocal }: { prenom: string; clienteId: string; vocal: boolean }) {
  const quoi = vocal ? "a laissé un vocal" : "a écrit";
  return (
    <Enveloppe apercu={`${prenom} ${quoi} sur la plateforme`}>
      <Paragraphe>Cloé,</Paragraphe>
      <Paragraphe>
        <strong>{prenom}</strong> {quoi} dans son espace. Tout est sur sa fiche, dans « Ce qu’elle a écrit ».
      </Paragraphe>
      <Bouton href={lienSite(`/coach/clientes/${clienteId}#ecrits`)}>{vocal ? "Écouter et lire" : "Lire"}</Bouton>
      <Paragraphe discret>Tant que tu n’as pas ouvert sa fiche, ses autres textes de la journée ne déclenchent pas de nouvel email.</Paragraphe>
    </Enveloppe>
  );
}
