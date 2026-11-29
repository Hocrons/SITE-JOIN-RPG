"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type IdPatente = "recruta" | "operador" | "agente_especial" | "oficial" | "elite";

export interface Patente {
  id: IdPatente;
  nome: string;
  pp: number;
  credito: string;
  /** Limite de itens das categorias I, II, III e IV. */
  limites: [number, number, number, number];
}

/** Livro de Regras, Tabela 3.1. */
export const PATENTES: Patente[] = [
  { id: "recruta", nome: "Recruta", pp: 0, credito: "Baixo", limites: [2, 0, 0, 0] },
  { id: "operador", nome: "Operador", pp: 20, credito: "Médio", limites: [3, 1, 0, 0] },
  { id: "agente_especial", nome: "Agente especial", pp: 50, credito: "Médio", limites: [3, 2, 1, 0] },
  { id: "oficial", nome: "Oficial de operações", pp: 100, credito: "Alto", limites: [3, 3, 2, 1] },
  { id: "elite", nome: "Agente de elite", pp: 200, credito: "Ilimitado", limites: [3, 3, 3, 2] },
];

export function patentePorId(id: string | null | undefined): Patente | null {
  return PATENTES.find((p) => p.id === id) ?? null;
}

/** Patente geral da mesa, ao vivo (o mestre pode trocar no meio da sessão). */
export function usePatenteMesa(mesaId: string | null | undefined) {
  const [id, setId] = useState<IdPatente | null>(null);
  useEffect(() => {
    if (!mesaId) return;
    const sb = supabase();
    let vivo = true;
    sb.from("mesas")
      .select("patente")
      .eq("id", mesaId)
      .single()
      .then(({ data }) => vivo && setId(((data as { patente?: IdPatente | null } | null)?.patente ?? null) as IdPatente | null));
    const canal = sb
      .channel(`patente-${mesaId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "mesas", filter: `id=eq.${mesaId}` }, (p) => {
        setId(((p.new as { patente?: IdPatente | null }).patente ?? null) as IdPatente | null);
      })
      .subscribe();
    return () => {
      vivo = false;
      sb.removeChannel(canal);
    };
  }, [mesaId]);
  return { patente: patentePorId(id), definir: setId };
}

export interface ContagemPatente {
  /** Quantos itens de cada categoria (I a IV; V+ entra em IV). */
  usados: [number, number, number, number];
  /** Categorias acima do limite (0 = I). */
  estouradas: number[];
}

export function contarCategorias(categorias: { categoria: number | null; quantidade: number }[], p: Patente | null): ContagemPatente {
  const usados: [number, number, number, number] = [0, 0, 0, 0];
  for (const c of categorias) {
    if (c.categoria == null || c.categoria < 1) continue;
    usados[Math.min(4, c.categoria) - 1] += Math.max(1, c.quantidade);
  }
  const estouradas = p ? usados.map((u, k) => (u > p.limites[k] ? k : -1)).filter((k) => k >= 0) : [];
  return { usados, estouradas };
}
