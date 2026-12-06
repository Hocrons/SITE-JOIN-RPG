/**
 * Temas do modo Cinema da ficha. Cada tema é só aparência: os dados da ficha não mudam.
 * Para criar um tema novo: um objeto aqui (cores, fontes, fundo, partículas) e os ornamentos
 * dele em components/cinema/temas/. A especificação de cada tema segue o prompt estrutural
 * (docs/temas-ficha.md).
 *
 * Regra: nenhum tema muda de aparência por estado oculto da ficha.
 */

export type CategoriaTema = "elemento" | "faccao" | "paratus";

export interface CoresTema {
  /** Fundo da página (atrás da imagem). */
  fundo: string;
  /** Painéis. */
  superficie: string;
  superficie2: string;
  borda: string;
  /** Texto sobre os painéis. */
  texto: string;
  textoSuave: string;
  /** Texto direto sobre o fundo escuro (nome, rótulos fora dos painéis). */
  textoFundo: string;
  textoFundoSuave: string;
  destaque: string;
  destaque2: string;
  pv: string;
  san: string;
  pe: string;
  pd: string;
  sucesso: string;
  critico: string;
  perigo: string;
}

export interface TemaFicha {
  id: string;
  nome: string;
  categoria: CategoriaTema;
  clima: string;
  cores: CoresTema;
  fontes: { nome: string; secao: string; corpo: string; numeros: string };
  fundo: {
    /** Imagem para telas largas e para telas em pé (celular). */
    largo: string | null;
    alto: string | null;
    /** Véu por cima da imagem (cor com opacidade) e o reforço atrás das colunas. */
    veu: string;
    reforco: string;
    /** Fundo em CSS quando a imagem não carrega (ou o tema não tem imagem). */
    fallback: string;
  };
  particulas: { cor: string; quantidade: number; duracao: [number, number]; opacidade: [number, number]; tamanho: [number, number] } | null;
}

export const TEMAS_FICHA: TemaFicha[] = [
  {
    id: "paratus-pergaminho",
    nome: "Pergaminho de Paratus",
    categoria: "paratus",
    clima: "Um documento oficial da ilha, escrito à luz de lampião numa noite azul-marinho, com selo de ouro velho.",
    cores: {
      fundo: "#0E1A2E",
      superficie: "#E9DDBF",
      superficie2: "#DCCB9F",
      borda: "#B08A3E",
      texto: "#1B2338",
      textoSuave: "#4B4636",
      textoFundo: "#EDE3C8",
      textoFundoSuave: "#B9B09A",
      destaque: "#D8B45A",
      destaque2: "#23407A",
      pv: "#9E2B25",
      san: "#3F72B5",
      pe: "#E2B13C",
      pd: "#9A7ED1",
      sucesso: "#2F6B3A",
      critico: "#F0C75E",
      perigo: "#8C1C13",
    },
    fontes: {
      nome: '"Cinzel Decorative", "Cinzel", Georgia, serif',
      secao: '"Cinzel", Georgia, serif',
      corpo: '"EB Garamond", Garamond, Georgia, serif',
      numeros: '"Cormorant Garamond", "EB Garamond", Georgia, serif',
    },
    fundo: {
      largo: "/temas/paratus-pergaminho/fundo-largo.webp",
      alto: "/temas/paratus-pergaminho/fundo-alto.webp",
      veu: "rgba(14, 26, 46, 0.55)",
      reforco: "radial-gradient(ellipse 70% 80% at 35% 45%, rgba(14, 26, 46, 0.7), rgba(14, 26, 46, 0) 70%)",
      fallback:
        "radial-gradient(circle at 50% 40%, #16264A 0%, #0E1A2E 70%), linear-gradient(to bottom, transparent 60%, #0A1322)",
    },
    particulas: { cor: "#D8B45A", quantidade: 25, duracao: [18, 30], opacidade: [0.2, 0.5], tamanho: [1, 2] },
  },
];

export const TEMA_PADRAO = "paratus-pergaminho";

export function temaPorId(id: string | null | undefined): TemaFicha {
  return TEMAS_FICHA.find((t) => t.id === id) ?? TEMAS_FICHA.find((t) => t.id === TEMA_PADRAO)!;
}

/** Variáveis CSS do tema (usadas pelas classes .cinema-*). */
export function variaveisTema(t: TemaFicha): Record<string, string> {
  const c = t.cores;
  return {
    "--c-fundo": c.fundo,
    "--c-sup": c.superficie,
    "--c-sup2": c.superficie2,
    "--c-borda": c.borda,
    "--c-texto": c.texto,
    "--c-texto-suave": c.textoSuave,
    "--c-texto-fundo": c.textoFundo,
    "--c-texto-fundo-suave": c.textoFundoSuave,
    "--c-destaque": c.destaque,
    "--c-destaque2": c.destaque2,
    "--c-pv": c.pv,
    "--c-san": c.san,
    "--c-pe": c.pe,
    "--c-pd": c.pd,
    "--c-sucesso": c.sucesso,
    "--c-critico": c.critico,
    "--c-perigo": c.perigo,
    "--f-nome": t.fontes.nome,
    "--f-secao": t.fontes.secao,
    "--f-corpo": t.fontes.corpo,
    "--f-numeros": t.fontes.numeros,
  };
}
