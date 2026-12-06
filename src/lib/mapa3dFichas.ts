"use client";

import { useMemo } from "react";
import { metrosDoAlcance } from "@/components/tabuleiro/LateralJogador";
import { categoriaDaArma } from "./catalogo";
import { useEstatisticas } from "./estatisticas";
import { itensEmUso } from "./fichaAlternativa";
import { condicoesDoPersonagem } from "./condicoes";
import { fichaAtiva } from "./regras";
import type { DadosMesa } from "./useMesa";

/** O que o mapa 3D precisa de cada ficha (mesmo cálculo da Mesa 2D). Só o que este usuário já pode ver. */
export interface FichaMapa {
  nome: string;
  tipo: string;
  /** Deslocamento em metros com condições, ou null se a ficha não é visível para quem olha. */
  deslocamentoM: number | null;
  /** Caído, indefeso etc. para atravessar espaços e modificadores. */
  condicoes: string[];
  ataques: Array<{ nome: string; alcanceM: number | null; corpoACorpo: boolean; ritual: boolean; texto: string }>;
}

/** Combate ativo para o mapa 3D: de quem é a vez (id da ficha, ou do participante sem ficha) e a rodada. */
export interface CombateMapa {
  ativo: boolean;
  rodada: number;
  vez: string | null;
}

export function combateParaMapa(
  combate: { ativo: boolean; rodada: number } | null,
  vez: { id: string; personagem_id: string | null } | null,
): CombateMapa {
  if (!combate) return { ativo: false, rodada: 0, vez: null };
  return { ativo: combate.ativo, rodada: combate.rodada, vez: vez ? (vez.personagem_id ?? vez.id) : null };
}

export function useFichasMapa(mesaId: string | null | undefined, dados: DadosMesa | null): Record<string, FichaMapa> {
  const linhasFichas = dados?.fichas.linhas;
  const linhasDetalhes = dados?.detalhes.linhas;
  const fichas = useMemo(() => linhasFichas ?? [], [linhasFichas]);
  const detalhes = useMemo(() => linhasDetalhes ?? [], [linhasDetalhes]);
  const est = useEstatisticas(mesaId, fichas, detalhes);
  const personagens = dados?.personagens.linhas;
  return useMemo(() => {
    const out: Record<string, FichaMapa> = {};
    for (const p of personagens ?? []) {
      const e = est.de(p);
      const meus = itensEmUso(est.itens.filter((i) => i.personagem_id === p.id), est.porId, !!p.ancora_ativa);
      const ataques = meus
        .map((i) => {
          const c = i.catalogo_id ? est.porId.get(i.catalogo_id) : undefined;
          const cat = categoriaDaArma(c, i);
          const ritual = i.secao === "rituais";
          if (!cat && !ritual) return null;
          const cac = cat === "cac" || cat === "improvisada";
          const m = metrosDoAlcance(c?.dados.alcance, cac);
          return { nome: i.nome, alcanceM: m, corpoACorpo: cac, ritual, texto: String(c?.dados.alcance ?? (m === 1.5 ? "Adjacente" : "")) };
        })
        .filter((x): x is NonNullable<typeof x> => !!x);
      const cond = condicoesDoPersonagem(p, fichaAtiva(p, fichas));
      out[p.id] = {
        nome: p.nome,
        tipo: String(p.tipo ?? "pj"),
        deslocamentoM: e ? e.deslocamento.metros : null,
        condicoes: cond.ativas.map((c) => c.nome),
        ataques,
      };
    }
    return out;
  }, [personagens, est, fichas]);
}
