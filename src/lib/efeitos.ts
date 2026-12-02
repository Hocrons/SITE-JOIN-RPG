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
  operario: { alvo: "arma", automatico: "+1 no ataque, no dano e na margem da arma escolhida." },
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
  /** Bônus fixo e dados de d20 a mais no teste de ataque. */
  ataque: number;
  d20: number;
  /** Dados de dano a mais que não multiplicam no crítico (aliados, poderes). */
  dadosExtras: string[];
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
    const b: BonusArma = { ameaca: 0, dadoExtra: 0, fixo: 0, notas: [], favorita: favoritaId === i.id, critMaximo: false, ataque: 0, d20: 0, dadosExtras: [] };
    const sub = String(c?.dados.subtipo ?? "");
    const fogo = ehArmaDeFogo(c);
    const disparo = /disparo/i.test(sub);
    const taticas = /t[aá]ticas/i.test(sub);
    const improvisada = /improvisad/i.test(`${sub} ${c?.nome ?? ""} ${i.nome}`);
    const AGI = atributos.AGI ?? 0;
    const add = (cond: boolean, nota: string, f: () => void) => {
      if (!cond) return;
      f();
      b.notas.push(nota);
    };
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
    add(corpo && tem.has("golpe pesado"), "Golpe Pesado: +1 dado", () => (b.dadoExtra += 1));
    add(corpo && tem.has("ana"), "Ana: +1 dado", () => (b.dadoExtra += 1));
    add(improvisada && tem.has("especialista em armas improvisadas"), "Armas Improvisadas: +1 dado", () => (b.dadoExtra += 1));
    add(corpo && tem.has("lutador"), "Lutador: +2 no dano", () => (b.fixo += 2));
    add(fogo && tem.has("militar"), "Militar: +2 no dano", () => (b.fixo += 2));
    add(fogo && taticas && tem.has("balistica avancada"), "Balística Avançada: +2 no dano", () => (b.fixo += 2));
    add(taticas && !fogo && (corpo || disparo) && tem.has("ninja urbano"), "Ninja Urbano: +2 no dano", () => (b.fixo += 2));
    add(disparo && !!AGI && tem.has("tiro certeiro"), `Tiro Certeiro: +${AGI} (Agi) no dano`, () => (b.fixo += AGI));
    // avisos para quem procura o bônus e não acha
    if (tem.has("tiro certeiro") && disparo && !AGI) b.notas.push("Tiro Certeiro: Agilidade 0, nada a somar");
    if (tem.has("tiro certeiro") && !disparo && !corpo) b.notas.push("Tiro Certeiro não vale aqui: só em arma de disparo (arco, besta…)");
    const operario = tem.get("operario");
    add(!!operario && alvoDe(operario) === i.id, "Operário: +1 ataque, dano e margem", () => {
      b.ataque += 1;
      b.fixo += 1;
      b.ameaca += 1;
    });
    add(tem.has("jonas aguiar"), "Jonas Aguiar: +1d20 no ataque", () => (b.d20 += 1));
    add(tem.has("drone atirador"), "Drone Atirador: +1d20 no ataque", () => (b.d20 += 1));
    add(corpo && tem.has("tuco"), "Tuco: +1d20 e +1d6", () => {
      b.d20 += 1;
      b.dadosExtras.push("1d6");
    });
    add(tem.has("argano"), "Argano: +1d12", () => b.dadosExtras.push("1d12"));
    add(tem.has("dalmo magno"), "Dalmo Magno: +1d10", () => b.dadosExtras.push("1d10"));
    add(tem.has("kemi"), "Kemi: +3d4", () => b.dadosExtras.push("3d4"));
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
