"use client";

import { useState } from "react";
import { PATENTES, usePatenteMesa, type IdPatente } from "@/lib/patentes";
import { supabase } from "@/lib/supabase";

/** O mestre escolhe a patente geral dos agentes; as fichas passam a contar os itens por categoria. */
export function JanelaPatente({ mesaId, onFechar }: { mesaId: string; onFechar: () => void }) {
  const { patente, definir } = usePatenteMesa(mesaId);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function escolher(id: IdPatente | null) {
    setSalvando(true);
    setErro(null);
    const { error } = await supabase().from("mesas").update({ patente: id }).eq("id", mesaId);
    setSalvando(false);
    if (error) {
      setErro(error.message.includes("patente") ? "Rode a migração 0031 no Supabase para usar patentes." : error.message);
      return;
    }
    definir(id);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Patente dos agentes" className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onFechar}>
      <div className="painel w-full max-w-lg p-5 text-nevoa" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="titulo text-xl text-ouro-claro">Patente dos agentes</h2>
            <p className="mt-0.5 text-sm text-nevoa/70">
              Vale para todas as fichas. Cada jogador vê quantos itens de cada categoria pode carregar e é avisado se passar do limite.
            </p>
          </div>
          <button onClick={onFechar} className="px-1 text-2xl leading-none text-nevoa/60" aria-label="Fechar">
            ×
          </button>
        </div>

        <table className="mt-4 w-full text-sm">
          <thead>
            <tr className="text-left text-nevoa/60">
              <th className="py-1 font-normal">Patente</th>
              <th className="py-1 font-normal">PP</th>
              <th className="py-1 font-normal">Crédito</th>
              {["I", "II", "III", "IV"].map((r) => (
                <th key={r} className="numeros py-1 text-center font-normal">
                  {r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PATENTES.map((p) => {
              const ativa = patente?.id === p.id;
              return (
                <tr
                  key={p.id}
                  onClick={() => !salvando && escolher(p.id)}
                  className={`cursor-pointer border-t border-ouro/15 ${ativa ? "bg-ouro/15 text-ouro-claro" : "hover:bg-ouro/5"}`}
                  aria-selected={ativa}
                >
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      <span className={`inline-block h-3 w-3 rounded-full border ${ativa ? "border-ouro bg-ouro" : "border-nevoa/40"}`} aria-hidden />
                      {p.nome}
                    </span>
                  </td>
                  <td className="numeros py-2 text-nevoa/70">{p.pp}</td>
                  <td className="py-2 text-nevoa/70">{p.credito}</td>
                  {p.limites.map((l, k) => (
                    <td key={k} className="numeros py-2 text-center">
                      {l || "—"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="mt-4 flex items-center justify-between gap-3">
          <button
            onClick={() => escolher(null)}
            disabled={salvando || !patente}
            className="text-sm text-nevoa/70 underline underline-offset-2 disabled:opacity-40"
          >
            Não controlar patente
          </button>
          <span className="text-sm text-nevoa/60">{salvando ? "Salvando…" : patente ? `Atual: ${patente.nome}` : "Sem controle de patente"}</span>
        </div>
        {erro && <p className="mt-2 text-sm text-sangue-vivo">{erro}</p>}
        <p className="mt-3 text-xs italic text-nevoa/50">
          Itens de categoria 0 não contam. Modificações e maldições sobem a categoria; A Favorita e afins descem a da arma escolhida.
        </p>
      </div>
    </div>
  );
}
