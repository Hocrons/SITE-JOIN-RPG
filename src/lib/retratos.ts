"use client";

import { useCallback, useEffect, useState } from "react";
import { reduzir } from "./cenas";
import { supabase } from "./supabase";
import type { Personagem } from "./tipos";

/**
 * Retratos do modo Cinema. Cada personagem pode ter vários (um por traje), guardados em
 * personagens/<mesa>/<personagem>/retrato-<traje>-<data>.webp. O ativo fica em personagens.retrato_caminho.
 */
export interface Retrato {
  caminho: string;
  traje: string;
}

const PASTA = (mesaId: string, personagemId: string) => `personagens/${mesaId}/${personagemId}`;

export function slugTraje(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "padrao"
  );
}

export function nomeDoTraje(traje: string) {
  if (traje === "padrao") return "Padrão";
  const t = traje.replace(/[-_]+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function trajeDoArquivo(nome: string) {
  const m = nome.match(/^retrato-(.+)-\d{10,}\.\w+$/);
  return m ? m[1] : "padrao";
}

export function useRetratos(mesaId: string, personagemId: string) {
  const [retratos, setRetratos] = useState<Retrato[]>([]);
  const recarregar = useCallback(async () => {
    const { data } = await supabase().storage.from("midia").list(PASTA(mesaId, personagemId), { limit: 100, search: "retrato-" });
    setRetratos(
      (data ?? [])
        .filter((o) => o.name.startsWith("retrato-"))
        .map((o) => ({ caminho: `${PASTA(mesaId, personagemId)}/${o.name}`, traje: trajeDoArquivo(o.name) }))
        .sort((a, b) => (a.traje === "padrao" ? -1 : b.traje === "padrao" ? 1 : a.traje.localeCompare(b.traje))),
    );
  }, [mesaId, personagemId]);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { retratos, recarregar };
}

/** Envia um retrato (mantém a transparência). Se já houver um com o mesmo traje, ele é substituído. */
export async function enviarRetrato(mesaId: string, personagemId: string, arquivo: Blob, traje: string, existentes: Retrato[]) {
  const bitmap = await createImageBitmap(arquivo);
  const r = await reduzir(bitmap, 1600);
  bitmap.close();
  const t = slugTraje(traje);
  const destino = `${PASTA(mesaId, personagemId)}/retrato-${t}-${Date.now()}.${r.ext}`;
  const sb = supabase();
  const { error } = await sb.storage.from("midia").upload(destino, r.blob, { contentType: r.blob.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  const antigos = existentes.filter((x) => x.traje === t).map((x) => x.caminho);
  return { caminho: destino, antigos };
}

/* ------------------------------------------------------------------ importação em lote (mestre) */

export interface ArquivoRetrato {
  arquivo: string;
  bytes: Uint8Array;
  personagemId: string | null;
  traje: string;
}

function distancia(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let anterior = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = t;
    }
  }
  return d[b.length];
}

/** "gabriela_rebeliao.png" → Gabriella Hills, traje "rebeliao". Sem traje no nome, vira "padrao". */
export function adivinharDono(arquivo: string, pjs: Personagem[]) {
  const base = slugTraje(arquivo.split("/").pop()!.replace(/\.\w+$/, ""));
  const partes = base.split("-");
  const parece = (w: string, chave: string) => {
    if (w === chave) return true;
    if (chave.length >= 4 && w.length >= 4 && (w.startsWith(chave) || chave.startsWith(w))) return true;
    return chave.length >= 5 && distancia(w, chave) <= 1;
  };
  const achado = pjs.find((p) => slugTraje(p.nome).split("-").some((w) => parece(w, partes[0])));
  if (achado) {
    // as palavras seguintes que também são do nome ("gabriella_hills_rebeliao") não entram no traje
    const nome = slugTraje(achado.nome).split("-");
    let n = 1;
    while (n < partes.length && nome.some((w) => parece(w, partes[n]))) n++;
    return { personagemId: achado.id, traje: partes.slice(n).join("-") || "padrao" };
  }
  return { personagemId: null, traje: base };
}

export async function lerZipRetratos(arquivo: File, pjs: Personagem[]): Promise<ArquivoRetrato[]> {
  const { unzip } = await import("fflate");
  const buf = new Uint8Array(await arquivo.arrayBuffer());
  const arquivos = await new Promise<Record<string, Uint8Array>>((ok, falha) => unzip(buf, (e, r) => (e ? falha(e) : ok(r))));
  return Object.entries(arquivos)
    .filter(([nome, b]) => b.length > 0 && /\.(png|webp)$/i.test(nome) && !nome.split("/").some((p) => p.startsWith(".") || p === "__MACOSX"))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([nome, bytes]) => ({ arquivo: nome, bytes, ...adivinharDono(nome, pjs) }));
}
