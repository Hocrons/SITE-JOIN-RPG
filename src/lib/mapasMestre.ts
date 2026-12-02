"use client";

import { useAoVivo } from "./aoVivo";
import { reduzir, type Cena, type DadosCenas } from "./cenas";
import { supabase } from "./supabase";

/** O que é só do mestre num mapa: versão numerada, legenda, sessão e a chave do pacote. */
export interface CenaMestre {
  cena_id: string;
  mesa_id: string;
  chave: string | null;
  sessao: number | null;
  andar: string | null;
  legenda: string;
  secreta: boolean;
  mapa_mestre_caminho: string | null;
  mapa_mestre_leve_caminho: string | null;
}
type L<T> = T & Record<string, unknown>;

export function useCenasMestre(mesaId: string | null | undefined) {
  const linhas = useAoVivo<L<CenaMestre>>("cenas_mestre", mesaId, { chave: (c) => String(c.cena_id) });
  const porCena = new Map(linhas.linhas.map((c) => [c.cena_id, c as CenaMestre]));

  async function salvar(cenaId: string, patch: Partial<CenaMestre>) {
    const atual = porCena.get(cenaId);
    linhas.setLinhas((l) =>
      atual ? l.map((x) => (x.cena_id === cenaId ? { ...x, ...patch } : x)) : [...l, { cena_id: cenaId, mesa_id: mesaId!, legenda: "", secreta: false, ...patch } as L<CenaMestre>],
    );
    const { error } = await supabase()
      .from("cenas_mestre")
      .upsert({ cena_id: cenaId, mesa_id: mesaId, ...patch }, { onConflict: "cena_id" });
    if (error) {
      alert(error.message);
      linhas.recarregar();
    }
  }

  return { porCena, salvar, recarregar: linhas.recarregar };
}
export type DadosCenasMestre = ReturnType<typeof useCenasMestre>;

/* ------------------------------------------------------------------ importação */

interface MapaPacote {
  id: string;
  nome: string;
  local?: string | null;
  andar?: string | null;
  sessao?: number | null;
  arquivo: string;
  arquivo_mestre?: string | null;
  visivel_para_jogadores?: boolean;
  legenda_mestre?: string | null;
}

const ehImagem = (n: string) => /\.(png|webp|jpe?g)$/i.test(n);
const tipoDe = (n: string) => (/\.webp$/i.test(n) ? "image/webp" : /\.jpe?g$/i.test(n) ? "image/jpeg" : "image/png");
const titulo = (s: string) => s.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\w/, (c) => c.toUpperCase());

/** Lê o pacote: com mapas.json usa nome, local, andar e legenda; sem ele, pareia "x.png" com "x_mestre.png". */
function lerPacote(arquivos: Record<string, Uint8Array>): { mapas: MapaPacote[]; base: string } {
  const nomes = Object.keys(arquivos).filter((n) => !n.startsWith("__MACOSX") && !n.split("/").pop()!.startsWith("."));
  const indice = nomes.find((n) => /(^|\/)mapas\.json$/i.test(n));
  if (indice) {
    const base = indice.slice(0, indice.length - "mapas.json".length);
    const j = JSON.parse(new TextDecoder().decode(arquivos[indice])) as { mapas?: MapaPacote[] };
    // o caminho no índice pode vir com ou sem a pasta ("mapas/x.png" ou "x.png")
    const achar = (c: string | null | undefined) => {
      if (!c) return null;
      return [c, base + c, base + c.split("/").pop()].find((x) => arquivos[x]) ?? null;
    };
    const mapas = (j.mapas ?? [])
      .map((m) => ({ ...m, arquivo: achar(m.arquivo) ?? m.arquivo, arquivo_mestre: achar(m.arquivo_mestre) }))
      .filter((m) => m.id && m.arquivo);
    return { mapas, base };
  }
  const imagens = nomes.filter(ehImagem);
  const mestre = new Set(imagens.filter((n) => /_mestre\.[a-z]+$/i.test(n)));
  const mapas = imagens
    .filter((n) => !mestre.has(n))
    .map((n) => {
      const id = n.split("/").pop()!.replace(/\.[^.]+$/, "");
      const pasta = n.split("/").slice(-2, -1)[0] ?? "";
      const par = imagens.find((x) => x.replace(/_mestre(\.[a-z]+)$/i, "$1") === n && mestre.has(x)) ?? null;
      return { id, nome: titulo(id), local: pasta && pasta !== "mapas" ? titulo(pasta) : "", arquivo: n, arquivo_mestre: par };
    });
  return { mapas, base: "" };
}

/** Nome mostrado no seletor: "Subsolo 1: Subsolo dos cientistas" quando há andar. */
export function nomeDoMapa(m: { nome: string; andar?: string | null }) {
  return (m.andar ? `${m.andar}: ${m.nome}` : m.nome).slice(0, 80);
}

/**
 * Importa um .zip de mapas: cada mapa vira (ou atualiza) uma cena do tabuleiro, na região do local.
 * A imagem limpa é a dos jogadores; a "_mestre" fica numa pasta que só o mestre lê.
 * Rodar de novo com o pacote atualizado troca as imagens e a legenda, sem duplicar.
 */
export async function importarMapas(
  arquivo: File,
  mesaId: string,
  cenas: DadosCenas,
  mestre: DadosCenasMestre,
  aoProgredir: (t: string) => void,
) {
  const { unzip } = await import("fflate");
  aoProgredir("Abrindo o pacote…");
  const buf = new Uint8Array(await arquivo.arrayBuffer());
  const arquivos = await new Promise<Record<string, Uint8Array>>((ok, falha) => unzip(buf, (e, r) => (e ? falha(e) : ok(r))));
  const { mapas } = lerPacote(arquivos);
  if (!mapas.length) throw new Error("Não achei mapas no pacote (nem mapas.json nem imagens).");

  const sb = supabase();
  const { data: chaves } = await sb.from("cenas_mestre").select("cena_id, chave").eq("mesa_id", mesaId);
  const porChave = new Map((chaves ?? []).filter((c) => c.chave).map((c) => [c.chave as string, c.cena_id as string]));
  const ordemNaRegiao = new Map<string, number>();
  const erros: string[] = [];
  let novos = 0;
  let atualizados = 0;

  for (let k = 0; k < mapas.length; k++) {
    const m = mapas[k];
    const nome = nomeDoMapa(m);
    const regiao = (m.local ?? "").trim().slice(0, 60);
    aoProgredir(`Mapa ${k + 1} de ${mapas.length}: ${nome}…`);
    try {
      const bytes = arquivos[m.arquivo];
      if (!bytes) throw new Error(`arquivo ${m.arquivo} não está no zip`);

      // cena: a que veio deste mapa antes, ou uma nova
      const ordem = ordemNaRegiao.get(regiao) ?? 0;
      ordemNaRegiao.set(regiao, ordem + 1);
      let cena: Cena | null = null;
      const existente = porChave.get(m.id);
      if (existente) {
        const { data } = await sb.from("cenas").update({ nome, regiao, ordem }).eq("id", existente).select().single();
        cena = (data as Cena) ?? null;
      }
      if (!cena) {
        const { data, error } = await sb.from("cenas").insert({ mesa_id: mesaId, nome, regiao, ordem }).select().single();
        if (error || !data) throw new Error(error?.message ?? "não foi possível criar a cena");
        cena = data as Cena;
        novos++;
      } else atualizados++;

      // versão dos jogadores: mesmo caminho que o envio manual (original, otimizado e leve)
      const limpa = await enviarVersoes(bytes, m.arquivo, `cenas/${mesaId}/${cena.id}`, true);
      const antigos = [cena.mapa_caminho, cena.mapa_leve_caminho, cena.mapa_original_caminho].filter(Boolean) as string[];
      const { error: eC } = await sb
        .from("cenas")
        .update({
          mapa_original_caminho: limpa.original,
          mapa_caminho: limpa.mapa,
          mapa_leve_caminho: limpa.leve,
          mapa_largura: limpa.largura,
          mapa_altura: limpa.altura,
        })
        .eq("id", cena.id);
      if (eC) throw new Error(eC.message);
      if (antigos.length) await sb.storage.from("midia").remove(antigos);

      // versão do mestre: só otimizada e leve, na pasta do mestre
      const antes = mestre.porCena.get(cena.id);
      let mestreCaminhos: { mapa: string; leve: string } | null = null;
      const bytesMestre = m.arquivo_mestre ? arquivos[m.arquivo_mestre] : null;
      if (bytesMestre) {
        const v = await enviarVersoes(bytesMestre, m.arquivo_mestre!, `mestre/${mesaId}/mapas/${cena.id}`, false);
        mestreCaminhos = { mapa: v.mapa, leve: v.leve };
      }
      const { error: eM } = await sb.from("cenas_mestre").upsert(
        {
          cena_id: cena.id,
          mesa_id: mesaId,
          chave: m.id,
          sessao: m.sessao ?? null,
          andar: m.andar ?? null,
          legenda: m.legenda_mestre ?? "",
          secreta: m.visivel_para_jogadores === false,
          ...(mestreCaminhos ? { mapa_mestre_caminho: mestreCaminhos.mapa, mapa_mestre_leve_caminho: mestreCaminhos.leve } : {}),
          atualizado_em: new Date().toISOString(),
        },
        { onConflict: "cena_id" },
      );
      if (eM) throw new Error(eM.message);
      if (mestreCaminhos && antes) {
        const velhos = [antes.mapa_mestre_caminho, antes.mapa_mestre_leve_caminho].filter(Boolean) as string[];
        if (velhos.length) await sb.storage.from("midia").remove(velhos);
      }
    } catch (e) {
      erros.push(`${nome}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  await Promise.all([mestre.recarregar(), cenas.recarregar()]);
  aoProgredir("");
  return { novos, atualizados, erros, total: mapas.length };
}

async function enviarVersoes(bytes: Uint8Array, nome: string, pasta: string, comOriginal: boolean) {
  const tipo = tipoDe(nome);
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipo });
  const bitmap = await createImageBitmap(blob);
  const largura = bitmap.width;
  const altura = bitmap.height;
  const otimizado = await reduzir(bitmap, 4096);
  const leve = await reduzir(bitmap, 2048);
  bitmap.close();
  const base = `${pasta}/${Date.now()}`;
  const ext = (nome.split(".").pop() || "png").toLowerCase();
  const envios: [string, Blob][] = [
    ...(comOriginal ? ([[`${base}-original.${ext}`, blob]] as [string, Blob][]) : []),
    [`${base}-mapa.${otimizado.ext}`, otimizado.blob],
    [`${base}-leve.${leve.ext}`, leve.blob],
  ];
  for (const [caminho, b] of envios) {
    const { error } = await supabase().storage.from("midia").upload(caminho, b, { contentType: b.type, cacheControl: "31536000" });
    if (error) throw new Error(`envio da imagem: ${error.message}`);
  }
  return {
    original: comOriginal ? envios[0][0] : "",
    mapa: envios[comOriginal ? 1 : 0][0],
    leve: envios[comOriginal ? 2 : 1][0],
    largura,
    altura,
  };
}
