"use client";

import { useEffect, useState } from "react";
import { useAoVivo } from "./aoVivo";
import { reduzir } from "./cenas";
import { supabase } from "./supabase";

/** Imagem de cena ou de item que o mestre mostra por cima do mapa. Só o mestre lê a biblioteca. */
export interface Ilustracao {
  id: string;
  mesa_id: string;
  chave: string | null;
  nome: string;
  local: string;
  tipo: "cena" | "item";
  sessao: number | null;
  nota: string;
  secreta: boolean;
  imagem_caminho: string | null;
  largura: number | null;
  altura: number | null;
  ordem: number;
}

export type Transicao = "esmaecer" | "zoom" | "cortina" | "corte";
export const TRANSICOES: { id: Transicao; nome: string }[] = [
  { id: "esmaecer", nome: "Esmaecer pelo preto" },
  { id: "zoom", nome: "Aproximar devagar" },
  { id: "cortina", nome: "Cortina" },
  { id: "corte", nome: "Corte seco" },
];

/** O que está na tela dos jogadores agora. */
export interface Exibicao {
  mesa_id: string;
  ilustracao_id: string | null;
  nome: string | null;
  imagem_caminho: string;
  largura: number | null;
  altura: number | null;
  transicao: Transicao;
  iniciada_em: string;
}

type L<T> = T & Record<string, unknown>;
/** Lado maior guardado: nítido em tela cheia sem pesar no celular. */
const LADO = 2560;

export function useIlustracoes(mesaId: string | null | undefined) {
  const lista = useAoVivo<L<Ilustracao>>("ilustracoes", mesaId, {
    chave: (i) => String(i.id),
    ordenar: (a, b) =>
      (a.sessao ?? 0) - (b.sessao ?? 0) || a.local.localeCompare(b.local, "pt-BR") || a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"),
  });
  const [urls, setUrls] = useState<Record<string, string>>({});
  const caminhos = lista.linhas.map((i) => i.imagem_caminho).filter((c): c is string => !!c);
  const faltam = caminhos.filter((c) => !urls[c]).join("|");

  useEffect(() => {
    const pedir = faltam ? faltam.split("|") : [];
    if (!pedir.length) return;
    let vivo = true;
    supabase()
      .storage.from("midia")
      .createSignedUrls(pedir, 3600 * 6)
      .then(({ data }) => {
        if (!vivo || !data) return;
        setUrls((u) => {
          const n = { ...u };
          for (const d of data) if (d.path && d.signedUrl) n[d.path] = d.signedUrl;
          return n;
        });
      });
    return () => {
      vivo = false;
    };
  }, [faltam]);

  async function salvar(i: Ilustracao, patch: Partial<Ilustracao>) {
    lista.setLinhas((l) => l.map((x) => (x.id === i.id ? { ...x, ...patch } : x)));
    const { error } = await supabase().from("ilustracoes").update(patch).eq("id", i.id);
    if (error) {
      alert(error.message);
      lista.recarregar();
    }
  }

  async function excluir(i: Ilustracao) {
    if (i.imagem_caminho) await supabase().storage.from("midia").remove([i.imagem_caminho]);
    const { error } = await supabase().from("ilustracoes").delete().eq("id", i.id);
    if (error) alert(error.message);
    else lista.setLinhas((l) => l.filter((x) => x.id !== i.id));
  }

  /** Reduz e sobe a imagem; devolve caminho e tamanho. */
  async function enviarImagem(blob: Blob) {
    const bitmap = await createImageBitmap(blob);
    const largura = bitmap.width;
    const altura = bitmap.height;
    const r = await reduzir(bitmap, LADO);
    bitmap.close();
    const f = Math.min(1, LADO / Math.max(largura, altura));
    const caminho = `mestre/${mesaId}/ilustracoes/${crypto.randomUUID()}.${r.ext}`;
    const { error } = await supabase().storage.from("midia").upload(caminho, r.blob, { contentType: r.blob.type, cacheControl: "31536000" });
    if (error) throw new Error(error.message);
    return { caminho, largura: Math.round(largura * f), altura: Math.round(altura * f) };
  }

  /** Grava ou atualiza (pela chave do pacote) uma ilustração com a imagem. */
  async function guardar(
    dados: { chave: string | null; nome: string; local?: string; tipo?: "cena" | "item"; sessao?: number | null; nota?: string; secreta?: boolean; ordem?: number },
    imagem: Blob,
  ) {
    const sb = supabase();
    const img = await enviarImagem(imagem);
    const antiga = dados.chave ? lista.linhas.find((x) => x.chave === dados.chave) : undefined;
    const linha = {
      nome: dados.nome.slice(0, 120),
      local: (dados.local ?? "").slice(0, 80),
      tipo: dados.tipo ?? "cena",
      sessao: dados.sessao ?? null,
      nota: dados.nota ?? "",
      secreta: dados.secreta ?? false,
      ordem: dados.ordem ?? 0,
      imagem_caminho: img.caminho,
      largura: img.largura,
      altura: img.altura,
    };
    if (antiga) {
      const { error } = await sb.from("ilustracoes").update(linha).eq("id", antiga.id);
      if (error) throw new Error(error.message);
      if (antiga.imagem_caminho) await sb.storage.from("midia").remove([antiga.imagem_caminho]);
    } else {
      const { error } = await sb.from("ilustracoes").insert({ mesa_id: mesaId, chave: dados.chave, ...linha });
      if (error) throw new Error(error.message);
    }
  }

  /**
   * Importa um .zip de ilustrações. Com cenas.json, usa nome, local, tipo, sessão e nota;
   * sem ele, usa a pasta como local e o nome do arquivo. Reimportar atualiza sem duplicar.
   */
  async function importarPacote(arquivo: File, aoProgredir: (t: string) => void) {
    const { unzip } = await import("fflate");
    aoProgredir("Abrindo o pacote…");
    const buf = new Uint8Array(await arquivo.arrayBuffer());
    const arquivos = await new Promise<Record<string, Uint8Array>>((ok, falha) => unzip(buf, (e, r) => (e ? falha(e) : ok(r))));
    const nomes = Object.keys(arquivos).filter((n) => !n.startsWith("__MACOSX") && !n.split("/").pop()!.startsWith("."));
    const ehImagem = (n: string) => /\.(png|webp|jpe?g)$/i.test(n);
    const indice = nomes.find((n) => /(^|\/)cenas\.json$/i.test(n) || /(^|\/)ilustracoes\.json$/i.test(n));
    type Entrada = { chave: string; nome: string; local: string; tipo: "cena" | "item"; sessao: number | null; nota: string; secreta: boolean; caminho: string; ordem: number };
    let entradas: Entrada[] = [];
    if (indice) {
      const base = indice.slice(0, indice.lastIndexOf("/") + 1);
      const j = JSON.parse(new TextDecoder().decode(arquivos[indice])) as {
        cenas?: { id: string; nome: string; local?: string; tipo?: string; sessao?: number; arquivo: string; visivel_para_jogadores?: boolean; nota?: string }[];
        ilustracoes?: { id: string; nome: string; local?: string; tipo?: string; sessao?: number; arquivo: string; visivel_para_jogadores?: boolean; nota?: string }[];
      };
      const achar = (c: string) => [c, base + c, base + c.split("/").pop()].find((x) => arquivos[x]) ?? c;
      entradas = (j.cenas ?? j.ilustracoes ?? []).map((c, k) => ({
        chave: c.id,
        nome: c.nome,
        local: c.local ?? "",
        tipo: c.tipo === "item" ? "item" : "cena",
        sessao: typeof c.sessao === "number" ? c.sessao : null,
        nota: c.nota ?? "",
        secreta: c.visivel_para_jogadores === false,
        caminho: achar(c.arquivo),
        ordem: k,
      }));
      const listadas = new Set(entradas.map((e) => e.caminho));
      for (const n of nomes) if (ehImagem(n) && !listadas.has(n)) entradas.push(porArquivo(n, entradas.length));
    } else {
      entradas = nomes.filter(ehImagem).map((n, k) => porArquivo(n, k));
    }
    const erros: string[] = [];
    let feitos = 0;
    for (const e of entradas) {
      aoProgredir(`Enviando ${feitos + erros.length + 1} de ${entradas.length}: ${e.nome}…`);
      const bytes = arquivos[e.caminho];
      if (!bytes) {
        erros.push(`${e.nome}: arquivo ${e.caminho} não está no zip`);
        continue;
      }
      try {
        const tipo = /\.webp$/i.test(e.caminho) ? "image/webp" : /\.jpe?g$/i.test(e.caminho) ? "image/jpeg" : "image/png";
        await guardar(e, new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo }));
        feitos++;
      } catch (err) {
        erros.push(`${e.nome}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    await lista.recarregar();
    aoProgredir("");
    return { feitos, erros };
  }

  return { itens: lista.linhas as Ilustracao[], urls, status: lista.status, salvar, excluir, guardar, importarPacote };
}
export type DadosIlustracoes = ReturnType<typeof useIlustracoes>;

function porArquivo(n: string, ordem: number) {
  const partes = n.split("/");
  const arquivo = partes.pop()!.replace(/\.[^.]+$/, "");
  const pasta = partes.pop() ?? "";
  const bonito = (s: string) => s.replace(/[_-]+/g, " ").trim().replace(/^\w/, (c) => c.toUpperCase());
  return {
    chave: arquivo.toLowerCase(),
    nome: bonito(arquivo.replace(/^item_/, "")),
    local: pasta && !/^(cenas|ilustracoes)$/i.test(pasta) ? bonito(pasta) : "",
    tipo: (/^item_/.test(arquivo) ? "item" : "cena") as "cena" | "item",
    sessao: null,
    nota: "",
    secreta: false,
    caminho: n,
    ordem,
  };
}

/** A ilustração que está na tela agora (todos recebem, em tempo real). */
export function useExibicao(mesaId: string | null | undefined) {
  const linhas = useAoVivo<L<Exibicao>>("exibicoes", mesaId, { chave: (e) => String(e.mesa_id) });
  const atual = (linhas.linhas[0] as Exibicao | undefined) ?? null;

  async function exibir(ilustracaoId: string, mostrarNome: boolean, transicao: Transicao) {
    const { data, error } = await supabase().rpc("exibir_ilustracao", {
      p_mesa: mesaId,
      p_ilustracao: ilustracaoId,
      p_mostrar_nome: mostrarNome,
      p_transicao: transicao,
    });
    if (error) return alert(error.message);
    if (data) linhas.setLinhas([data as L<Exibicao>]);
  }

  async function encerrar() {
    linhas.setLinhas([]);
    const { error } = await supabase().rpc("encerrar_ilustracao", { p_mesa: mesaId });
    if (error) {
      alert(error.message);
      linhas.recarregar();
    }
  }

  return { atual, exibir, encerrar };
}
export type DadosExibicao = ReturnType<typeof useExibicao>;
