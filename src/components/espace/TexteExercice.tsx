import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CLASSES, reglesExercice } from "@/lib/exercice-rendu";

// L'ampoule dessinée, dans un rond violet, à la place de l'emoji 💡.
function Ampoule() {
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-violet">
      <svg width="20" height="22" viewBox="0 0 20 22">
        <path d="M10 2 a6 6 0 0 1 3.6 10.8 c-.7.6-1.1 1.3-1.1 2.2 h-5 c0-.9-.4-1.6-1.1-2.2 A6 6 0 0 1 10 2 z" fill="none" stroke="#F7BECA" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M7.6 18 h4.8 M8.4 20.4 h3.2" stroke="#F7BECA" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    </span>
  );
}

const COMPOSANTS: Components = {
  p: ({ className, children }) => <p className={className ?? CLASSES.paragraphe}>{children}</p>,
  span: ({ className, children }) => (className === "ampoule" ? <Ampoule /> : <span className={className}>{children}</span>),
  strong: ({ children }) => <strong className="font-semibold text-violet">{children}</strong>,
  em: ({ children }) => <em className="font-italique italic text-violet">{children}</em>,
  h1: ({ children }) => <h3 className={CLASSES.titre}>{children}</h3>,
  h2: ({ children }) => <h3 className={CLASSES.titre}>{children}</h3>,
  h3: ({ className, children }) => <h3 className={className ?? CLASSES.titre}>{children}</h3>,
  h4: ({ children }) => <h3 className={CLASSES.titre}>{children}</h3>,
  ul: ({ className, children }) => <ul className={className ?? "list-disc pl-[18px] text-[17px] leading-[1.65] [&_li]:mb-1.5"}>{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-[22px] text-[17px] leading-[1.65] [&_li]:mb-1.5">{children}</ol>,
  li: ({ className, children }) => <li className={className}>{children}</li>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" className="geste-etendu relative text-rouge underline underline-offset-4">
      {children}
    </a>
  ),
  hr: () => <hr className="border-violet/18" />,
};

// Le texte d'un exercice ouvert (maquettes B-v3) : les règles de src/lib/exercice-rendu.ts.
export function TexteExercice({ children }: { children: string }) {
  return (
    <div className="flex flex-col gap-[18px] text-encre [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm, reglesExercice]} components={COMPOSANTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
