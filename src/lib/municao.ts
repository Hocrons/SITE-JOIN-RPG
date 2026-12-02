import { normalizar, type EntradaCatalogo, type ItemPersonagem, type Melhoria } from "./catalogo";

/**
 * Munição das armas.
 * Modificações como Dum dum e Explosiva ficam no pacote de munição, não na arma.
 * Na hora de rolar, a arma soma as melhorias da munição que está usando.
 * Com mais de um pacote compatível, o jogador escolhe qual está carregado
 * (a escolha fica em `alvo_id` da arma).
 */

export type TipoMunicao =
  | "balas curtas"
  | "balas longas"
  | "cartuchos"
  | "flechas"
  | "combustivel"
  | "foguete"
  | "dardos condutores"
  | "granada 40mm";

export const NOME_MUNICAO: Record<TipoMunicao, string> = {
  "balas curtas": "Balas curtas",
  "balas longas": "Balas longas",
  cartuchos: "Cartuchos",
  flechas: "Flechas",
  combustivel: "Combustível",
  foguete: "Foguete",
  "dardos condutores": "Dardos condutores",
  "granada 40mm": "Granada 40mm",
};

// a ordem importa: "submetralhadora" antes de "metralhadora", "pistola taser" antes de "pistola"
const POR_ARMA: [RegExp, TipoMunicao][] = [
  [/taser/, "dardos condutores"],
  [/lanca-chamas|lanca chamas/, "combustivel"],
  [/bazuca/, "foguete"],
  [/lancador de granadas|lanca-granadas|40 ?mm/, "granada 40mm"],
  [/espingarda|escopeta/, "cartuchos"],
  [/submetralhadora/, "balas curtas"],
  [/fuzil|metralhadora|rifle|\bdmr\b|sniper|carabina/, "balas longas"],
  [/pistola|revolver/, "balas curtas"],
  [/\barco\b|besta|balestra/, "flechas"],
];

/** Que munição a arma usa (null = não usa ou não dá para saber). */
export function municaoDaArma(i: Pick<ItemPersonagem, "nome">, c: EntradaCatalogo | undefined): TipoMunicao | null {
  if (c && c.tipo !== "arma") return null;
  const sub = normalizar(String(c?.dados.subtipo ?? ""));
  if (c && !/fogo|disparo|a distancia/.test(sub)) return null;
  const texto = normalizar(`${c?.nome ?? ""} ${i.nome}`);
  for (const [re, tipo] of POR_ARMA) if (re.test(texto)) return tipo;
  return null;
}

/** Que tipo de munição é o item (null = não é munição). */
export function tipoDeMunicao(i: Pick<ItemPersonagem, "nome" | "tipo">, c: EntradaCatalogo | undefined): TipoMunicao | null {
  const n = normalizar(`${c?.nome ?? ""} ${i.nome}`);
  const ehMunicao = c?.tipo === "municao" || i.tipo === "municao" || /^municao/.test(normalizar(c?.resumo ?? ""));
  if (/dardos? condutor/.test(n)) return "dardos condutores";
  if (/granada 40/.test(n)) return "granada 40mm";
  if (/combustivel/.test(n) && (ehMunicao || /muni/.test(normalizar(c?.resumo ?? "")))) return "combustivel";
  if (/foguete/.test(n)) return "foguete";
  if (/cartucho/.test(n)) return "cartuchos";
  if (/flecha|virote/.test(n)) return "flechas";
  if (/balas? longas?|projetil.*longo/.test(n)) return "balas longas";
  if (/balas? curtas?|projetil.*curto/.test(n)) return "balas curtas";
  return null;
}

export interface MunicaoDaArma {
  usa: TipoMunicao | null;
  /** Pacotes na ficha que servem nesta arma. */
  compativeis: ItemPersonagem[];
  /** O pacote que entra na rolagem (null = nenhum ou falta escolher). */
  carregada: ItemPersonagem | null;
  /** Há pacotes diferentes e o jogador ainda não escolheu. */
  falta: boolean;
}

const assinatura = (i: ItemPersonagem) =>
  (i.melhorias ?? [])
    .map((m) => m.nome)
    .sort()
    .join("|") + `#${i.nome}`;

export function municaoCarregada(
  arma: ItemPersonagem,
  c: EntradaCatalogo | undefined,
  itens: ItemPersonagem[],
  porId: Map<string, EntradaCatalogo>,
): MunicaoDaArma {
  const usa = municaoDaArma(arma, c);
  if (!usa) return { usa, compativeis: [], carregada: null, falta: false };
  const compativeis = itens.filter(
    (i) =>
      i.secao === "inventario" &&
      i.id !== arma.id &&
      i.quantidade > 0 &&
      tipoDeMunicao(i, i.catalogo_id ? porId.get(i.catalogo_id) : undefined) === usa,
  );
  const escolhida = compativeis.find((i) => i.id === arma.alvo_id);
  if (escolhida) return { usa, compativeis, carregada: escolhida, falta: false };
  // um pacote só (ou vários iguais): usa sem perguntar
  if (compativeis.length && new Set(compativeis.map(assinatura)).size === 1)
    return { usa, compativeis, carregada: compativeis[0], falta: false };
  return { usa, compativeis, carregada: null, falta: compativeis.length > 1 };
}

/** Melhorias da arma somadas às da munição carregada. Iguais não se acumulam. */
export function melhoriasComMunicao(arma: ItemPersonagem, municao: ItemPersonagem | null): Melhoria[] {
  const daArma = arma.melhorias ?? [];
  if (!municao) return daArma;
  const nomes = new Set(daArma.map((m) => normalizar(m.nome)));
  return [...daArma, ...(municao.melhorias ?? []).filter((m) => !nomes.has(normalizar(m.nome)))];
}
