import { categoriaFinal, normalizar, type EntradaCatalogo, type ItemPersonagem } from "./catalogo";
import type { Atributo } from "./tipos";

/**
 * Efeitos de trilhas e poderes sobre a ficha.
 * Cada habilidade é reconhecida pelo nome do item na seção "Habilidades e poderes",
 * então ela só vale depois que o jogador a adiciona (ou seja, quando chega no NEX).
 * Habilidades que valem para um item escolhido guardam a escolha em `alvo_id`.
 */

export type PedeAlvo = "arma";

interface Regra {
  /** Precisa que o jogador escolha um item. */
  alvo?: PedeAlvo;
  /** Usa o alvo de outra habilidade (ex.: Técnica Secreta usa a arma de A Favorita). */
  alvoDe?: string;
  /** Texto do que o sistema faz sozinho. */
  automatico?: string;
  /** Algo que o sistema não calcula (valor fixo da ficha, escolha por ataque etc.). */
  lembrete?: string;
}

const REGRAS: Record<string, Regra> = {
  "a favorita": { alvo: "arma", automatico: "Categoria da arma favorita –I." },
  "tecnica secreta": { alvoDe: "a favorita", automatico: "Categoria da favorita –II. Na aba Dados: Destruidor, 2 PE para +1 no multiplicador da favorita.", lembrete: "Amplo: 2 PE para atingir uma área." },
  "tecnica sublime": { alvoDe: "a favorita", automatico: "Na aba Dados: Letal, 2 PE para +2 na margem da favorita (+5 se usado duas vezes).", lembrete: "Perfurante: ignora 5 de RD." },
  "maquina de matar": { alvoDe: "a favorita", automatico: "Categoria da favorita –III, +2 na margem e +1 dado de dano." },
  "tecnica letal": { automatico: "+2 na margem de ameaça das armas corpo a corpo." },
  "potencia maxima": { lembrete: "Bônus do Ataque Especial corpo a corpo dobrados." },
  "mira de elite": { automatico: "Soma Intelecto no dano das armas de balas longas." },
  "atirar para matar": { automatico: "Crítico com arma de fogo causa dano máximo, sem rolar." },
  "golpe de sorte": { automatico: "+1 na margem de ameaça dos seus ataques.", lembrete: "Com afinidade: +1 no multiplicador de crítico (confira)." },
  "disparo letal": { automatico: "Na aba Dados: depois de mirar, 1 PE para +2 na margem do próximo ataque à distância." },
  "tiro intuitivo": { automatico: "Na aba Dados: sem mirar, 2 PE para +2 na margem do ataque à distância." },
  "disparo da morte": { automatico: "Na aba Dados: 3 PE para +2 na margem do ataque com arma de fogo ou de disparo." },
  "alvo-prioritario": { lembrete: "5 PE marca um alvo: VD até 200 zera com qualquer dano; acima disso, +5 na margem contra ele." },
  "ataque furtivo": { lembrete: "Contra alvo desprevenido ou flanqueado, 1 PE: dano furtivo extra." },
  "lamina maldita": { alvo: "arma", automatico: "Ataca com Ocultismo usando a arma escolhida (amaldiçoada)." },
  "inventario otimizado": { automatico: "Carga calculada com Força + Intelecto." },
  "inventario organizado": { automatico: "Soma Intelecto na carga; itens de 0,5 espaço ocupam 0,25." },
  mochileiro: { automatico: "+5 espaços de carga." },
  mascate: { automatico: "+5 espaços de carga." },
  // Valores que ficam fixos na ficha: o sistema só lembra de conferir.
  "casca grossa": { lembrete: "+1 PV a cada 5% de NEX: confira o PV máximo." },
  "vitalidade reforcada": { lembrete: "+1 PV a cada 5% de NEX e +2 em Fortitude: confira PV e perícia." },
  "vontade inabalavel": { lembrete: "+1 PE a cada 10% de NEX e +2 em Vontade: confira PE e perícia." },
  "personalidade esoterica": { lembrete: "+3 PE: confira o PE máximo." },
  "a forca do saber": { lembrete: "+1 Intelecto e soma Intelecto no PE: confira atributos e PE." },
  "iniciativa aprimorada": { lembrete: "+5 em Iniciativa: confira a perícia." },
  "mente sa": { lembrete: "+5 em resistências contra efeitos paranormais." },
  inabalavel: { lembrete: "Resistência a dano mental e paranormal 10." },
  "rituais eficientes": { lembrete: "DT dos seus rituais +5." },
  inquebravel: { lembrete: "Machucado: +5 Defesa e resistência 5." },
};

export function chaveHabilidade(nome: string) {
  return normalizar(nome).replace(/\s*\(.*\)\s*$/, "").trim();
}

export function regraDe(nome: string): Regra | undefined {
  return REGRAS[chaveHabilidade(nome)];
}

export interface BonusArma {
  ameaca: number;
  dadoExtra: number;
  fixo: number;
  /** Troca a perícia do ataque. */
  pericia?: { nome: string; atributo: Atributo };
  /** De onde vieram os bônus e lembretes para a hora do ataque. */
  notas: string[];
  favorita: boolean;
  /** Crítico causa dano máximo (Atirar para Matar). */
  critMaximo?: boolean;
}

export interface EfeitosFicha {
  /** Itens que vêm de habilidades com alvo (para mostrar o seletor). */
  comAlvo: { habilidade: ItemPersonagem; pede: PedeAlvo }[];
  /** Habilidade → id do item escolhido (já resolvendo "alvoDe"). */
  alvoDe: (habilidade: ItemPersonagem) => string | null;
  favoritaId: string | null;
  reducaoCategoria: (itemId: string) => { n: number; por: string[] };
  /** Categoria final já com melhorias e reduções de trilha. */
  categoria: (i: ItemPersonagem) => { final: number | null; texto: string | null; reducao: number; por: string[] };
  arma: (i: ItemPersonagem, c: EntradaCatalogo | undefined) => BonusArma;
  carga: { capacidade: number; espacoMeio: number; notas: string[] };
  /** Resumo para a ficha: o que o sistema aplica e o que é só lembrete. */
  ativos: { nome: string; automatico?: string; lembrete?: string; pendente?: string }[];
}

const ROMANOS = ["0", "I", "II", "III", "IV", "V", "VI"];

export function ehCorpoACorpo(c: EntradaCatalogo | undefined) {
  return /corpo a corpo/i.test(String(c?.dados.subtipo ?? ""));
}
export function ehArmaDeFogo(c: EntradaCatalogo | undefined) {
  return /armas? de fogo/i.test(String(c?.dados.subtipo ?? ""));
}
export function usaBalasLongas(c: EntradaCatalogo | undefined, nome = "") {
  if (!c || c.tipo !== "arma") return false;
  return /balas longas/i.test(c.resumo) || /fuzil|metralhadora|rifle|\bdmr\b/i.test(`${c.nome} ${nome}`);
}

export function efeitosDaFicha(
  itens: ItemPersonagem[],
  porId: Map<string, EntradaCatalogo>,
  atributos: Partial<Record<Atributo, number>> = {},
): EfeitosFicha {
  const habilidades = itens.filter((i) => i.secao === "habilidades");
  const tem = new Map<string, ItemPersonagem>();
  for (const h of habilidades) tem.set(chaveHabilidade(h.nome), h);
  const existe = (id: string | null | undefined) => !!id && itens.some((i) => i.id === id && i.secao === "inventario");

  const alvoDe = (h: ItemPersonagem): string | null => {
    const r = regraDe(h.nome);
    if (r?.alvoDe) {
      const base = tem.get(r.alvoDe);
      return base && existe(base.alvo_id) ? base.alvo_id! : null;
    }
    return existe(h.alvo_id) ? h.alvo_id! : null;
  };

  const fav = tem.get("a favorita");
  const favoritaId = fav ? alvoDe(fav) : null;

  // reduções de categoria na favorita: vale a maior
  const redFav = tem.has("maquina de matar") ? 3 : tem.has("tecnica secreta") ? 2 : fav ? 1 : 0;
  const porRed = tem.has("maquina de matar") ? "Máquina de Matar" : tem.has("tecnica secreta") ? "Técnica Secreta" : "A Favorita";

  const reducaoCategoria = (itemId: string) =>
    favoritaId === itemId && redFav ? { n: redFav, por: [porRed] } : { n: 0, por: [] as string[] };

  const categoria = (i: ItemPersonagem) => {
    const doCatalogo = i.catalogo_id ? porId.get(i.catalogo_id)?.dados.categoria : undefined;
    const base = categoriaFinal(i.categoria == null && doCatalogo != null ? { ...i, categoria: String(doCatalogo) } : i);
    const red = reducaoCategoria(i.id);
    if (base.final == null) return { final: null, texto: base.texto, reducao: red.n, por: red.por };
    const final = Math.max(0, base.final - red.n);
    return { final, texto: ROMANOS[final] ?? String(final), reducao: red.n, por: red.por };
  };

  const INT = atributos.INT ?? 0;
  const FOR = atributos.FOR ?? 0;

  const arma = (i: ItemPersonagem, c: EntradaCatalogo | undefined): BonusArma => {
    const b: BonusArma = { ameaca: 0, dadoExtra: 0, fixo: 0, notas: [], favorita: favoritaId === i.id, critMaximo: false };
    const corpo = ehCorpoACorpo(c);
    if (b.favorita) {
      if (tem.has("maquina de matar")) {
        b.ameaca += 2;
        b.dadoExtra += 1;
        b.notas.push("Máquina de Matar: +2 margem, +1 dado");
      }
      if (tem.has("tecnica secreta")) b.notas.push("Técnica Secreta: 2 PE p/ Amplo ou Destruidor");
      if (tem.has("tecnica sublime")) b.notas.push("Técnica Sublime: Letal ou Perfurante");
    }
    if (corpo && tem.has("tecnica letal")) {
      b.ameaca += 2;
      b.notas.push("Técnica Letal: +2 margem");
    }
    if (tem.has("golpe de sorte")) {
      b.ameaca += 1;
      b.notas.push("Golpe de Sorte: +1 margem");
    }
    if (corpo && tem.has("potencia maxima")) b.notas.push("Potência Máxima: Ataque Especial dobrado");
    if (usaBalasLongas(c, i.nome) && tem.has("mira de elite") && INT) {
      b.fixo += INT;
      b.notas.push(`Mira de Elite: +${INT} (Int) no dano`);
    }
    if (ehArmaDeFogo(c) && tem.has("atirar para matar")) {
      b.critMaximo = true;
      b.notas.push("Atirar para Matar: crítico = dano máximo");
    }
    const lamina = tem.get("lamina maldita");
    if (lamina && alvoDe(lamina) === i.id) {
      b.pericia = { nome: "Ocultismo", atributo: "INT" };
      b.notas.push("Lâmina Maldita: ataque com Ocultismo");
    }
    if (tem.has("ataque furtivo")) b.notas.push("Ataque Furtivo se o alvo estiver desprevenido");
    return b;
  };

  // carga
  const notasCarga: string[] = [];
  let base = FOR > 0 ? FOR * 5 : 2;
  if (tem.has("inventario otimizado")) {
    const soma = FOR + INT;
    base = soma > 0 ? soma * 5 : 2;
    notasCarga.push("Inventário Otimizado (For + Int)");
  }
  let extra = 0;
  if (itens.some((i) => normalizar(i.nome) === "mochila militar")) {
    extra += 2;
    notasCarga.push("Mochila militar +2");
  }
  for (const [k, rot] of [["mochileiro", "Mochileiro"], ["mascate", "Mascate"]] as const)
    if (tem.has(k)) {
      extra += 5;
      notasCarga.push(`${rot} +5`);
    }
  if (tem.has("inventario organizado") && INT) {
    extra += INT;
    notasCarga.push(`Inventário Organizado +${INT}`);
  }
  const espacoMeio = tem.has("inventario organizado") ? 0.25 : 0.5;

  const comAlvo = habilidades
    .map((h) => ({ h, r: regraDe(h.nome) }))
    .filter((x) => x.r?.alvo)
    .map((x) => ({ habilidade: x.h, pede: x.r!.alvo! }));

  const ativos = habilidades
    .map((h) => {
      const r = regraDe(h.nome);
      if (!r) return null;
      let pendente: string | undefined;
      if (r.alvo && !alvoDe(h)) pendente = "Escolha a arma";
      if (r.alvoDe && !alvoDe(h)) pendente = "Escolha a arma em A Favorita";
      return { nome: h.nome, automatico: r.automatico, lembrete: r.lembrete, pendente };
    })
    .filter(Boolean) as EfeitosFicha["ativos"];

  return {
    comAlvo,
    alvoDe,
    favoritaId,
    reducaoCategoria,
    categoria,
    arma,
    carga: { capacidade: base + extra, espacoMeio, notas: notasCarga },
    ativos,
  };
}

/** Espaços que um item ocupa, com o efeito de Inventário Organizado em itens de meio espaço. */
export function espacosDoItem(i: ItemPersonagem, espacoMeio: number) {
  const e = Number(i.espacos) || 0;
  return (e === 0.5 ? espacoMeio : e) * Math.max(1, i.quantidade);
}

/* ---------------- Habilidades que se ativam antes de um ataque ---------------- */

/** Que tipo de ataque é, para saber se uma habilidade preparada vale nele. */
export interface TipoAtaque {
  corpo: boolean;
  fogo: boolean;
  disparo: boolean;
  favorita: boolean;
  /** Arma que ganha +5 na margem ao mirar (fuzil de precisão e afins) e o atirador é veterano em Pontaria. */
  miraPrecisa?: boolean;
}

/** Armas com a regra do fuzil de precisão: mirando, veterano em Pontaria ganha +5 na margem. */
export function temMiraDePrecisao(nome: string) {
  return /fuzil de precis|\bdmr\b|marksman|sniper fantasma/.test(normalizar(nome));
}

export interface Preparavel {
  /** Identificador estável (habilidade + efeito). */
  id: string;
  /** Nome do item na ficha que libera o efeito. */
  habilidade: string;
  nome: string;
  /** Custo em PE de cada uso. */
  custo: number;
  /** Aumento da margem de ameaça por número de usos no mesmo ataque (índice 0 = 1 uso). */
  margem?: number[];
  multiplicador?: number;
  /** Quantas vezes pode ser pago para o mesmo ataque. */
  maxVezes: number;
  /** Condição que o sistema não confere sozinho. */
  requisito?: string;
  /** Para quais ataques vale. */
  vale: (a: TipoAtaque) => boolean;
  textoVale: string;
}

const distancia = (a: TipoAtaque) => !a.corpo;

const PREPARAVEIS: (Omit<Preparavel, "habilidade"> & { chave: string; emQualquerSecao?: boolean })[] = [
  { id: "disparo-letal", chave: "disparo letal", nome: "Disparo Letal", custo: 1, margem: [2], maxVezes: 1, requisito: "Só depois de mirar", vale: distancia, textoVale: "próximo ataque à distância" },
  { id: "tiro-intuitivo", chave: "tiro intuitivo", nome: "Tiro Intuitivo", custo: 2, margem: [2], maxVezes: 1, requisito: "Sem ter mirado", vale: distancia, textoVale: "próximo ataque à distância" },
  { id: "disparo-da-morte", chave: "disparo da morte", nome: "Disparo da Morte", custo: 3, margem: [2], maxVezes: 1, vale: (a) => a.fogo || a.disparo, textoVale: "próximo ataque com arma de fogo ou de disparo" },
  { id: "sublime-letal", chave: "tecnica sublime", nome: "Letal (Técnica Sublime)", custo: 2, margem: [2, 5], maxVezes: 2, vale: (a) => a.favorita, textoVale: "próximo ataque com a favorita" },
  { id: "secreta-destruidor", chave: "tecnica secreta", nome: "Destruidor (Técnica Secreta)", custo: 2, multiplicador: 1, maxVezes: 1, vale: (a) => a.favorita, textoVale: "próximo ataque com a favorita" },
  { id: "jasper-letalidade", chave: "jasper", nome: "Letalidade do Ceifador (Jasper)", custo: 2, margem: [2], maxVezes: 1, vale: () => true, textoVale: "próximo ataque", emQualquerSecao: true },
];

const MIRAR: Preparavel = {
  id: "mirar",
  habilidade: "Mirar",
  nome: "Mirar",
  custo: 0,
  margem: [5],
  maxVezes: 1,
  requisito: "Ação de movimento; só vale sendo veterano em Pontaria",
  vale: (a) => !!a.miraPrecisa,
  textoVale: "próximo ataque com fuzil de precisão",
};

/** Efeitos de margem e crítico que a ficha pode ativar antes de atacar. */
export function preparaveisDaFicha(itens: ItemPersonagem[]): Preparavel[] {
  const base = itens.some((i) => i.secao === "inventario" && temMiraDePrecisao(i.nome)) ? [MIRAR] : [];
  return [...base, ...preparaveisDeHabilidades(itens)];
}

function preparaveisDeHabilidades(itens: ItemPersonagem[]): Preparavel[] {
  const nomes = new Map<string, string>();
  for (const i of itens) {
    const k = `${i.secao === "habilidades" ? "h" : "o"}:${chaveHabilidade(i.nome)}`;
    if (!nomes.has(k)) nomes.set(k, i.nome);
  }
  const out: Preparavel[] = [];
  for (const p of PREPARAVEIS) {
    const nome = nomes.get(`h:${p.chave}`) ?? (p.emQualquerSecao ? nomes.get(`o:${p.chave}`) : undefined);
    if (!nome) continue;
    const { chave: _c, emQualquerSecao: _e, ...resto } = p;
    void _c;
    void _e;
    out.push({ ...resto, habilidade: nome });
  }
  return out;
}

/** Uma habilidade já paga, esperando o próximo ataque. */
export interface Preparado {
  id: string;
  vezes: number;
  /** PE (ou PD) pagos, para devolver se cancelar. */
  pago: number;
  campo: "pe_atual" | "pd_atual";
}

/** Soma o que os preparados dão para um ataque e diz quais deles serão gastos. */
export function aplicarPreparados(prep: Preparado[], defs: Preparavel[], ataque: TipoAtaque) {
  let margem = 0;
  let multiplicador = 0;
  const usados: string[] = [];
  const nomes: string[] = [];
  for (const p of prep) {
    const d = defs.find((x) => x.id === p.id);
    if (!d || !d.vale(ataque)) continue;
    const m = d.margem ? d.margem[Math.min(p.vezes, d.margem.length) - 1] ?? 0 : 0;
    margem += m;
    multiplicador += (d.multiplicador ?? 0) * p.vezes;
    usados.push(p.id);
    nomes.push(p.vezes > 1 ? `${d.nome} ×${p.vezes}` : d.nome);
  }
  return { margem, multiplicador, usados, nomes };
}
