import { TIPOS, normalizar, type EntradaCatalogo, type ItemPersonagem, type Melhoria, type Secao } from "./catalogo";
import type { Atributo, Ficha, FichaDetalhes, Pericia, Personagem, Variante } from "./tipos";

/**
 * Ficha em JSON (formato "paratus-ficha", versão 1).
 * O arquivo descreve a ficha; o site confere cada nome com o catálogo e calcula sozinho
 * Defesa, deslocamento, carga e categoria dos itens do catálogo.
 * Seções que o arquivo traz (inventario, habilidades, rituais) SUBSTITUEM as da ficha;
 * seções ausentes ficam como estão.
 */

export const FORMATO = "paratus-ficha";
export const VERSAO = 1;

export type Grau = "destreinado" | "treinado" | "veterano" | "expert";
const BONUS_GRAU: Record<Grau, number> = { destreinado: 0, treinado: 5, veterano: 10, expert: 15 };

export interface PericiaArquivo {
  nome: string;
  atributo?: Atributo;
  grau?: Grau;
  /** Sem grau: bônus total. Com grau: bônus extra somado ao do grau. */
  bonus?: number;
}

export interface FichaArquivo {
  nex?: number;
  pv_max?: number;
  san_max?: number;
  pe_max?: number;
  pd_max?: number | null;
  atributos?: Partial<Record<Atributo, number>>;
  pericias?: PericiaArquivo[];
}

export interface ItemArquivo {
  nome: string;
  quantidade?: number;
  /** Proteção vestida (conta na Defesa). Padrão: vestida. */
  vestido?: boolean;
  nota?: string;
  modificacoes?: string[];
  maldicoes?: string[];
  /** Só para itens que não estão no catálogo. */
  categoria?: string | number;
  espacos?: number;
  descricao?: string;
  paranormal?: boolean;
  tipo?: string;
}

export interface HabilidadeArquivo {
  nome: string;
  /** Também vale na ficha de 50%. */
  na_ficha_50?: boolean;
  /** Nome do item do inventário a que ela se aplica (ex.: A Favorita → "Katana"). */
  alvo?: string;
  nota?: string;
  /** Só para o que não está no catálogo. */
  descricao?: string;
  tipo?: string;
}

export interface Arquivo {
  formato?: string;
  versao?: number;
  personagem?: { nome?: string; classe?: string; trilha?: string; origem?: string };
  fichas?: Partial<Record<Variante, FichaArquivo>>;
  inventario?: ItemArquivo[];
  habilidades?: HabilidadeArquivo[];
  rituais?: HabilidadeArquivo[];
}

/** Perícias do livro e o atributo de cada uma. */
export const PERICIAS: Record<string, Atributo> = {
  Acrobacia: "AGI", Adestramento: "PRE", Artes: "PRE", Atletismo: "FOR", Atualidades: "INT", Ciências: "INT",
  Crime: "AGI", Diplomacia: "PRE", Enganação: "PRE", Fortitude: "VIG", Furtividade: "AGI", Iniciativa: "AGI",
  Intimidação: "PRE", Intuição: "PRE", Investigação: "INT", Luta: "FOR", Medicina: "INT", Ocultismo: "INT",
  Percepção: "PRE", Pilotagem: "AGI", Pontaria: "AGI", Profissão: "INT", Reflexos: "AGI", Religião: "PRE",
  Sobrevivência: "INT", Tática: "INT", Tecnologia: "INT", Vontade: "PRE",
};
const ATRIBUTOS: Atributo[] = ["AGI", "FOR", "INT", "PRE", "VIG"];

// ------------------------------------------------------------------ leitura e validação

export interface Leitura {
  arquivo: Arquivo | null;
  erros: string[];
  avisos: string[];
}

const ehObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const ehInt = (x: unknown) => typeof x === "number" && Number.isInteger(x);

export function lerArquivo(texto: string): Leitura {
  const erros: string[] = [];
  const avisos: string[] = [];
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto.replace(/^﻿/, ""));
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    return { arquivo: null, erros: [`O arquivo não é um JSON válido. ${m}`.trim()], avisos };
  }
  if (!ehObj(bruto)) return { arquivo: null, erros: ["O arquivo precisa ser um objeto JSON ({ … })."], avisos };
  const a = bruto as Arquivo & Record<string, unknown>;

  if (a.formato && a.formato !== FORMATO) avisos.push(`"formato" é "${String(a.formato)}"; o esperado é "${FORMATO}". Vou tentar ler mesmo assim.`);
  if (a.versao && a.versao !== VERSAO) avisos.push(`Arquivo da versão ${String(a.versao)}; o site lê a versão ${VERSAO}.`);

  const conhecidas = ["formato", "versao", "personagem", "fichas", "inventario", "habilidades", "rituais", "$schema", "_comentario"];
  for (const k of Object.keys(a)) {
    if (["defesa", "deslocamento", "carga"].includes(k)) avisos.push(`"${k}" foi ignorado: o site calcula sozinho.`);
    else if (!conhecidas.includes(k)) avisos.push(`Campo "${k}" não faz parte do formato e foi ignorado.`);
  }

  if (a.personagem != null) {
    if (!ehObj(a.personagem)) erros.push(`"personagem" precisa ser um objeto.`);
    else for (const k of ["nome", "classe", "trilha", "origem"] as const)
      if (a.personagem[k] != null && typeof a.personagem[k] !== "string") erros.push(`personagem.${k} precisa ser texto.`);
  }

  if (a.fichas != null) {
    if (!ehObj(a.fichas)) erros.push(`"fichas" precisa ser um objeto com "99" e/ou "50".`);
    else {
      for (const k of Object.keys(a.fichas)) if (k !== "99" && k !== "50") erros.push(`fichas."${k}" não existe: use "99" ou "50".`);
      for (const v of ["99", "50"] as Variante[]) {
        const f = (a.fichas as Record<string, unknown>)[v];
        if (f == null) continue;
        validarFicha(f, `fichas.${v}`, erros, avisos);
      }
    }
  }

  for (const s of ["inventario", "habilidades", "rituais"] as const) {
    const lista = a[s];
    if (lista == null) continue;
    if (!Array.isArray(lista)) {
      erros.push(`"${s}" precisa ser uma lista ([ … ]).`);
      continue;
    }
    lista.forEach((x, i) => {
      const onde = `${s}[${i}]`;
      if (typeof x === "string") {
        (lista as unknown[])[i] = { nome: x }; // aceita só o nome
        return;
      }
      if (!ehObj(x)) return erros.push(`${onde} precisa ser um objeto ou um nome.`);
      if (typeof x.nome !== "string" || !x.nome.trim()) erros.push(`${onde}.nome é obrigatório.`);
      if (x.quantidade != null && (!ehInt(x.quantidade) || (x.quantidade as number) < 1)) erros.push(`${onde}.quantidade precisa ser um inteiro a partir de 1.`);
      if (x.espacos != null && typeof x.espacos !== "number") erros.push(`${onde}.espacos precisa ser número.`);
      for (const k of ["modificacoes", "maldicoes"])
        if (x[k] != null && (!Array.isArray(x[k]) || (x[k] as unknown[]).some((m) => typeof m !== "string"))) erros.push(`${onde}.${k} precisa ser uma lista de nomes.`);
      if (x.defesa != null) avisos.push(`${onde}.defesa foi ignorado: a Defesa vem do catálogo ou do ajuste da ficha.`);
    });
  }

  return { arquivo: erros.length ? null : (a as Arquivo), erros, avisos };
}

function validarFicha(f: unknown, onde: string, erros: string[], avisos: string[]) {
  if (!ehObj(f)) return erros.push(`${onde} precisa ser um objeto.`);
  if (f.nex != null) {
    if (!ehInt(f.nex) || (f.nex as number) < 0 || (f.nex as number) > 99) erros.push(`${onde}.nex precisa ser um inteiro de 0 a 99.`);
    else if ((f.nex as number) % 5 !== 0 && f.nex !== 99) avisos.push(`${onde}.nex = ${f.nex} não é múltiplo de 5.`);
  }
  for (const k of ["pv_max", "san_max", "pe_max"]) if (f[k] != null && (!ehInt(f[k]) || (f[k] as number) < 0)) erros.push(`${onde}.${k} precisa ser um inteiro ≥ 0.`);
  if (f.pd_max != null && (!ehInt(f.pd_max) || (f.pd_max as number) < 0)) erros.push(`${onde}.pd_max precisa ser um inteiro ≥ 0 ou null.`);
  for (const k of ["defesa", "deslocamento", "defesa_ajuste", "deslocamento_ajuste", "carga"])
    if (f[k] != null) avisos.push(`${onde}.${k} foi ignorado: o site calcula Defesa e deslocamento (o ajuste manual fica na ficha).`);
  if (f.atributos != null) {
    if (!ehObj(f.atributos)) erros.push(`${onde}.atributos precisa ser um objeto ({"AGI": 2, …}).`);
    else
      for (const [k, v] of Object.entries(f.atributos)) {
        if (!ATRIBUTOS.includes(k as Atributo)) erros.push(`${onde}.atributos."${k}" não existe: use AGI, FOR, INT, PRE e VIG.`);
        else if (!ehInt(v) || (v as number) < 0 || (v as number) > 10) erros.push(`${onde}.atributos.${k} precisa ser um inteiro de 0 a 10.`);
      }
  }
  if (f.pericias != null) {
    if (!Array.isArray(f.pericias)) erros.push(`${onde}.pericias precisa ser uma lista.`);
    else
      f.pericias.forEach((p, i) => {
        const o = `${onde}.pericias[${i}]`;
        if (!ehObj(p) || typeof p.nome !== "string" || !p.nome.trim()) return erros.push(`${o} precisa ter "nome".`);
        if (p.atributo != null && !ATRIBUTOS.includes(p.atributo as Atributo)) erros.push(`${o}.atributo "${String(p.atributo)}" não existe.`);
        if (p.grau != null && !(String(p.grau) in BONUS_GRAU)) erros.push(`${o}.grau precisa ser destreinado, treinado, veterano ou expert.`);
        if (p.bonus != null && !ehInt(p.bonus)) erros.push(`${o}.bonus precisa ser inteiro.`);
      });
  }
}

// ------------------------------------------------------------------ conferência com o catálogo

export interface ForaDoCatalogo {
  secao: Secao;
  nome: string;
  /** Onde aparece (ex.: "modificação de Katana"). */
  onde?: string;
  sugestao?: EntradaCatalogo;
}

export interface Plano {
  /** Pacote para a função importar_ficha. */
  pacote: Record<string, unknown>;
  fora: ForaDoCatalogo[];
  periciasDesconhecidas: string[];
  alvosPerdidos: string[];
  resumo: { variante: Variante; nex?: number; pv?: number; san?: number; pe?: number; pd?: number | null; pericias?: number }[];
  secoes: { secao: Secao; atual: number; novo: number }[];
  /** Itens do inventário (com categoria) para conferir a patente. */
  inventario: { nome: string; categoria: number | null; espacos: number; quantidade: number }[];
}

function chave(n: string) {
  return normalizar(n).replace(/\s+/g, " ").trim();
}
function semParenteses(n: string) {
  return chave(n).replace(/\s*\(.*?\)\s*/g, " ").trim();
}

/** Parecença 0–1 por pares de letras (para sugerir "você quis dizer…"). */
function parecenca(a: string, b: string) {
  const pares = (s: string) => {
    const m = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) m.set(s.slice(i, i + 2), (m.get(s.slice(i, i + 2)) ?? 0) + 1);
    return m;
  };
  const x = pares(a);
  const y = pares(b);
  let comum = 0;
  for (const [k, v] of x) comum += Math.min(v, y.get(k) ?? 0);
  const total = Math.max(1, a.length - 1 + b.length - 1);
  return (2 * comum) / total;
}

export function criarBusca(catalogo: EntradaCatalogo[]) {
  const porTipo = (tipos: (e: EntradaCatalogo) => boolean) => {
    const lista = catalogo.filter(tipos);
    // itens da mesa primeiro (a mesa pode ter a própria versão)
    lista.sort((a, b) => Number(!!b.mesa_id) - Number(!!a.mesa_id));
    const exato = new Map<string, EntradaCatalogo>();
    const solto = new Map<string, EntradaCatalogo>();
    for (const e of lista) {
      if (!exato.has(chave(e.nome))) exato.set(chave(e.nome), e);
      if (!solto.has(semParenteses(e.nome))) solto.set(semParenteses(e.nome), e);
    }
    return (nome: string): { achou?: EntradaCatalogo; sugestao?: EntradaCatalogo } => {
      const k = chave(nome);
      const achou = exato.get(k) ?? solto.get(semParenteses(nome));
      if (achou) return { achou };
      let melhor: EntradaCatalogo | undefined;
      let nota = 0;
      for (const e of lista) {
        const p = parecenca(k, chave(e.nome));
        if (p > nota) {
          nota = p;
          melhor = e;
        }
      }
      return { sugestao: nota >= 0.72 ? melhor : undefined };
    };
  };
  const da = (s: Secao) => (e: EntradaCatalogo) => TIPOS[e.tipo]?.secao === s && e.tipo !== "modificacao" && e.tipo !== "maldicao";
  return {
    inventario: porTipo(da("inventario")),
    habilidades: porTipo(da("habilidades")),
    rituais: porTipo(da("rituais")),
    modificacao: porTipo((e) => e.tipo === "modificacao"),
    maldicao: porTipo((e) => e.tipo === "maldicao"),
  };
}

const ROMANO: Record<string, number> = { "0": 0, I: 1, II: 2, III: 3, IV: 4, V: 5 };
function numCategoria(c: unknown): number | null {
  if (c == null || c === "") return null;
  if (typeof c === "number") return c;
  const t = String(c).trim().toUpperCase();
  return t in ROMANO ? ROMANO[t] : Number.isFinite(Number(t)) ? Number(t) : null;
}
const ROMANOS = ["0", "I", "II", "III", "IV", "V"];

/**
 * Confere o arquivo com o catálogo e monta o pacote.
 * `usarSugestao`: nomes "fora do catálogo" que o jogador aceitou trocar pela sugestão.
 * `incluirFora`: importa o que não está no catálogo como item livre (senão fica de fora).
 */
export function planejar(
  a: Arquivo,
  catalogo: EntradaCatalogo[],
  atuais: ItemPersonagem[],
  opcoes: { usarSugestao?: Set<string>; incluirFora?: boolean } = {},
): Plano {
  const busca = criarBusca(catalogo);
  const fora: ForaDoCatalogo[] = [];
  const periciasDesconhecidas: string[] = [];
  const alvosPerdidos: string[] = [];
  const incluirFora = opcoes.incluirFora ?? true;
  const aceitar = opcoes.usarSugestao ?? new Set<string>();
  const idFora = (secao: string, nome: string, onde?: string) => `${secao}|${onde ?? ""}|${nome}`;

  const achar = (onde: keyof ReturnType<typeof criarBusca>, secao: Secao, nome: string, contexto?: string) => {
    const r = busca[onde](nome);
    if (r.achou) return r.achou;
    if (r.sugestao && aceitar.has(idFora(secao, nome, contexto))) return r.sugestao;
    fora.push({ secao, nome, onde: contexto, sugestao: r.sugestao });
    return undefined;
  };

  // fichas
  const fichas: Record<string, unknown> = {};
  const resumo: Plano["resumo"] = [];
  for (const v of ["99", "50"] as Variante[]) {
    const f = a.fichas?.[v];
    if (!f) continue;
    const saida: Record<string, unknown> = {};
    for (const k of ["nex", "pv_max", "san_max", "pe_max"] as const) if (f[k] != null) saida[k] = f[k];
    if ("pd_max" in f) saida.pd_max = f.pd_max ?? null;
    if (f.atributos) saida.atributos = Object.fromEntries(ATRIBUTOS.map((k) => [k, f.atributos?.[k] ?? 0]));
    if (f.pericias) {
      const lista: Pericia[] = [];
      for (const p of f.pericias) {
        const base = Object.keys(PERICIAS).find((n) => chave(n) === chave(p.nome.replace(/\s*\(.*\)$/, "")));
        if (!base) periciasDesconhecidas.push(`${p.nome} (ficha ${v}%)`);
        const nome = base && !/\(/.test(p.nome) ? base : p.nome.trim();
        const bonus = p.grau ? BONUS_GRAU[p.grau] + (p.bonus ?? 0) : (p.bonus ?? 5);
        lista.push({ nome, atributo: p.atributo ?? (base ? PERICIAS[base] : "INT"), bonus });
      }
      saida.pericias = lista;
    }
    fichas[v] = saida;
    resumo.push({ variante: v, nex: f.nex, pv: f.pv_max, san: f.san_max, pe: f.pe_max, pd: f.pd_max, pericias: f.pericias?.length });
  }

  // itens
  const itens: Record<string, unknown>[] = [];
  const nomesInventario = new Map<string, string>(); // nome normalizado → chave do item
  const inventario: Plano["inventario"] = [];
  let n = 0;

  for (const x of a.inventario ?? []) {
    const e = achar("inventario", "inventario", x.nome);
    if (!e && !incluirFora) continue;
    const d = (e?.dados ?? {}) as Record<string, unknown>;
    const melhorias: Melhoria[] = [];
    for (const [lista, tipo] of [[x.modificacoes, "modificacao"], [x.maldicoes, "maldicao"]] as const) {
      for (const m of lista ?? []) {
        const em = achar(tipo, "inventario", m, `${tipo === "modificacao" ? "modificação" : "maldição"} de ${x.nome}`);
        if (!em && !incluirFora) continue;
        melhorias.push({
          id: crypto.randomUUID(),
          catalogo_id: em?.id ?? null,
          nome: em?.nome ?? m,
          tipo,
          efeito: em?.resumo ?? "",
          elemento: (em?.dados.elemento as string) ?? null,
        } as Melhoria);
      }
    }
    const tipo = e?.tipo ?? x.tipo ?? (x.paranormal ? "item_amaldicoado" : "item");
    const categoria = e ? (d.categoria != null ? String(d.categoria) : null) : x.categoria != null ? (ROMANOS[numCategoria(x.categoria) ?? -1] ?? String(x.categoria)) : null;
    const espacos = e ? (d.espacos != null && Number.isFinite(Number(d.espacos)) ? Number(d.espacos) : null) : (x.espacos ?? null);
    const k = `i${n++}`;
    nomesInventario.set(chave(x.nome), k);
    if (e) nomesInventario.set(chave(e.nome), k);
    const vestivel = tipo === "protecao" || d.defesa != null;
    itens.push({
      chave: k,
      secao: "inventario",
      catalogo_id: e?.id ?? null,
      tipo,
      nome: e?.nome ?? x.nome.trim(),
      resumo: e?.resumo ?? x.descricao ?? "",
      categoria,
      espacos,
      quantidade: x.quantidade ?? 1,
      nota: x.nota ?? "",
      equipado: vestivel ? (x.vestido ?? true) : false,
      melhorias,
    });
    inventario.push({
      nome: e?.nome ?? x.nome,
      categoria: categoria != null ? (numCategoria(categoria) ?? 0) + melhorias.length : null,
      espacos: Number(espacos) || 0,
      quantidade: x.quantidade ?? 1,
    });
  }

  for (const secao of ["habilidades", "rituais"] as const) {
    for (const h of a[secao] ?? []) {
      const e = achar(secao, secao, h.nome);
      if (!e && !incluirFora) continue;
      const k = `i${n++}`;
      let alvo: string | null = null;
      if (h.alvo) {
        alvo = nomesInventario.get(chave(h.alvo)) ?? null;
        if (!alvo) alvosPerdidos.push(`${h.nome} → "${h.alvo}" (não está no inventário do arquivo)`);
      }
      itens.push({
        chave: k,
        secao,
        catalogo_id: e?.id ?? null,
        tipo: e?.tipo ?? h.tipo ?? (secao === "rituais" ? "ritual" : null),
        nome: e?.nome ?? h.nome.trim(),
        resumo: e?.resumo ?? h.descricao ?? "",
        categoria: null,
        espacos: null,
        quantidade: 1,
        nota: h.nota ?? "",
        equipado: false,
        na_ficha_50: !!h.na_ficha_50,
        melhorias: [],
        alvo,
      });
    }
  }

  const secoesTrazidas = (["inventario", "habilidades", "rituais"] as const).filter((s) => Array.isArray(a[s]));
  const pacote: Record<string, unknown> = {
    personagem: a.personagem ?? null,
    fichas,
    secoes: secoesTrazidas,
    itens,
  };
  const secoes = secoesTrazidas.map((s) => ({
    secao: s as Secao,
    atual: atuais.filter((i) => i.secao === s).length,
    novo: itens.filter((i) => i.secao === s).length,
  }));
  return { pacote, fora, periciasDesconhecidas, alvosPerdidos, resumo, secoes, inventario };
}

export function idDoFora(f: ForaDoCatalogo) {
  return `${f.secao}|${f.onde ?? ""}|${f.nome}`;
}

// ------------------------------------------------------------------ exportar

export function exportarFicha(
  p: Personagem,
  fichas: Ficha[],
  detalhes: FichaDetalhes[],
  itens: ItemPersonagem[],
  porId: Map<string, EntradaCatalogo>,
): Arquivo {
  const grau = (b: number): { grau: Grau; bonus?: number } | { bonus: number } => {
    const g = (Object.entries(BONUS_GRAU) as [Grau, number][]).reverse().find(([, v]) => b >= v && v > 0);
    if (!g) return { bonus: b };
    return b - g[1] ? { grau: g[0], bonus: b - g[1] } : { grau: g[0] };
  };
  const arq: Arquivo = {
    formato: FORMATO,
    versao: VERSAO,
    personagem: { nome: p.nome, classe: p.classe ?? "", trilha: p.trilha ?? "", origem: p.origem ?? "" },
    fichas: {},
  };
  for (const v of ["99", "50"] as Variante[]) {
    const f = fichas.find((x) => x.personagem_id === p.id && x.variante === v);
    const d = detalhes.find((x) => x.personagem_id === p.id && x.variante === v);
    if (!f && !d) continue;
    arq.fichas![v] = {
      nex: f?.nex ?? 0,
      pv_max: f?.pv_max ?? 0,
      san_max: f?.san_max ?? 0,
      pe_max: f?.pe_max ?? 0,
      ...(f?.pd_max != null ? { pd_max: f.pd_max } : {}),
      atributos: { ...(d?.atributos ?? {}) },
      pericias: (d?.pericias ?? []).map((x) => ({
        nome: x.nome,
        ...(PERICIAS[x.nome] && PERICIAS[x.nome] === x.atributo ? {} : { atributo: x.atributo }),
        ...grau(x.bonus),
      })),
    };
  }
  const meus = itens.filter((i) => i.personagem_id === p.id);
  const nomePorId = new Map(meus.map((i) => [i.id, i.nome]));
  arq.inventario = meus
    .filter((i) => i.secao === "inventario")
    .map((i) => {
      const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
      const mods = (i.melhorias ?? []).filter((m) => m.tipo === "modificacao").map((m) => m.nome);
      const mal = (i.melhorias ?? []).filter((m) => m.tipo === "maldicao").map((m) => m.nome);
      const vestivel = (c?.tipo ?? i.tipo) === "protecao" || c?.dados.defesa != null;
      return {
        nome: i.nome,
        ...(i.quantidade > 1 ? { quantidade: i.quantidade } : {}),
        ...(vestivel ? { vestido: !!i.equipado } : {}),
        ...(i.nota ? { nota: i.nota } : {}),
        ...(mods.length ? { modificacoes: mods } : {}),
        ...(mal.length ? { maldicoes: mal } : {}),
        ...(!c
          ? {
              ...(i.categoria ? { categoria: i.categoria } : {}),
              ...(i.espacos != null ? { espacos: Number(i.espacos) } : {}),
              ...(i.resumo ? { descricao: i.resumo } : {}),
              ...(i.tipo ? { tipo: i.tipo } : {}),
            }
          : {}),
      };
    });
  for (const s of ["habilidades", "rituais"] as const) {
    arq[s] = meus
      .filter((i) => i.secao === s)
      .map((i) => ({
        nome: i.nome,
        ...(i.na_ficha_50 ? { na_ficha_50: true } : {}),
        ...(i.alvo_id && nomePorId.get(i.alvo_id) ? { alvo: nomePorId.get(i.alvo_id) } : {}),
        ...(i.nota ? { nota: i.nota } : {}),
        ...(!i.catalogo_id ? { ...(i.resumo ? { descricao: i.resumo } : {}), ...(i.tipo ? { tipo: i.tipo } : {}) } : {}),
      }));
  }
  return arq;
}

/** Arquivo de exemplo, com tudo que o formato aceita. */
export const MODELO: Arquivo & { _comentario: string; $schema: string } = {
  $schema: "https://paratus-three.vercel.app/ficha-paratus.schema.json",
  _comentario:
    "Modelo de ficha do Paratus. Defesa, deslocamento e carga NÃO entram: o site calcula. Seções que você incluir (inventario, habilidades, rituais) substituem as da ficha; as que tirar ficam como estão. Nomes são conferidos com o catálogo; o que não existir aparece como 'fora do catálogo' antes de importar.",
  formato: FORMATO,
  versao: VERSAO,
  personagem: { nome: "Agente Exemplo", classe: "Combatente", trilha: "Aniquilador", origem: "Militar" },
  fichas: {
    "99": {
      nex: 35,
      pv_max: 44,
      san_max: 24,
      pe_max: 9,
      atributos: { AGI: 3, FOR: 2, INT: 1, PRE: 1, VIG: 2 },
      pericias: [
        { nome: "Luta", grau: "veterano" },
        { nome: "Reflexos", grau: "treinado" },
        { nome: "Pontaria", grau: "treinado", bonus: 2 },
        { nome: "Profissão (mecânico)", atributo: "INT", grau: "treinado" },
      ],
    },
    "50": {
      nex: 35,
      pv_max: 30,
      san_max: 16,
      pe_max: 5,
      atributos: { AGI: 2, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
      pericias: [{ nome: "Luta", grau: "treinado" }],
    },
  },
  inventario: [
    { nome: "Katana", modificacoes: ["Certeira"] },
    { nome: "Proteção leve", vestido: true },
    { nome: "Granada de fragmentação", quantidade: 2 },
    { nome: "Relógio do avô", categoria: "I", espacos: 0.5, descricao: "Item inventado pela mesa (fora do catálogo).", paranormal: true },
  ],
  habilidades: [
    { nome: "A Favorita", alvo: "Katana", na_ficha_50: true },
    { nome: "Técnica Letal" },
  ],
  rituais: [{ nome: "Amaldiçoar Arma" }],
};
