"use client";

import { useMemo } from "react";
import { normalizar, useCatalogo, type EntradaCatalogo, type ItemPersonagem } from "./catalogo";
import { condicoesDoPersonagem, deslocamentoComCondicoes, type EstadoCondicoes } from "./condicoes";
import { chaveHabilidade } from "./efeitos";
import { itensEmUso } from "./fichaAlternativa";
import { useAoVivo } from "./aoVivo";
import type { Ficha, FichaDetalhes, Personagem, Variante } from "./tipos";

/**
 * Defesa e deslocamento pela regra do livro:
 *  Defesa = 10 + Agilidade + proteções vestidas (e suas melhorias) + poderes − condições + ajuste manual.
 *  Deslocamento = 9m (6 quadrados) + poderes e itens + ajuste manual; condições cortam depois.
 * Calculado por ficha (99% ou 50%): a 50% usa a AGI dela e ignora o que adormece/bloqueia.
 */

export interface Parte {
  rotulo: string;
  valor: number;
}

export interface Estatisticas {
  defesa: { base: number; total: number; partes: Parte[]; penalidade: EstadoCondicoes["defesa"]; caido: boolean };
  deslocamento: { base: number; metros: number; texto: string; quadrados: number; partes: Parte[]; condicao: EstadoCondicoes["deslocamento"] };
}

const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Bônus de Defesa e deslocamento das melhorias de proteção. */
const MELHORIA_DEFESA: Record<string, number> = { reforcada: 2, repulsora: 2, cinetica: 2, letargica: 2, defesa: 5 };
const MELHORIA_DESLOC: Record<string, number> = { lepida: 3 };
/** Itens conhecidos que mudam o deslocamento sem ter o campo no catálogo. */
const ITEM_DESLOC: Record<string, number> = { "tenis lepidos": 3 };
/** Poderes com bônus fixo. */
const PODER_DESLOC: Record<string, number> = { atletico: 3, "correria desesperada": 3, chispa: 9 };
/** Poderes, origens e aliados que somam na Defesa sempre. */
const PODER_DEFESA: [string, string, number][] = [
  ["policial", "Policial", 2],
  ["precognicao", "Precognição", 2],
  ["reflexos defensivos", "Reflexos Defensivos", 2],
  ["drone protetor", "Drone Protetor", 5],
];

function semParenteses(n: string) {
  return normalizar(n).replace(/\s*\(.*\)\s*$/, "").trim();
}

export function calcularEstatisticas(args: {
  personagem: Pick<Personagem, "condicoes" | "pv_atual" | "san_atual" | "usa_determinacao">;
  variante: Variante;
  detalhes: Pick<FichaDetalhes, "atributos" | "defesa_ajuste" | "deslocamento_ajuste"> | undefined;
  ficha: Pick<Ficha, "pv_max" | "san_max"> | undefined;
  itens: ItemPersonagem[];
  porId: Map<string, EntradaCatalogo>;
  /** Considera as condições do personagem (só faz sentido para a ficha em uso). */
  comCondicoes?: boolean;
}): Estatisticas {
  const { variante, detalhes, porId } = args;
  const itens = itensEmUso(args.itens, porId, variante === "50");
  const agi = detalhes?.atributos?.AGI ?? 0;

  // ---------- Defesa
  const partesDef: Parte[] = [{ rotulo: "Base", valor: 10 }];
  if (agi) partesDef.push({ rotulo: "Agilidade", valor: agi });
  let temLeve = false;
  let temPesada = false;
  for (const i of itens) {
    if (i.secao !== "inventario") continue;
    const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
    const d = (c?.dados ?? {}) as Record<string, unknown>;
    const def = Number(d.defesa);
    const vestivel = (c?.tipo ?? i.tipo) === "protecao" || Number.isFinite(def);
    if (!vestivel || !i.equipado) continue;
    let total = Number.isFinite(def) ? def : 0;
    for (const m of i.melhorias ?? []) total += MELHORIA_DEFESA[semParenteses(m.nome)] ?? 0;
    if (total) partesDef.push({ rotulo: i.nome, valor: total });
    const n = normalizar(i.nome);
    if (/leve/.test(n)) temLeve = true;
    if (/pesad/.test(n) || def >= 10) temPesada = true;
  }
  const poderes = new Set(itens.filter((i) => i.secao === "habilidades").map((i) => chaveHabilidade(i.nome)));
  if (poderes.has("tanque de guerra") && temPesada) partesDef.push({ rotulo: "Tanque de Guerra", valor: 2 });
  if (poderes.has("especialista em protecao leve") && temLeve) partesDef.push({ rotulo: "Especialista em Proteção Leve", valor: 2 });
  for (const [k, rotulo, v] of PODER_DEFESA) if (poderes.has(k)) partesDef.push({ rotulo, valor: v });
  // Inquebrável: machucado (menos da metade do PV) ganha +5 na Defesa
  const pvMax = args.ficha?.pv_max ?? 0;
  if (args.comCondicoes && poderes.has("inquebravel") && pvMax > 0 && args.personagem.pv_atual < pvMax / 2)
    partesDef.push({ rotulo: "Inquebrável (machucado)", valor: 5 });
  const ajusteDef = detalhes?.defesa_ajuste ?? 0;
  if (ajusteDef) partesDef.push({ rotulo: "Ajuste", valor: ajusteDef });
  const baseDef = partesDef.reduce((s, p) => s + p.valor, 0);

  const cond = args.comCondicoes ? condicoesDoPersonagem(args.personagem, args.ficha) : null;
  const pen = cond?.defesa ?? null;
  const totalDef = baseDef - (pen?.penalidade ?? 0);

  // ---------- Deslocamento
  const partesDesl: Parte[] = [{ rotulo: "Base", valor: 9 }];
  for (const i of itens) {
    if (i.secao !== "inventario") continue;
    const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
    const d = (c?.dados ?? {}) as Record<string, unknown>;
    let m = Number(d.deslocamento);
    if (!Number.isFinite(m)) m = ITEM_DESLOC[semParenteses(i.nome)] ?? 0;
    if (m && (i.equipado || (c?.tipo ?? i.tipo) !== "protecao")) partesDesl.push({ rotulo: i.nome, valor: m });
    for (const mel of i.melhorias ?? []) {
      const b = MELHORIA_DESLOC[semParenteses(mel.nome)];
      if (b) partesDesl.push({ rotulo: `${i.nome} (${mel.nome})`, valor: b });
    }
  }
  for (const [k, v] of Object.entries(PODER_DESLOC)) {
    if (poderes.has(k)) partesDesl.push({ rotulo: itens.find((i) => chaveHabilidade(i.nome) === k)?.nome ?? k, valor: v });
  }
  const ajusteDesl = Number(detalhes?.deslocamento_ajuste ?? 0);
  if (ajusteDesl) partesDesl.push({ rotulo: "Ajuste", valor: ajusteDesl });
  const baseDesl = Math.max(0, partesDesl.reduce((s, p) => s + p.valor, 0));
  const comCond = deslocamentoComCondicoes(`${baseDesl}`, cond?.deslocamento ?? null);
  const metros = comCond ? Number(comCond.replace(",", ".").replace("m", "")) : baseDesl;

  return {
    defesa: { base: baseDef, total: totalDef, partes: partesDef, penalidade: pen, caido: !!cond?.caido },
    deslocamento: {
      base: baseDesl,
      metros,
      texto: `${fmt(metros)}m`,
      quadrados: Math.floor(metros / 1.5 + 1e-9),
      partes: partesDesl,
      condicao: cond?.deslocamento ?? null,
    },
  };
}

export function textoPartes(partes: Parte[]) {
  return partes.map((p, k) => `${k === 0 ? "" : p.valor < 0 ? "− " : "+ "}${k === 0 ? p.valor : Math.abs(p.valor)} ${p.rotulo}`).join(" ");
}

/**
 * Estatísticas de todos os personagens que este usuário enxerga (o mestre vê todos;
 * o jogador, os próprios itens). `de(p)` usa a ficha em uso; `de(p, "99")` uma ficha específica.
 */
export function useEstatisticas(mesaId: string | null | undefined, fichas: Ficha[], detalhes: FichaDetalhes[]) {
  const { todos } = useCatalogo(mesaId);
  const itens = useAoVivo<ItemPersonagem & Record<string, unknown>>("personagem_itens", mesaId, {
    chave: (i) => String(i.id),
    ordenar: (a, b) => a.ordem - b.ordem,
  });
  const porId = useMemo(() => new Map(todos.map((c) => [c.id, c])), [todos]);
  return useMemo(() => {
    const de = (p: Personagem, v?: Variante): Estatisticas | null => {
      const variante = v ?? (p.ancora_ativa ? "50" : "99");
      const d = detalhes.find((x) => x.personagem_id === p.id && x.variante === variante);
      if (!d) return null;
      return calcularEstatisticas({
        personagem: p,
        variante,
        detalhes: d,
        ficha: fichas.find((f) => f.personagem_id === p.id && f.variante === variante),
        itens: itens.linhas.filter((i) => i.personagem_id === p.id),
        porId,
        comCondicoes: !v || v === (p.ancora_ativa ? "50" : "99"),
      });
    };
    return { de, porId, itens: itens.linhas };
  }, [fichas, detalhes, itens.linhas, porId]);
}
