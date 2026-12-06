"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Mapa3D } from "@/components/Mapa3D";
import { useSessao } from "@/lib/sessao";

/** Mapa 3D em tela cheia, para mestre e jogadores da mesa atual. */
export default function PaginaMapa3D() {
  const router = useRouter();
  const { carregando, membro, mesa } = useSessao();
  useEffect(() => {
    if (!carregando && !membro) router.replace("/");
  }, [carregando, membro, router]);
  if (!membro || !mesa) return <p className="p-10 text-center text-lg italic">Abrindo o mapa 3D…</p>;
  return (
    <main className="min-h-dvh bg-black p-2">
      <div className="mb-2 flex items-center justify-between text-sm text-white/80">
        <Link href={membro.papel === "mestre" ? "/mestre" : "/ficha"} className="underline">
          ← Voltar
        </Link>
        <span>{mesa.nome} · Mapa 3D</span>
      </div>
      <Mapa3D mesaId={mesa.id} />
    </main>
  );
}
