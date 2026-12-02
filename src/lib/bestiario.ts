"use client";

import { useAoVivo } from "./aoVivo";
import { basePersonagem, colocarNoMapa, type ItemBiblioteca } from "./biblioteca";
import type { DadosTokens, Token } from "./tokens";
import { rolarIniciativa } from "./combate";
import { supabase } from "./supabase";
import type { Atributo } from "./tipos";

/** Bestiário do mestre: fichas de ameaças e NPCs no formato do Livro de Regras. */

export type FaccaoBestiario = "imperio" | "rebeliao" | "cidade" | "independentes" | "criaturas";

export const FACCOES_BESTIARIO: { id: FaccaoBestiario; nome: string }[] = [
  { id: "imperio", nome: "Império" },
  { id: "rebeliao", nome: "Rebelião" },
  { id: "cidade", nome: "Cidade" },
  { id: "independentes", nome: "Independentes" },
  { id: "criaturas", nome: "Criaturas" },
];

export type TipoAcao = "padrao" | "movimento" | "completa" | "livre" | "reacao";
export const TIPOS_ACAO: { id: TipoAcao; nome: string }[] = [
  { id: "padrao", nome: "Padrão" },
  { id: "movimento", nome: "Movimento" },
  { id: "completa", nome: "Completa" },
  { id: "livre", nome: "Livre" },
  { id: "reacao", nome: "Reação" },
];

export const TAMANHOS = ["Minúsculo", "Pequeno", "Médio", "Grande", "Enorme", "Colossal"];

export interface AcaoAmeaca {
  tipo: TipoAcao;
  nome: string;
  /** "Corpo a corpo x2", "Médio", "Agredir"… */
  alcance?: string;
  /** Teste de ataque, no formato do livro: "2O+12" ou "2d20+12". */
  teste?: string;
  /** Margem e multiplicador de crítico: "19/x3", "x2". */
  critico?: string;
  dano?: string;
  tipo_dano?: string;
  descricao?: string;
}

export interface FichaAmeaca {
  descritores?: string;
  tamanho?: string;
  presenca?: { dt?: number; dano?: string; imunidade?: string };
  sentidos?: { percepcao?: string; iniciativa?: string; especiais?: string };
  defesa?: number | null;
  testes?: { fortitude?: string; reflexos?: string; vontade?: string };
  pv?: number;
  machucado?: number;
  resistencias?: string;
  vulnerabilidades?: string;
  imunidades?: string;
  atributos?: Partial<Record<Atributo, number>>;
  pericias?: { nome: string; teste: string }[];
  deslocamento?: string;
  acoes?: AcaoAmeaca[];
  habilidades?: { nome: string; descricao: string }[];
}

export interface EntradaBestiario {
  id: string;
  mesa_id: string;
  nome: string;
  tipo: "ameaca" | "npc";
  faccao: FaccaoBestiario;
  vd: number;
  token_chave: string | null;
  ficha: FichaAmeaca;
  nota: string;
  criado_em: string;
  atualizado_em: string;
}

export interface TokenAmeaca {
  token_id: string;
  mesa_id: string;
  bestiario_id: string | null;
  pv_atual: number;
  pv_max: number;
}

type L<T> = T & Record<string, unknown>;

export function useBestiario(mesaId: string | null | undefined) {
  const r = useAoVivo<L<EntradaBestiario>>("bestiario", mesaId, {
    chave: (e) => String(e.id),
    ordenar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
  });
  async function salvar(e: Partial<EntradaBestiario> & { id?: string }) {
    const sb = supabase();
    const { id, criado_em: _c, atualizado_em: _a, ...campos } = e as EntradaBestiario;
    void _c;
    void _a;
    const res = id
      ? await sb.from("bestiario").update(campos).eq("id", id).select().single()
      : await sb.from("bestiario").insert({ ...campos, mesa_id: mesaId }).select().single();
    if (res.error) throw new Error(res.error.message.includes("bestiario") && res.error.code === "42P01" ? "Rode a migração 0035 no Supabase." : res.error.message);
    const nova = res.data as L<EntradaBestiario>;
    r.setLinhas((l) => (l.some((x) => x.id === nova.id) ? l.map((x) => (x.id === nova.id ? nova : x)) : [...l, nova]));
    return nova as EntradaBestiario;
  }
  async function apagar(id: string) {
    r.setLinhas((l) => l.filter((x) => x.id !== id));
    const { error } = await supabase().from("bestiario").delete().eq("id", id);
    if (error) {
      r.recarregar();
      throw new Error(error.message);
    }
  }
  return { ...r, entradas: r.linhas as EntradaBestiario[], salvar, apagar };
}

export function useTokensAmeaca(mesaId: string | null | undefined) {
  const r = useAoVivo<L<TokenAmeaca>>("tokens_ameaca", mesaId, { chave: (t) => String(t.token_id) });
  async function mudarPV(token_id: string, pv_atual: number) {
    r.setLinhas((l) => l.map((x) => (x.token_id === token_id ? { ...x, pv_atual } : x)));
    const { error } = await supabase().from("tokens_ameaca").update({ pv_atual }).eq("token_id", token_id);
    if (error) r.recarregar();
  }
  return { ...r, porToken: new Map(r.linhas.map((t) => [t.token_id, t as TokenAmeaca])), mudarPV };
}

// ------------------------------------------------------------------ dados no formato do livro

/** "2O+12" / "2d20+12" → "2d20kh1+12" (no livro, vários d20 = fica com o maior). */
export function expressaoDoLivro(teste: string): string | null {
  const t = teste.replace(/\s/g, "").replace(/[Oo○◯]/g, "d20").replace(/^(\d*)d20(?!kh|kl)/i, (_, n) => {
    const q = Number(n || 1);
    return q > 1 ? `${q}d20kh1` : q === 1 ? "1d20" : "2d20kl1";
  });
  if (!/^(\d+d20(kh1|kl1)?)([+-]\d+)*$/i.test(t)) return null;
  return t.replace(/^0d20/i, "2d20kl1");
}

/** Dados e bônus de um teste ("2O+15" → 2 e 15), para a iniciativa do combate. */
export function dadosEBonus(teste: string | undefined): { dados: number; bonus: number } {
  if (!teste) return { dados: 1, bonus: 0 };
  const m = teste.replace(/\s/g, "").match(/^(\d*)(?:[Oo]|d20)([+-]\d+)?/i);
  if (!m) return { dados: 1, bonus: 0 };
  return { dados: m[1] === "" ? 1 : Number(m[1]), bonus: Number(m[2] ?? 0) };
}

/** "19/x3" → {margem 19, multiplicador 3}; "x4" → {20, 4}. */
export function lerCritico(c: string | undefined): { margem: number; multiplicador: number } {
  const m = (c ?? "").replace(/\s/g, "").match(/^(\d{1,2})?\/?(?:x(\d))?$/i);
  return { margem: Number(m?.[1] ?? 20) || 20, multiplicador: Number(m?.[2] ?? 2) || 2 };
}

/** Texto do teste no estilo do livro, com "d20" no lugar do símbolo. */
export function mostrarTeste(t: string | undefined) {
  return (t ?? "").replace(/(\d*)[Oo](?=[+-]|$)/g, (_, n) => `${n || 1}d20`);
}

// ------------------------------------------------------------------ calculadora de encontro

export type Dificuldade = "muito fácil" | "fácil" | "equilibrado" | "difícil" | "muito difícil";

/**
 * Livro de Regras, "Construindo combates": soma do VD ≈ soma do NEX do grupo = equilibrado;
 * ≈ metade = fácil; ≈ 1,5× = difícil; abaixo da metade ou acima de 1,5× = evite.
 */
export function dificuldade(somaVD: number, somaNEX: number): { nivel: Dificuldade; razao: number } {
  if (somaNEX <= 0) return { nivel: somaVD > 0 ? "muito difícil" : "equilibrado", razao: 0 };
  const r = somaVD / somaNEX;
  const nivel: Dificuldade = r < 0.45 ? "muito fácil" : r < 0.75 ? "fácil" : r <= 1.25 ? "equilibrado" : r <= 1.6 ? "difícil" : "muito difícil";
  return { nivel, razao: r };
}

export function fichaVazia(): FichaAmeaca {
  return {
    descritores: "",
    tamanho: "Médio",
    sentidos: { percepcao: "1O", iniciativa: "1O" },
    defesa: 12,
    testes: { fortitude: "1O", reflexos: "1O", vontade: "1O" },
    pv: 20,
    machucado: 10,
    atributos: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
    pericias: [],
    deslocamento: "9m",
    acoes: [],
    habilidades: [],
  };
}

// ------------------------------------------------------------------ tokens no mapa

/** Variante da biblioteca para o token de uma ficha: prefere a "normal". */
const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Ficha de uma imagem da biblioteca. token_chave "id:variante" vale só para aquela variante
 * e tem prioridade; "id" sozinho vale para todas as variantes do token.
 */
export function fichaDoItem(item: { chave: string }, entradas: EntradaBestiario[]): EntradaBestiario | undefined {
  const exata = semAcento(item.chave);
  const base = semAcento(basePersonagem(item));
  return (
    entradas.find((e) => e.token_chave && e.token_chave.includes(":") && semAcento(e.token_chave) === exata) ??
    entradas.find((e) => e.token_chave && !e.token_chave.includes(":") && semAcento(e.token_chave) === base)
  );
}

/** "guarda_imperial:recruta" → { id: "guarda_imperial", variante: "recruta" }. */
export function partesDoToken(chave: string | null | undefined) {
  if (!chave) return { id: null, variante: null };
  const [id, variante] = chave.split(":");
  return { id, variante: variante ?? null };
}

export function itemDoToken(chave: string | null | undefined, itens: ItemBiblioteca[]): ItemBiblioteca | null {
  if (!chave) return null;
  const doPersonagem = itens.filter((i) => basePersonagem(i) === chave || i.chave === chave);
  return (
    doPersonagem.find((i) => i.chave === chave) ??
    doPersonagem.find((i) => /^(normal|padrao|base|)$/i.test(i.variante)) ??
    doPersonagem[0] ??
    null
  );
}

/** Próximo número livre para "Guarda 1, Guarda 2…" nesta cena. */
export function proximoNumero(e: EntradaBestiario, tokensDaCena: Token[], ligados: Map<string, TokenAmeaca>) {
  const usados = new Set<number>();
  for (const t of tokensDaCena) {
    if (ligados.get(t.id)?.bestiario_id !== e.id) continue;
    const m = t.nome.match(/(\d+)\s*$/);
    usados.add(m ? Number(m[1]) : 1);
  }
  let n = 1;
  while (usados.has(n)) n++;
  return n;
}

/** Liga um token já no mapa a uma ficha: PV próprio e nome numerado. */
export async function ligarToken(t: Token, e: EntradaBestiario, numero: number, dt: DadosTokens) {
  const pv = Number(e.ficha.pv ?? 0);
  const { error } = await supabase()
    .from("tokens_ameaca")
    .upsert({ token_id: t.id, mesa_id: t.mesa_id, bestiario_id: e.id, pv_atual: pv, pv_max: pv });
  if (error) throw new Error(error.message);
  const nome = `${e.nome} ${numero}`.slice(0, 60);
  if (t.nome !== nome) await dt.salvar(t, { nome });
}

/** Põe `qtd` cópias da ficha no mapa, cada uma com o próprio PV. */
export async function colocarAmeacas(args: {
  entrada: EntradaBestiario;
  qtd: number;
  cenaId: string;
  dt: DadosTokens;
  itens: ItemBiblioteca[];
  ligados: Map<string, TokenAmeaca>;
  pos: { c: number; l: number };
}) {
  const { entrada: e, qtd, cenaId, dt, itens, pos } = args;
  const item = itemDoToken(e.token_chave, itens);
  const ligados = new Map(args.ligados);
  const tokensDaCena = [...dt.tokens];
  const criados: Token[] = [];
  for (let k = 0; k < qtd; k++) {
    const p = { c: pos.c + (k % 4), l: pos.l + Math.floor(k / 4) };
    const t = item
      ? await colocarNoMapa({ ...item, personagem_id: null }, cenaId, p, dt)
      : await dt.criar({ cena_id: cenaId, nome: e.nome.slice(0, 60), faccao: e.faccao === "criaturas" ? "paranormal" : "inimigo", coluna: p.c, linha: p.l });
    if (!t) throw new Error("Não foi possível criar o token.");
    const n = proximoNumero(e, tokensDaCena, ligados);
    await ligarToken(t, e, n, dt);
    const nomeFinal = `${e.nome} ${n}`.slice(0, 60);
    tokensDaCena.push({ ...t, nome: nomeFinal });
    ligados.set(t.id, { token_id: t.id, mesa_id: t.mesa_id, bestiario_id: e.id, pv_atual: 0, pv_max: 0 });
    criados.push({ ...t, nome: nomeFinal });
  }
  return criados;
}

// ------------------------------------------------------------------ combate

/**
 * Põe fichas do bestiário na iniciativa, já rolando a Iniciativa de cada uma.
 * Usa primeiro os tokens dessa ficha que estão na cena e ainda fora do combate
 * (o PV passa a ser o mesmo do token); o que faltar entra sem token.
 */
export async function adicionarAoCombate(args: {
  combateId: string;
  escolhas: { e: EntradaBestiario; qtd: number }[];
  tokensDaCena: Token[];
  ligados: Map<string, TokenAmeaca>;
  /** token_id dos participantes que já estão no combate. */
  jaNoCombate: Set<string>;
  ordemInicial: number;
}) {
  const linhas: Record<string, unknown>[] = [];
  let ordem = args.ordemInicial;
  for (const { e, qtd } of args.escolhas) {
    const livres = args.tokensDaCena.filter((t) => args.ligados.get(t.id)?.bestiario_id === e.id && !args.jaNoCombate.has(t.id));
    const ini = dadosEBonus(e.ficha.sentidos?.iniciativa);
    for (let k = 0; k < qtd; k++) {
      const t = livres[k];
      const lig = t ? args.ligados.get(t.id) : undefined;
      const pv = lig?.pv_max ? lig.pv_atual : Number(e.ficha.pv ?? 0);
      linhas.push({
        combate_id: args.combateId,
        nome: t ? t.nome : qtd > 1 ? `${e.nome} ${k + 1}` : e.nome,
        tipo: e.tipo,
        pv_atual: pv,
        pv_max: lig?.pv_max || Number(e.ficha.pv ?? 0),
        defesa: e.ficha.defesa ?? null,
        iniciativa_dados: ini.dados,
        iniciativa_bonus: ini.bonus,
        iniciativa: rolarIniciativa(ini.dados, ini.bonus).total,
        anotacoes: "",
        ordem: ordem++,
        bestiario_id: e.id,
        token_id: t?.id ?? null,
      });
    }
  }
  if (!linhas.length) return [];
  const { data, error } = await supabase().from("participantes").insert(linhas).select();
  if (error) throw new Error(error.message);
  return data ?? [];
}

export function somaVD(escolhas: { e: EntradaBestiario; qtd: number }[]) {
  return escolhas.reduce((s, x) => s + x.e.vd * x.qtd, 0);
}
