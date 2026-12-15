import path from "node:path";
import { Document, Font, Page, renderToBuffer, StyleSheet, Text } from "@react-pdf/renderer";

// Le PDF du transcript : ivoire et Lora, le même esprit que les notes d'Émilien.
const fichier = (nom: string) => path.join(process.cwd(), "node_modules/@fontsource/lora/files", nom);
Font.register({
  family: "Lora",
  fonts: [
    { src: fichier("lora-latin-400-normal.woff") },
    { src: fichier("lora-latin-400-italic.woff"), fontStyle: "italic" },
    { src: fichier("lora-latin-600-normal.woff"), fontWeight: 600 },
  ],
});
Font.registerHyphenationCallback((mot) => [mot]);

const IVOIRE = "#FAF6EF";
const ENCRE = "#2A2522";
const BRIQUE = "#9B3A26";

const s = StyleSheet.create({
  page: { backgroundColor: IVOIRE, color: ENCRE, fontFamily: "Lora", fontSize: 11, lineHeight: 1.6, paddingTop: 64, paddingBottom: 64, paddingHorizontal: 70 },
  marque: { fontSize: 9, fontStyle: "italic", marginBottom: 26 },
  titre: { fontSize: 26, fontWeight: 600, lineHeight: 1.1 },
  date: { fontSize: 11, fontStyle: "italic", marginTop: 6, marginBottom: 30 },
  tour: { marginBottom: 12 },
  voix: { fontSize: 8.5, fontWeight: 600 },
  // Placé depuis le haut (A4 : 842 points) : avec « bottom », @react-pdf échoue sur les documents de plusieurs pages (« unsupported number »).
  numero: { position: "absolute", top: 796, left: 0, right: 0, textAlign: "center", fontSize: 8.5 },
});

export type TourPdf = { locuteur: string; texte: string; cliente: boolean };

export async function creerPdfTranscript({ prenom, numero, date, tours }: { prenom: string; numero: number; date: string | null; tours: TourPdf[] }) {
  return renderToBuffer(
    <Document title={`${prenom}, séance ${numero}`} author="Blocages & Intuition" language="fr">
      <Page size="A4" style={s.page}>
        <Text style={s.marque}>Blocages &amp; Intuition</Text>
        <Text style={s.titre}>
          {prenom}, séance {numero}
        </Text>
        <Text style={s.date}>{date ?? " "}</Text>
        {tours.map((t, i) => (
          // Le prénom et son texte dans un même bloc : le prénom ne reste jamais seul en bas d'une page.
          <Text key={i} style={t.cliente ? [s.tour, { color: BRIQUE }] : s.tour} orphans={2} widows={2}>
            <Text style={s.voix}>{`${t.locuteur}\n`}</Text>
            {t.texte}
          </Text>
        ))}
        <Text style={s.numero} render={({ pageNumber }) => `${pageNumber}`} fixed />
      </Page>
    </Document>,
  );
}
