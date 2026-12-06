"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { enviarRetrato, lerZipRetratos, nomeDoTraje, slugTraje, type ArquivoRetrato, type Retrato } from "@/lib/retratos";
import { supabase } from "@/lib/supabase";
import type { Personagem } from "@/lib/tipos";

/** Importa um .zip de retratos (PNG transparente) e distribui entre os agentes, um por traje. */
export function ImportarRetratos({ mesaId, pjs }: { mesaId: string; pjs: Personagem[] }) {
  const ref = useRef<HTMLInputElement>(null);
  const [itens, setItens] = useState<ArquivoRetrato[] | null>(null);
  const [progresso, setProgresso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const urls = useMemo(
    () => (itens ?? []).map((i) => URL.createObjectURL(new Blob([i.bytes as BlobPart], { type: i.arquivo.toLowerCase().endsWith(".webp") ? "image/webp" : "image/png" }))),
    [itens],
  );
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  async function abrir(f: File) {
    setResultado(null);
    try {
      const lidos = await lerZipRetratos(f, pjs);
      if (!lidos.length) return alert("Não achei imagens PNG ou WebP nesse arquivo.");
      setItens(lidos);
    } catch (e) {
      alert(`Não consegui abrir o arquivo: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  function mudar(k: number, patch: Partial<ArquivoRetrato>) {
    setItens((xs) => xs && xs.map((x, i) => (i === k ? { ...x, ...patch } : x)));
  }

  async function enviar() {
    if (!itens) return;
    const sb = supabase();
    const fila = itens.filter((i) => i.personagemId);
    const existentes = new Map<string, Retrato[]>();
    const ativos = new Map<string, { caminho: string; traje: string }>();
    const erros: string[] = [];
    let ok = 0;
    for (let k = 0; k < fila.length; k++) {
      const i = fila[k];
      const pid = i.personagemId!;
      setProgresso(`Enviando ${k + 1} de ${fila.length}: ${i.arquivo.split("/").pop()}…`);
      try {
        if (!existentes.has(pid)) {
          const { data } = await sb.storage.from("midia").list(`personagens/${mesaId}/${pid}`, { limit: 100, search: "retrato-" });
          existentes.set(
            pid,
            (data ?? []).filter((o) => o.name.startsWith("retrato-")).map((o) => ({
              caminho: `personagens/${mesaId}/${pid}/${o.name}`,
              traje: o.name.match(/^retrato-(.+)-\d{10,}\.\w+$/)?.[1] ?? "padrao",
            })),
          );
        }
        const lista = existentes.get(pid)!;
        const tipo = i.arquivo.toLowerCase().endsWith(".webp") ? "image/webp" : "image/png";
        const r = await enviarRetrato(mesaId, pid, new Blob([i.bytes as BlobPart], { type: tipo }), i.traje, lista);
        const p = pjs.find((x) => x.id === pid);
        const t = slugTraje(i.traje);
        // o ativo: o que substituiu o atual, senão o "padrão", senão o primeiro do lote
        const atual = ativos.get(pid);
        if (
          (p?.retrato_caminho && r.antigos.includes(p.retrato_caminho)) ||
          (!p?.retrato_caminho && (!atual || (t === "padrao" && atual.traje !== "padrao")))
        )
          ativos.set(pid, { caminho: r.caminho, traje: t });
        if (r.antigos.length) await sb.storage.from("midia").remove(r.antigos);
        existentes.set(pid, [...lista.filter((x) => x.traje !== t), { caminho: r.caminho, traje: t }]);
        ok++;
      } catch (e) {
        erros.push(`${i.arquivo}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    for (const [pid, a] of ativos) {
      const { error } = await sb.from("personagens").update({ retrato_caminho: a.caminho }).eq("id", pid);
      if (error) erros.push(`${pjs.find((x) => x.id === pid)?.nome}: ${error.message}`);
    }
    setProgresso(null);
    setItens(null);
    setResultado(`${ok} retrato${ok === 1 ? "" : "s"} enviado${ok === 1 ? "" : "s"}.${erros.length ? ` Falharam: ${erros.join("; ")}` : ""}`);
  }

  const semDono = itens?.filter((i) => !i.personagemId).length ?? 0;

  return (
    <>
      <button onClick={() => ref.current?.click()} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10" title="Um .zip com PNGs transparentes, nomeados como agente_traje.png">
        Importar retratos (.zip)
      </button>
      <input
        ref={ref}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) abrir(f);
        }}
      />
      {resultado && <p className="w-full text-sm text-nevoa/75">{resultado}</p>}

      {itens && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal aria-label="Importar retratos">
          <div className="painel flex max-h-[90dvh] w-full max-w-3xl flex-col p-4">
            <h2 className="titulo text-lg text-ouro-claro">Importar retratos</h2>
            <p className="mb-3 text-sm text-nevoa/65">
              Confira de quem é cada retrato e o nome do traje. Os jogadores escolhem o traje no modo Cinema. Um traje com o mesmo nome substitui o anterior.
            </p>
            <ul className="grid flex-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {itens.map((i, k) => (
                <li key={i.arquivo} className="flex gap-3 rounded-sm border border-ouro/20 p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={urls[k]} alt="" className="h-28 w-16 shrink-0 object-contain" />
                  <div className="grid min-w-0 flex-1 content-start gap-1.5 text-sm">
                    <p className="truncate text-nevoa/55">{i.arquivo.split("/").pop()}</p>
                    <label className="grid gap-0.5">
                      <span className="text-nevoa/60">Agente</span>
                      <select
                        value={i.personagemId ?? ""}
                        onChange={(e) => mudar(k, { personagemId: e.target.value || null })}
                        className="rounded-sm border border-ouro/30 bg-marinho px-2 py-1 text-nevoa"
                      >
                        <option value="">Não importar</option>
                        {pjs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-0.5">
                      <span className="text-nevoa/60">Traje</span>
                      <input
                        value={i.traje}
                        onChange={(e) => mudar(k, { traje: e.target.value })}
                        onBlur={(e) => mudar(k, { traje: slugTraje(e.target.value) })}
                        className="rounded-sm border border-ouro/30 bg-marinho px-2 py-1 text-nevoa"
                        aria-label={`Traje de ${i.arquivo}`}
                      />
                      <span className="text-nevoa/45">aparece como “{nomeDoTraje(slugTraje(i.traje))}”</span>
                    </label>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="mr-auto text-sm text-nevoa/65">
                {progresso ?? (semDono ? `${semDono} sem agente (não serão importados).` : "Todos com agente.")}
              </p>
              <button onClick={() => setItens(null)} disabled={!!progresso} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-nevoa/80">
                Cancelar
              </button>
              <button
                onClick={enviar}
                disabled={!!progresso || itens.length === semDono}
                className="rounded-sm bg-ouro/90 px-3 py-1.5 text-sm text-marinho disabled:opacity-50"
              >
                Enviar {itens.length - semDono} retrato{itens.length - semDono === 1 ? "" : "s"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
