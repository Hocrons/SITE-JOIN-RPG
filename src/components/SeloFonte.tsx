import { fonteCurta, type GrupoFonte } from "@/lib/catalogo";

const ESTILO: Record<GrupoFonte, string> = {
  livro: "border-marinho/45 bg-marinho/8 text-marinho",
  as: "border-ouro-escuro/55 bg-ouro-claro/25 text-ouro-escuro",
  sah: "border-pd/55 bg-pd/10 text-pd",
  mesa: "border-pv/40 bg-pv/8 text-pv",
  outra: "border-tinta-suave/40 text-tinta-suave",
};

/** Selo pequeno com a origem da regra: Livro, AS 3, SaH ou Mesa. */
export function SeloFonte({ fonte, daMesa, className = "" }: { fonte: string | null | undefined; daMesa?: boolean; className?: string }) {
  if (!fonte && !daMesa) return null;
  const f = fonteCurta(fonte, daMesa);
  return (
    <span
      title={f.titulo}
      className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-px align-middle font-sans text-[0.68rem] font-semibold leading-tight tracking-wide whitespace-nowrap ${ESTILO[f.grupo]} ${className}`}
    >
      {f.sigla}
    </span>
  );
}
