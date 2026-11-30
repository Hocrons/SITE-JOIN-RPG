"use client";

import { IconeAlternativa } from "@/components/IconeAlternativa";
import { useState } from "react";
import { IDS_MECANICAS, MECANICAS, nomeVisivel, textoJogador, useTextoMestre, type IdMecanica } from "@/lib/mecanicas";
import { useSessao } from "@/lib/sessao";
import { supabase } from "@/lib/supabase";

/** Só o mestre: o nome que os jogadores veem para cada mecânica secreta. */
export function JanelaNomes({ mesaId, onFechar }: { mesaId: string; onFechar: () => void }) {
  const { mesa } = useSessao();
  const atuais = (mesa?.rotulos ?? {}) as Record<string, string>;
  const [rascunho, setRascunho] = useState<Record<string, string>>(() =>
    Object.fromEntries(IDS_MECANICAS.map((id) => [id, nomeVisivel(atuais, id)])),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState(false);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    const rotulos = Object.fromEntries(IDS_MECANICAS.map((id) => [id, rascunho[id]?.trim() || MECANICAS[id].nomePadrao]));
    const { error } = await supabase().from("mesas").update({ rotulos }).eq("id", mesaId);
    setSalvando(false);
    if (error) return setErro(error.message.includes("rotulos") ? "Rode a migração 0032 no Supabase para usar esta opção." : error.message);
    setSalvo(true);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Nomes para os jogadores" className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onFechar}>
      <div className="painel max-h-[90dvh] w-full max-w-lg overflow-y-auto p-5 text-nevoa" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="titulo text-xl text-ouro-claro">Nomes para os jogadores</h2>
            <p className="mt-0.5 text-sm text-nevoa/70">
              Mecânicas secretas aparecem para os jogadores só com o nome que você escolher aqui, sem explicação da regra.
            </p>
          </div>
          <button onClick={onFechar} className="px-1 text-2xl leading-none text-nevoa/60" aria-label="Fechar">
            ×
          </button>
        </div>

        <ul className="mt-4 grid gap-4">
          {IDS_MECANICAS.map((id) => (
            <ItemMecanica key={id} id={id} valor={rascunho[id] ?? ""} onMudar={(v) => { setSalvo(false); setRascunho({ ...rascunho, [id]: v }); }} />
          ))}
        </ul>

        <div className="mt-5 flex items-center justify-end gap-3">
          {erro && <p className="mr-auto text-sm text-sangue-vivo">{erro}</p>}
          {salvo && !erro && <p className="mr-auto text-sm text-nevoa/70">Salvo. Os jogadores já veem o novo nome.</p>}
          <button onClick={onFechar} className="px-3 py-1.5 text-sm text-nevoa/70 underline underline-offset-2">
            Fechar
          </button>
          <button onClick={salvar} disabled={salvando} className="botao-ouro px-4 py-1.5">
            {salvando ? "Salvando…" : "Salvar nomes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemMecanica({ id, valor, onMudar }: { id: IdMecanica; valor: string; onMudar: (v: string) => void }) {
  const mestre = useTextoMestre(id);
  const m = MECANICAS[id];
  const nome = valor.trim() || m.nomePadrao;
  return (
    <li className="rounded-sm border border-ouro/20 p-3">
      <p className="titulo text-ouro-claro">{mestre?.nome ?? id}</p>
      {mestre && <p className="mt-0.5 text-sm text-nevoa/70">{mestre.explicacao}</p>}
      <label className="mt-2.5 grid gap-1 text-sm">
        <span className="text-nevoa/70">Nome que os jogadores veem</span>
        <input className="rounded-sm border border-ouro/30 bg-noite px-2.5 py-1.5 text-nevoa" value={valor} placeholder={m.nomePadrao} onChange={(e) => onMudar(e.target.value)} maxLength={40} />
      </label>
      <p className="mt-2 text-sm text-nevoa/60">
        Prévia para o jogador:{" "}
        <span className="italic text-nevoa/85">
          <IconeAlternativa /> {textoJogador(id, "avisoFicha", nome)}
        </span>
      </p>
    </li>
  );
}
