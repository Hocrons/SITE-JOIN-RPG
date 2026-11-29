"use client";

import { useEffect, useMemo, useState } from "react";
import { useAoVivo } from "./aoVivo";
import { supabase } from "./supabase";
import { reduzirComTransparencia, type DadosTokens, type Faccao, type Token } from "./tokens";
import type { Personagem } from "./tipos";

export interface ItemBiblioteca {
  id: string;
  mesa_id: string;
  chave: string;
  nome: string;
  grupo: string;
  variante: string;
  imagem_caminho: string | null;
  faccao: Faccao;
  tamanho: number;
  visivel: boolean;
  nota: string;
  personagem_id: string | null;
  altura_m?: number | null;
}
type L<T> = T & Record<string, unknown>;

/** Lado máximo das imagens guardadas (corpo inteiro fica nítido mesmo com zoom). */
const LADO = 768;

const NOMES_GRUPO: Record<string, string> = {
  imperio: "Império",
  rebeliao: "Rebelião",
  independentes: "Independentes",
  outros: "Outros",
  centro_canario: "Centro Canário",
  jogadores: "Jogadores",
  agentes: "Agentes",
  criaturas: "Criaturas",
  ameacas: "Ameaças",
};
export function nomeGrupo(slug: string) {
  const s = slug.trim();
  if (!s) return "";
  const k = s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s-]+/g, "_");
  return NOMES_GRUPO[k] ?? s.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
export function nomeVariante(v: string) {
  const t = v.replace(/[_-]+/g, " ").trim();
  if (!t || t === "padrao" || t === "padrão") return "Padrão";
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Biblioteca de tokens do mestre, ao vivo, com as miniaturas assinadas em lote. */
export function useBiblioteca(mesaId: string | null | undefined) {
  const itens = useAoVivo<L<ItemBiblioteca>>("biblioteca_tokens", mesaId, {
    chave: (i) => String(i.id),
    ordenar: (a, b) => a.grupo.localeCompare(b.grupo, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR") || ordemVariante(a.variante) - ordemVariante(b.variante) || a.variante.localeCompare(b.variante),
  });
  const [urls, setUrls] = useState<Record<string, string>>({});
  const caminhos = useMemo(() => itens.linhas.map((i) => i.imagem_caminho).filter((c): c is string => !!c), [itens.linhas]);

  // assina só o que ainda não tem URL (uma chamada para todos)
  useEffect(() => {
    const faltam = caminhos.filter((c) => !urls[c]);
    if (!faltam.length) return;
    let vivo = true;
    supabase()
      .storage.from("midia")
      .createSignedUrls(faltam, 3600 * 6)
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
  }, [caminhos, urls]);

  async function salvar(i: ItemBiblioteca, patch: Partial<ItemBiblioteca>) {
    itens.setLinhas((l) => l.map((x) => (x.id === i.id ? { ...x, ...patch } : x)));
    const { error } = await supabase().from("biblioteca_tokens").update(patch).eq("id", i.id);
    if (error) {
      alert(error.message);
      itens.recarregar();
    }
  }

  async function excluir(i: ItemBiblioteca) {
    if (i.imagem_caminho) await supabase().storage.from("midia").remove([i.imagem_caminho]);
    const { error } = await supabase().from("biblioteca_tokens").delete().eq("id", i.id);
    if (error) alert(error.message);
    else itens.setLinhas((l) => l.filter((x) => x.id !== i.id));
  }

  /** Sobe uma imagem e grava (ou atualiza, pela chave) o item da biblioteca. */
  async function guardar(
    dados: { chave: string; nome: string; grupo: string; variante: string; visivel?: boolean; nota?: string; faccao?: Faccao; personagem_id?: string | null },
    imagem: Blob,
    existentes: Map<string, ItemBiblioteca>,
  ) {
    const sb = supabase();
    let blob: Blob = imagem;
    let ext = "png";
    try {
      const r = await reduzirComTransparencia(imagem, LADO);
      blob = r.blob;
      ext = r.ext;
    } catch {
      /* manda como veio */
    }
    const chaveArquivo = dados.chave.replace(/[^a-z0-9_-]+/gi, "_").slice(0, 60);
    const caminho = `biblioteca/${mesaId}/${chaveArquivo}-${Date.now()}.${ext}`;
    const { error: eUp } = await sb.storage.from("midia").upload(caminho, blob, { contentType: blob.type, cacheControl: "31536000" });
    if (eUp) throw new Error(`${dados.nome}: ${eUp.message}`);
    const antigo = existentes.get(dados.chave);
    if (antigo) {
      // o que o mestre ajustou no site (borda, tamanho, ficha) fica; o pacote manda no resto
      const patch = { nome: dados.nome, grupo: dados.grupo, variante: dados.variante, nota: dados.nota ?? antigo.nota, visivel: dados.visivel ?? antigo.visivel, imagem_caminho: caminho };
      const { error } = await sb.from("biblioteca_tokens").update(patch).eq("id", antigo.id);
      if (error) throw new Error(error.message);
      if (antigo.imagem_caminho) await sb.storage.from("midia").remove([antigo.imagem_caminho]);
    } else {
      const { error } = await sb.from("biblioteca_tokens").insert({
        mesa_id: mesaId,
        chave: dados.chave,
        nome: dados.nome,
        grupo: dados.grupo,
        variante: dados.variante,
        visivel: dados.visivel ?? true,
        nota: dados.nota ?? "",
        faccao: dados.faccao ?? "neutro",
        personagem_id: dados.personagem_id ?? null,
        imagem_caminho: caminho,
      });
      if (error) throw new Error(error.message);
    }
  }

  /**
   * Importa o pacote de tokens (.zip). Com manifest.json, usa nome, facção, variante e
   * visibilidade de lá; sem manifest, usa as pastas (grupo) e o nome do arquivo.
   * Rodar de novo com o pacote atualizado só troca as imagens e acrescenta as novas.
   */
  async function importarPacote(arquivo: File, personagens: Personagem[], aoProgredir: (t: string) => void) {
    const { unzip } = await import("fflate");
    aoProgredir("Abrindo o pacote…");
    const buf = new Uint8Array(await arquivo.arrayBuffer());
    const arquivos = await new Promise<Record<string, Uint8Array>>((ok, falha) => unzip(buf, (e, r) => (e ? falha(e) : ok(r))));
    const nomes = Object.keys(arquivos).filter((n) => !n.startsWith("__MACOSX") && !n.split("/").pop()!.startsWith("."));
    const manifestNome = nomes.find((n) => n.toLowerCase().endsWith("manifest.json"));
    const base = manifestNome ? manifestNome.slice(0, manifestNome.length - "manifest.json".length) : "";
    const ehImagem = (n: string) => /\.(png|webp|jpe?g)$/i.test(n);

    type Entrada = { chave: string; nome: string; grupo: string; variante: string; visivel?: boolean; nota?: string; caminho: string };
    let entradas: Entrada[] = [];
    if (manifestNome) {
      const m = JSON.parse(new TextDecoder().decode(arquivos[manifestNome])) as {
        tokens?: { id: string; nome: string; faccao?: string; variante?: string; arquivo: string; visivel_para_jogadores?: boolean; nota?: string }[];
      };
      entradas = (m.tokens ?? []).map((t) => ({
        chave: t.id,
        nome: t.nome,
        grupo: nomeGrupo(t.faccao ?? ""),
        variante: t.variante || "padrao",
        visivel: t.visivel_para_jogadores ?? true,
        nota: t.nota ?? "",
        caminho: base + t.arquivo,
      }));
      // imagens que estão no zip mas não no manifest também entram
      const listadas = new Set(entradas.map((e) => e.caminho));
      for (const n of nomes) if (ehImagem(n) && !listadas.has(n)) entradas.push(entradaPorCaminho(n.slice(base.length), n));
    } else {
      entradas = nomes.filter(ehImagem).map((n) => entradaPorCaminho(n, n));
    }

    const existentes = new Map(itens.linhas.map((i) => [i.chave, i as ItemBiblioteca]));
    const porNome = (nome: string) => {
      const n = sem(nome);
      return personagens.find((p) => sem(p.nome) === n) ?? personagens.find((p) => sem(p.nome).split(" ")[0] === n.split(" ")[0] && n.split(" ")[0].length > 3);
    };
    const erros: string[] = [];
    let feitos = 0;
    for (const e of entradas) {
      aoProgredir(`Enviando ${feitos + 1} de ${entradas.length}: ${e.nome}…`);
      const bytes = arquivos[e.caminho];
      if (!bytes) {
        erros.push(`${e.nome}: arquivo ${e.caminho} não está no zip`);
        continue;
      }
      const tipo = /\.webp$/i.test(e.caminho) ? "image/webp" : /\.jpe?g$/i.test(e.caminho) ? "image/jpeg" : "image/png";
      try {
        const p = porNome(e.nome);
        await guardar(
          { ...e, faccao: p?.tipo === "pj" ? "agente" : undefined, personagem_id: p?.id ?? null },
          new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo }),
          existentes,
        );
        feitos++;
      } catch (err) {
        erros.push(err instanceof Error ? err.message : String(err));
      }
    }
    await itens.recarregar();
    aoProgredir("");
    return { feitos, erros };
  }

  return { itens: itens.linhas as ItemBiblioteca[], urls, salvar, excluir, guardar, importarPacote, recarregar: itens.recarregar };
}

export type DadosBiblioteca = ReturnType<typeof useBiblioteca>;

function entradaPorCaminho(relativo: string, caminho: string) {
  const partes = relativo.split("/").filter(Boolean);
  const arquivo = partes.pop()!.replace(/\.[^.]+$/, "");
  const grupo = nomeGrupo(partes[0] ?? "");
  const nome = arquivo.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { chave: (partes.concat(arquivo).join("_") || arquivo).toLowerCase(), nome, grupo, variante: "padrao", caminho };
}

function ordemVariante(v: string) {
  const s = sem(v);
  if (s === "padrao" || !s) return 0;
  if (s.includes("ferid")) return 2;
  if (s.includes("caid")) return 3;
  return 1;
}

/** Pôr um item da biblioteca no mapa: cria o token e copia a imagem para ele. */
export async function colocarNoMapa(item: ItemBiblioteca, cenaId: string, pos: { c: number; l: number }, dt: DadosTokens) {
  const t = await dt.criar({
    cena_id: cenaId,
    nome: item.nome.split(" ")[0].length >= 3 ? item.nome.split(" ").slice(0, 2).join(" ") : item.nome,
    faccao: item.faccao,
    tamanho: item.tamanho,
    oculto: !item.visivel,
    personagem_id: item.personagem_id,
    biblioteca_id: item.id,
    altura_m: item.altura_m ?? null,
    coluna: pos.c,
    linha: pos.l,
  });
  if (!t || !item.imagem_caminho) return t;
  await copiarImagem(item, t, dt);
  return t;
}

/** Troca a imagem de um token por outra variante da biblioteca (ferido, caído…). */
export async function trocarVariante(t: Token, item: ItemBiblioteca, dt: DadosTokens) {
  if (!item.imagem_caminho) return;
  await copiarImagem(item, t, dt);
}

async function copiarImagem(item: ItemBiblioteca, t: Token, dt: DadosTokens) {
  const sb = supabase();
  const destino = `tokens/${t.mesa_id}/${t.id}/${Date.now()}.${item.imagem_caminho!.split(".").pop()}`;
  const { error } = await sb.storage.from("midia").copy(item.imagem_caminho!, destino);
  if (error) {
    alert(`Não foi possível copiar a imagem: ${error.message}`);
    return;
  }
  const antiga = t.imagem_caminho;
  await dt.salvar(t, { imagem_caminho: destino, biblioteca_id: item.id });
  if (antiga && antiga !== destino) await sb.storage.from("midia").remove([antiga]);
}
