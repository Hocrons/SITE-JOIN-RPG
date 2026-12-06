"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { CombateMapa, FichaMapa } from "@/lib/mapa3dFichas";

/** Endereço fixo opcional (servidor na nuvem). Sem ele, vale o endereço que o programa do mestre grava na mesa. */
export const URL_VTT_PADRAO = process.env.NEXT_PUBLIC_VTT_URL?.replace(/\/+$/, "") ?? "";

/** Endereço do mapa 3D da mesa: o da sessão atual (PC do mestre) ou o fixo. */
export const enderecoMapa = (mesa: { vtt_url?: string | null } | null | undefined) => mesa?.vtt_url || URL_VTT_PADRAO;

type Estado = "verificando" | "ligado" | "desligado";

/**
 * Mapa 3D embutido. O VTT roda em outro endereço; quando ele avisa que está pronto, mandamos a sessão do
 * Supabase (token de acesso) e a mesa só para a origem do VTT. O servidor do VTT confere tudo no Supabase:
 * papel (mestre/jogador) e personagem vêm do banco, nunca do navegador.
 */
export function Mapa3D({
  mesaId,
  url,
  fichas,
  combate,
  altura = "calc(100dvh - 4rem)",
}: {
  mesaId: string;
  url: string;
  fichas?: Record<string, FichaMapa>;
  combate?: CombateMapa;
  altura?: string;
}) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const [estado, setEstado] = useState<Estado>("verificando");
  const [tentativa, setTentativa] = useState(0);
  const [pronto, setPronto] = useState(false);
  const origem = url ? new URL(url).origin : "";

  useEffect(() => {
    if (!url) return;
    let vivo = true;
    setEstado("verificando");
    fetch(`${url}/api/health`, { cache: "no-store", signal: AbortSignal.timeout(8000) })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && setEstado(j?.ok ? "ligado" : "desligado"))
      .catch(() => vivo && setEstado("desligado"));
    return () => {
      vivo = false;
    };
  }, [url, tentativa]);

  useEffect(() => {
    if (!origem || estado !== "ligado") return;
    const sb = supabase();
    const enviar = async () => {
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (token) quadro.current?.contentWindow?.postMessage({ type: "paratus-vtt-auth", accessToken: token, mesaId }, origem);
    };
    const aoMensagem = (e: MessageEvent) => {
      if (e.origin === origem && e.source === quadro.current?.contentWindow && e.data?.type === "paratus-vtt-ready") {
        void enviar();
        setPronto(true);
      }
    };
    window.addEventListener("message", aoMensagem);
    const { data: inscricao } = sb.auth.onAuthStateChange((evento) => {
      if (evento === "TOKEN_REFRESHED" || evento === "SIGNED_IN") void enviar();
    });
    return () => {
      window.removeEventListener("message", aoMensagem);
      inscricao.subscription.unsubscribe();
    };
  }, [origem, mesaId, estado]);

  // Deslocamento e ataques das fichas (o mesmo cálculo da Mesa 2D), sempre que mudarem.
  useEffect(() => {
    if (!pronto || !origem || !fichas) return;
    quadro.current?.contentWindow?.postMessage({ type: "paratus-vtt-sheets", fichas }, origem);
  }, [pronto, origem, fichas]);

  // Turno do combate do site: o mapa do mestre repassa ao servidor, que só deixa o jogador da vez se mover.
  useEffect(() => {
    if (!pronto || !origem || !combate) return;
    quadro.current?.contentWindow?.postMessage({ type: "paratus-vtt-combat", combate }, origem);
  }, [pronto, origem, combate]);

  const aviso = (texto: string) => (
    <div className="grid place-items-center gap-3 rounded border border-white/20 p-10 text-center text-white/90" style={{ minHeight: "40vh" }}>
      <p className="text-lg">{texto}</p>
      <button className="botao-ouro px-4 py-2" onClick={() => setTentativa((n) => n + 1)}>
        Tentar de novo
      </button>
    </div>
  );
  if (!url) return aviso("O mapa 3D ainda não foi ligado. O mestre precisa abrir o programa \"Iniciar Mapa 3D\" no computador dele.");
  if (estado === "verificando") return <p className="p-10 text-center italic text-white/80">Procurando o mapa 3D…</p>;
  if (estado === "desligado")
    return aviso("O mapa 3D está desligado. O mestre precisa abrir o programa \"Iniciar Mapa 3D\" (e deixá-lo aberto durante a sessão).");
  return (
    <iframe
      key={`${url}:${tentativa}`}
      ref={quadro}
      src={`${url}/?paratus`}
      title="Mapa 3D"
      className="w-full rounded border-0"
      style={{ height: altura }}
      allow="fullscreen"
      referrerPolicy="no-referrer"
    />
  );
}
