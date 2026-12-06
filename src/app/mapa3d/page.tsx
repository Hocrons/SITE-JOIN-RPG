"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { enderecoMapa, Mapa3D } from "@/components/Mapa3D";
import { useSessao } from "@/lib/sessao";
import { useMesa } from "@/lib/useMesa";
import { combateParaMapa, useFichasMapa } from "@/lib/mapa3dFichas";
import { useVez } from "@/lib/combate";
import { useAplicarServidorPendente } from "@/lib/mapa3d";

/**
 * Mapa 3D em tela cheia. Quando o programa do mestre abre esta página com ?servidor=<endereço>, o mestre grava o
 * endereço na mesa (os jogadores recebem ao vivo). Jogadores ignoram o parâmetro.
 */
export default function PaginaMapa3D() {
  const router = useRouter();
  const { carregando, membro, mesa, eMestre } = useSessao();
  const aviso = useAplicarServidorPendente(mesa, eMestre);
  const dados = useMesa(mesa?.id, eMestre);
  const fichas = useFichasMapa(mesa?.id, dados);
  const { combate: ativo, vez } = useVez(mesa?.id);
  const combate = useMemo(() => combateParaMapa(ativo, vez), [ativo, vez]);

  useEffect(() => {
    if (!carregando && !membro) router.replace("/");
  }, [carregando, membro, router]);

  if (!membro || !mesa) return <p className="p-10 text-center text-lg italic">Abrindo o mapa 3D…</p>;
  return (
    <main className="min-h-dvh bg-black p-2">
      <div className="mb-2 flex items-center justify-between gap-2 text-sm text-white/80">
        <Link href={membro.papel === "mestre" ? "/mestre" : "/ficha"} className="underline">
          ← Voltar
        </Link>
        {aviso && <span className="text-amber-200">{aviso}</span>}
        <span>{mesa.nome} · Mapa 3D</span>
      </div>
      <Mapa3D mesaId={mesa.id} url={enderecoMapa(mesa)} fichas={fichas} combate={combate} />
    </main>
  );
}
