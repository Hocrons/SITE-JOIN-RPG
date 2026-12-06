"use client";

import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

/** Endereço do mapa 3D (servidor do VTT na Azure). Sem ele, o mapa 3D não aparece no site. */
export const URL_VTT = process.env.NEXT_PUBLIC_VTT_URL?.replace(/\/+$/, "") ?? "";

/**
 * Mapa 3D embutido. O VTT roda em outro endereço; quando ele avisa que está pronto, mandamos a sessão do
 * Supabase (token de acesso) e a mesa só para a origem do VTT. O servidor do VTT confere tudo no Supabase:
 * papel (mestre/jogador) e personagem vêm do banco, nunca do navegador.
 */
export function Mapa3D({ mesaId, altura = "calc(100dvh - 4rem)" }: { mesaId: string; altura?: string }) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const origem = URL_VTT ? new URL(URL_VTT).origin : "";

  useEffect(() => {
    if (!origem) return;
    const sb = supabase();
    const enviar = async () => {
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (token) quadro.current?.contentWindow?.postMessage({ type: "paratus-vtt-auth", accessToken: token, mesaId }, origem);
    };
    const aoMensagem = (e: MessageEvent) => {
      if (e.origin === origem && e.source === quadro.current?.contentWindow && e.data?.type === "paratus-vtt-ready") void enviar();
    };
    window.addEventListener("message", aoMensagem);
    // token renovado: o VTT usa o mais novo se precisar entrar de novo
    const { data: inscricao } = sb.auth.onAuthStateChange((evento) => {
      if (evento === "TOKEN_REFRESHED" || evento === "SIGNED_IN") void enviar();
    });
    return () => {
      window.removeEventListener("message", aoMensagem);
      inscricao.subscription.unsubscribe();
    };
  }, [origem, mesaId]);

  if (!URL_VTT) {
    return <p className="p-6 text-center italic">O mapa 3D ainda não foi configurado (NEXT_PUBLIC_VTT_URL).</p>;
  }
  return (
    <iframe
      ref={quadro}
      src={`${URL_VTT}/?paratus`}
      title="Mapa 3D"
      className="w-full rounded border-0"
      style={{ height: altura }}
      allow="fullscreen"
      referrerPolicy="no-referrer"
    />
  );
}
