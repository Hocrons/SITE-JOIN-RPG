import { CATEGORIAS_ARMA, type CategoriaArma } from "@/lib/catalogo";

export function IconeArma({ categoria, tamanho = 16, className = "" }: { categoria: CategoriaArma; tamanho?: number; className?: string }) {
  const c = CATEGORIAS_ARMA.find((x) => x.id === categoria)!;
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} role="img" aria-label={c.nome}>
      <title>{c.nome}</title>
      <path d={c.icone} />
    </svg>
  );
}
