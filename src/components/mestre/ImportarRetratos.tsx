"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useUrlArquivo } from "@/lib/quadro";
import {
  ativarRetrato, excluirRetrato, guardarRetrato, lerZipRetratos, limparRetratosAntigos, nomeDoTraje, slugTraje, useRetratosMestre,
  type ArquivoRetrato, type Retrato,
} from "@/lib/retratos";
import type { Personagem } from "@/lib/tipos";

/**
 * Retratos do modo Cinema, só do mestre: importa um .zip (agente_traje.png), guarda todos os trajes
 * e escolhe qual cada jogador vê. O jogador não vê os outros trajes nem o nome deles.
 */
export function ImportarRetratos({ mesaId, pjs }: { mesaId: string; pjs: Personagem[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        onClick={() => setAberto(true)}
        className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10"
        title="Escolha o retrato que cada jogador vê no modo Cinema"
      >
        Retratos
      </button>
      {aberto && <PainelRetratos mesaId={mesaId} pjs={pjs} onFechar={() => setAberto(false)} />}
    </>
  );
}

function PainelRetratos({ mesaId, pjs, onFechar }: { mesaId: string; pjs: Personagem[]; onFechar: () => void }) {
  const { retratos, recarregar } = useRetratosMestre(mesaId);
  const ref = useRef<HTMLInputElement>(null);
  const [itens, setItens] = useState<ArquivoRetrato[] | null>(null);
  const [progresso, setProgresso] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // retratos da versão anterior ficavam na pasta do jogador: some com eles
  const ids = pjs.map((p) => p.id).join(",");
  useEffect(() => {
    limparRetratosAntigos(mesaId, ids.split(",").filter(Boolean)).then((n) => {
      if (n) setAviso(`Apaguei ${n} retrato${n === 1 ? "" : "s"} antigo${n === 1 ? "" : "s"} que estava${n === 1 ? "" : "m"} na pasta dos jogadores. Importe de novo por aqui.`);
    });
  }, [mesaId, ids]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !progresso && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar, progresso]);

  async function abrir(f: File) {
    try {
      const lidos = await lerZipRetratos(f, pjs);
      if (!lidos.length) return alert("Não achei imagens PNG ou WebP nesse arquivo.");
      setItens(lidos);
    } catch (e) {
      alert(`Não consegui abrir o arquivo: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function enviar() {
    if (!itens) return;
    const fila = itens.filter((i) => i.personagemId);
    const erros: string[] = [];
    let colecao = retratos;
    const ativo = new Map(pjs.map((p) => [p.id, p.retrato_caminho ?? null]));
    const escolhido = new Map<string, Retrato>();
    for (let k = 0; k < fila.length; k++) {
      const i = fila[k];
      const pid = i.personagemId!;
      setProgresso(`Guardando ${k + 1} de ${fila.length}: ${i.arquivo.split("/").pop()}…`);
      try {
        const tipo = i.arquivo.toLowerCase().endsWith(".webp") ? "image/webp" : "image/png";
        const novo = await guardarRetrato({ id: pid, mesa_id: mesaId, retrato_caminho: ativo.get(pid) ?? null }, new Blob([i.bytes as BlobPart], { type: tipo }), i.traje, colecao);
        const subst = colecao.find((x) => x.personagem_id === pid && x.traje === novo.traje && x.caminho === ativo.get(pid));
        if (subst) ativo.set(pid, novo.caminho);
        colecao = [...colecao.filter((x) => !(x.personagem_id === pid && x.traje === novo.traje)), novo];
        // quem ainda não tem retrato começa no "padrão" (ou no primeiro do pacote)
        const atual = escolhido.get(pid);
        if (!ativo.get(pid) && (!atual || (novo.traje === "padrao" && atual.traje !== "padrao"))) escolhido.set(pid, novo);
      } catch (e) {
        erros.push(`${i.arquivo}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    for (const [pid, r] of escolhido) {
      try {
        await ativarRetrato(pid, r.caminho);
      } catch (e) {
        erros.push(`${pjs.find((x) => x.id === pid)?.nome}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    await recarregar();
    setProgresso(null);
    setItens(null);
    setAviso(`${fila.length - erros.length} retrato${fila.length - erros.length === 1 ? "" : "s"} guardado${fila.length - erros.length === 1 ? "" : "s"}.${erros.length ? ` Falharam: ${erros.join("; ")}` : ""}`);
  }

  async function acao(f: () => Promise<unknown>) {
    try {
      await f();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
    await recarregar();
  }

  const semDono = itens?.filter((i) => !i.personagemId).length ?? 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal aria-label="Retratos do modo Cinema">
      <div className="painel flex max-h-[90dvh] w-full max-w-4xl flex-col p-4">
        <header className="mb-2 flex flex-wrap items-center gap-2">
          <h2 className="titulo mr-auto text-lg text-ouro-claro">{itens ? "Importar retratos" : "Retratos do modo Cinema"}</h2>
          {!itens && (
            <>
              <button onClick={() => ref.current?.click()} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10">
                Importar .zip
              </button>
              <button onClick={onFechar} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-nevoa/80">
                Fechar
              </button>
            </>
          )}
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
        </header>

        {itens ? (
          <>
            <p className="mb-3 text-sm text-nevoa/65">
              Confira de quem é cada retrato e o nome do traje. Só você vê os trajes; o jogador vê apenas o retrato que você escolher. Um traje com o mesmo nome substitui o anterior.
            </p>
            <ul className="grid flex-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {itens.map((i, k) => (
                <LinhaImportar key={i.arquivo} i={i} pjs={pjs} onMudar={(patch) => setItens((xs) => xs && xs.map((x, j) => (j === k ? { ...x, ...patch } : x)))} />
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p className="mr-auto text-sm text-nevoa/65">{progresso ?? (semDono ? `${semDono} sem agente (não serão importados).` : "Todos com agente.")}</p>
              <button onClick={() => setItens(null)} disabled={!!progresso} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-nevoa/80">
                Cancelar
              </button>
              <button onClick={enviar} disabled={!!progresso || itens.length === semDono} className="rounded-sm bg-ouro/90 px-3 py-1.5 text-sm text-marinho disabled:opacity-50">
                Guardar {itens.length - semDono} retrato{itens.length - semDono === 1 ? "" : "s"}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-3 text-sm text-nevoa/65">
              Toque num traje para colocá-lo na ficha do jogador. Ele vê só o retrato escolhido, sem saber que há outros.
            </p>
            {aviso && <p className="mb-3 rounded-sm border border-ouro/25 px-3 py-2 text-sm text-nevoa/80">{aviso}</p>}
            <div className="grid flex-1 gap-4 overflow-y-auto pr-1">
              {pjs.map((p) => {
                const meus = retratos.filter((r) => r.personagem_id === p.id).sort((a, b) => (a.traje === "padrao" ? -1 : b.traje === "padrao" ? 1 : a.traje.localeCompare(b.traje)));
                return (
                  <section key={p.id} aria-label={`Retratos de ${p.nome}`}>
                    <h3 className="titulo mb-1.5 text-ouro-claro">{p.nome}</h3>
                    {meus.length ? (
                      <ul className="flex gap-2 overflow-x-auto pb-1">
                        <li>
                          <button
                            onClick={() => acao(() => ativarRetrato(p.id, null))}
                            className={`grid h-40 w-24 place-items-center rounded-sm border text-sm ${!p.retrato_caminho ? "border-ouro bg-ouro/15 text-ouro-claro" : "border-ouro/20 text-nevoa/55 hover:border-ouro/50"}`}
                            aria-pressed={!p.retrato_caminho}
                          >
                            Sem retrato
                          </button>
                        </li>
                        {meus.map((r) => (
                          <MiniRetrato
                            key={r.id}
                            r={r}
                            ativo={r.caminho === p.retrato_caminho}
                            onAtivar={() => acao(() => ativarRetrato(p.id, r.caminho))}
                            onExcluir={() => confirm(`Apagar o traje "${nomeDoTraje(r.traje)}" de ${p.nome}?`) && acao(() => excluirRetrato(r, r.caminho === p.retrato_caminho))}
                          />
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm italic text-nevoa/45">Nenhum retrato ainda. Use “Importar .zip”.</p>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MiniRetrato({ r, ativo, onAtivar, onExcluir }: { r: Retrato; ativo: boolean; onAtivar: () => void; onExcluir: () => void }) {
  const url = useUrlArquivo(r.caminho);
  return (
    <li className="relative shrink-0">
      <button
        onClick={onAtivar}
        aria-pressed={ativo}
        className={`flex h-40 w-24 flex-col items-center justify-end rounded-sm border p-1 ${ativo ? "border-ouro bg-ouro/15" : "border-ouro/20 hover:border-ouro/50"}`}
        title={ativo ? "Na ficha do jogador" : "Colocar na ficha do jogador"}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" className="min-h-0 flex-1 object-contain" />}
        <span className={`mt-1 w-full truncate text-center text-sm ${ativo ? "text-ouro-claro" : "text-nevoa/70"}`}>{nomeDoTraje(r.traje)}</span>
        {ativo && <span className="text-[0.7rem] text-ouro-claro">na ficha</span>}
      </button>
      <button onClick={onExcluir} className="absolute right-0.5 top-0.5 rounded-sm bg-black/60 px-1.5 text-sm leading-tight text-nevoa/70 hover:text-pv-vivo" aria-label={`Apagar traje ${nomeDoTraje(r.traje)}`}>
        ×
      </button>
    </li>
  );
}

function LinhaImportar({ i, pjs, onMudar }: { i: ArquivoRetrato; pjs: Personagem[]; onMudar: (patch: Partial<ArquivoRetrato>) => void }) {
  const url = useMemo(() => URL.createObjectURL(new Blob([i.bytes as BlobPart], { type: i.arquivo.toLowerCase().endsWith(".webp") ? "image/webp" : "image/png" })), [i.bytes, i.arquivo]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <li className="flex gap-3 rounded-sm border border-ouro/20 p-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" className="h-28 w-16 shrink-0 object-contain" />
      <div className="grid min-w-0 flex-1 content-start gap-1.5 text-sm">
        <p className="truncate text-nevoa/55">{i.arquivo.split("/").pop()}</p>
        <label className="grid gap-0.5">
          <span className="text-nevoa/60">Agente</span>
          <select value={i.personagemId ?? ""} onChange={(e) => onMudar({ personagemId: e.target.value || null })} className="rounded-sm border border-ouro/30 bg-marinho px-2 py-1 text-nevoa">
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
            onChange={(e) => onMudar({ traje: e.target.value })}
            onBlur={(e) => onMudar({ traje: slugTraje(e.target.value) })}
            className="rounded-sm border border-ouro/30 bg-marinho px-2 py-1 text-nevoa"
            aria-label={`Traje de ${i.arquivo}`}
          />
          <span className="text-nevoa/45">aparece como “{nomeDoTraje(slugTraje(i.traje))}”</span>
        </label>
      </div>
    </li>
  );
}
