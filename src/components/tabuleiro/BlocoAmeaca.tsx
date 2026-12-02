"use client";

import Link from "next/link";
import { useState } from "react";
import { ligarToken, proximoNumero, type EntradaBestiario, type TokenAmeaca } from "@/lib/bestiario";
import { supabase } from "@/lib/supabase";
import type { DadosTokens, Token } from "@/lib/tokens";

export interface DadosAmeacas {
  entradas: EntradaBestiario[];
  porToken: Map<string, TokenAmeaca>;
  mudarPV: (tokenId: string, pv: number) => Promise<void>;
  recarregar: () => void;
}

/** No editor do token (mestre): ficha do bestiário ligada e o PV desta cópia. */
export function BlocoAmeaca({ t, dt, am }: { t: Token; dt: DadosTokens; am: DadosAmeacas }) {
  const lig = am.porToken.get(t.id);
  const e = lig?.bestiario_id ? am.entradas.find((x) => x.id === lig.bestiario_id) : undefined;
  const [delta, setDelta] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function ligar(id: string) {
    setErro(null);
    try {
      if (!id) {
        await supabase().from("tokens_ameaca").delete().eq("token_id", t.id);
      } else {
        const nova = am.entradas.find((x) => x.id === id)!;
        await ligarToken(t, nova, proximoNumero(nova, dt.tokens, am.porToken), dt);
      }
      am.recarregar();
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Não foi possível ligar.");
    }
  }

  function aplicar(sinal: 1 | -1) {
    const n = Number(delta);
    if (!lig || !Number.isFinite(n) || n <= 0) return;
    am.mudarPV(t.id, Math.max(0, Math.min(lig.pv_max, lig.pv_atual + sinal * n)));
    setDelta("");
  }

  return (
    <div className="grid gap-1.5 rounded-sm border border-ouro/25 p-2 text-sm">
      <label className="grid gap-0.5">
        <span className="text-nevoa/60">Ficha do bestiário</span>
        <select
          className="w-full rounded-sm border border-ouro/25 bg-noite px-2 py-1.5 text-nevoa"
          value={lig?.bestiario_id ?? ""}
          onChange={(x) => ligar(x.target.value)}
        >
          <option value="">— sem ficha —</option>
          {am.entradas.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome} (VD {x.vd})
            </option>
          ))}
        </select>
      </label>
      {lig && (
        <>
          <p className="numeros">
            PV <b className={lig.pv_atual <= 0 ? "text-sangue-vivo" : "text-ouro-claro"}>{lig.pv_atual}</b> / {lig.pv_max}
            {e?.ficha.machucado != null && lig.pv_atual <= e.ficha.machucado && lig.pv_atual > 0 && <span className="ml-1 text-orange-300">machucado</span>}
          </p>
          <div className="flex gap-1.5">
            <input
              className="numeros w-20 rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-nevoa"
              inputMode="numeric"
              placeholder="valor"
              value={delta}
              onChange={(x) => setDelta(x.target.value.replace(/\D/g, ""))}
              onKeyDown={(x) => x.key === "Enter" && aplicar(-1)}
              aria-label="Quanto de PV"
            />
            <button onClick={() => aplicar(-1)} className="rounded-sm border border-sangue/50 px-2 text-sangue-vivo hover:bg-sangue/15">
              Dano
            </button>
            <button onClick={() => aplicar(1)} className="rounded-sm border border-emerald-600/50 px-2 text-emerald-300 hover:bg-emerald-600/15">
              Cura
            </button>
          </div>
          {e && (
            <Link href={`/mestre/bestiario?id=${e.id}`} className="text-ouro-claro underline underline-offset-2">
              Abrir a ficha de {e.nome}
            </Link>
          )}
        </>
      )}
      {erro && <p className="text-sangue-vivo">{erro}</p>}
    </div>
  );
}
