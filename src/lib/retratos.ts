"use client";

import { useCallback, useEffect, useState } from "react";
import { reduzir } from "./cenas";
import { supabase } from "./supabase";
import type { Personagem } from "./tipos";

/**
 * Retratos do modo Cinema. Só o mestre vê a coleção (tabela retratos, migração 0040) e escolhe o
 * ativo (personagens.retrato_caminho). Os arquivos ficam em mestre/<mesa>/retratos/<personagem>/<id>.webp,
 * sem o nome do traje, e o jogador só consegue abrir o que está ativo.
 */
export interface Retrato {
  id: string;
  mesa_id: string;
  personagem_id: string;
  traje: string;
  caminho: string;
  criado_em: string;
}

export function slugTraje(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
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

export function useRetratosMestre(mesaId: string | null | undefined) {
  const [retratos, setRetratos] = useState<Retrato[]>([]);
  const recarregar = useCallback(async () => {
    if (!mesaId) return;
    const { data } = await supabase().from("retratos").select("*").eq("mesa_id", mesaId).order("criado_em");
    setRetratos((data ?? []) as Retrato[]);
  }, [mesaId]);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { retratos, recarregar };
}

/**
 * Guarda um retrato na coleção do mestre (mantém a transparência). Um traje com o mesmo nome
 * substitui o anterior e, se o anterior estava ativo, o novo passa a ser o ativo.
 */
export async function guardarRetrato(p: Pick<Personagem, "id" | "mesa_id" | "retrato_caminho">, arquivo: Blob, traje: string, colecao: Retrato[]) {
  const sb = supabase();
  const bitmap = await createImageBitmap(arquivo);
  const r = await reduzir(bitmap, 1600);
  bitmap.close();
  const t = slugTraje(traje);
  const caminho = `mestre/${p.mesa_id}/retratos/${p.id}/${crypto.randomUUID()}.${r.ext}`;
  const { error } = await sb.storage.from("midia").upload(caminho, r.blob, { contentType: r.blob.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  const { data, error: e2 } = await sb.from("retratos").insert({ mesa_id: p.mesa_id, personagem_id: p.id, traje: t, caminho }).select().single();
  if (e2) {
    await sb.storage.from("midia").remove([caminho]);
    throw new Error(e2.message);
  }
  const antigos = colecao.filter((x) => x.personagem_id === p.id && x.traje === t);
  const eraAtivo = antigos.some((x) => x.caminho === p.retrato_caminho);
  if (eraAtivo) await ativarRetrato(p.id, caminho);
  for (const x of antigos) await excluirRetrato(x, false);
  return data as Retrato;
}

export async function ativarRetrato(personagemId: string, caminho: string | null) {
  const { error } = await supabase().from("personagens").update({ retrato_caminho: caminho }).eq("id", personagemId);
  if (error) throw new Error(error.message);
}

export async function excluirRetrato(r: Retrato, eraAtivo: boolean) {
  const sb = supabase();
  if (eraAtivo) await ativarRetrato(r.personagem_id, null);
  await sb.from("retratos").delete().eq("id", r.id);
  await sb.storage.from("midia").remove([r.caminho]);
}

/** Apaga retratos da versão anterior, que ficavam na pasta do jogador (todos podiam abrir). */
export async function limparRetratosAntigos(mesaId: string, ids: string[]) {
  const sb = supabase();
  let n = 0;
  for (const id of ids) {
    const pasta = `personagens/${mesaId}/${id}`;
    const { data } = await sb.storage.from("midia").list(pasta, { limit: 100, search: "retrato-" });
    const velhos = (data ?? []).filter((o) => o.name.startsWith("retrato-")).map((o) => `${pasta}/${o.name}`);
    if (velhos.length) {
      await sb.storage.from("midia").remove(velhos);
      n += velhos.length;
    }
  }
  return n;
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
