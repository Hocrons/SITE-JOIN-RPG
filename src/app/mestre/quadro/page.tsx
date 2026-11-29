"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CascaMestre } from "@/components/mestre/CascaMestre";
import { Quadro } from "@/components/quadro/Quadro";
import { useSessao } from "@/lib/sessao";

/** Quadro de investigação visto pelo mestre: o mesmo dos jogadores, mais o envio de arquivos. */
export default function QuadroMestre() {
  const router = useRouter();
  const { carregando, membro, mesa, eMestre } = useSessao();

  const [quadro, setQuadro] = useState<string | null>(null);
  const [agentes, setAgentes] = useState<{ id: string; nome: string }[]>([]);
  useEffect(() => {
    if (!mesa) return;
    supabase()
      .from("personagens")
      .select("id, nome")
      .eq("mesa_id", mesa.id)
      .eq("tipo", "pj")
      .eq("arquivado", false)
      .order("ordem")
      .then(({ data }) => setAgentes((data ?? []) as { id: string; nome: string }[]));
  }, [mesa]);

  useEffect(() => {
    if (carregando) return;
    if (!membro) router.replace("/");
    else if (!eMestre) router.replace("/ficha");
  }, [carregando, membro, eMestre, router]);

  if (!mesa || !eMestre) {
    return <main className="tema-mestre grid place-items-center italic text-nevoa/60">Abrindo o quadro…</main>;
  }

  return (
    <CascaMestre subtitulo="Quadro de investigação, ao vivo para todos" largo>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Qual quadro">
          {[{ id: null, nome: "Quadro da mesa" }, ...agentes.map((a) => ({ id: a.id, nome: `Quadro de ${a.nome.split(" ")[0]}` }))].map((q) => (
            <button
              key={q.id ?? "mesa"}
              role="tab"
              aria-selected={quadro === q.id}
              onClick={() => setQuadro(q.id)}
              className={`rounded-sm border px-3 py-1 text-sm ${quadro === q.id ? "border-ouro bg-ouro/90 text-marinho" : "border-ouro/30 text-nevoa/80 hover:bg-ouro/10"}`}
            >
              {q.nome}
            </button>
          ))}
          {quadro && <span className="text-sm italic text-nevoa/55">quadro pessoal: só esse jogador e você veem</span>}
        </div>
        <Quadro key={quadro ?? "mesa"} mesaId={mesa.id} eMestre pessoal={quadro} altura="calc(100dvh - 205px)" />
      </div>
    </CascaMestre>
  );
}
