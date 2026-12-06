"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Mesa } from "./tipos";

const CHAVE = "paratus.mapa3d.pendente";
const ENDERECO_VALIDO = /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/;

/** Guarda o ?servidor=… que o programa do mestre mandou (sobrevive ao login, se o mestre ainda não tiver entrado). */
export function guardarServidorDaUrl(): void {
  const novo = new URLSearchParams(window.location.search).get("servidor")?.toLowerCase().replace(/\/+$/, "");
  if (!novo) return;
  history.replaceState(null, "", window.location.pathname);
  if (ENDERECO_VALIDO.test(novo)) localStorage.setItem(CHAVE, novo);
}

/** Para o mestre: grava na mesa o endereço pendente. Devolve um aviso para mostrar. */
export function useAplicarServidorPendente(mesa: Mesa | null, eMestre: boolean): string | null {
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    guardarServidorDaUrl();
  }, []);
  useEffect(() => {
    if (!mesa || !eMestre) return;
    const novo = localStorage.getItem(CHAVE);
    if (!novo) return;
    localStorage.removeItem(CHAVE);
    if (novo === mesa.vtt_url) return;
    void supabase()
      .from("mesas")
      .update({ vtt_url: novo, vtt_url_em: new Date().toISOString() })
      .eq("id", mesa.id)
      .then(({ error }) => setAviso(error ? `Não consegui salvar o endereço do mapa: ${error.message}` : "Mapa 3D ligado! Os jogadores já podem abrir."));
  }, [mesa, eMestre]);
  return aviso;
}
