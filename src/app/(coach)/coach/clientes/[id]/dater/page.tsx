import { redirect } from "next/navigation";

// Ancienne saisie en série (« Dater et nommer ») : remplacée par la suite en cinq étapes.
// Les séances passées, leurs dates et leurs mots se retrouvent dans la fiche, onglet Avant.
export default async function AncienneAdresse({ params }: PageProps<"/coach/clientes/[id]/dater">) {
  const { id } = await params;
  redirect(`/coach/clientes/${id}?onglet=avant`);
}
