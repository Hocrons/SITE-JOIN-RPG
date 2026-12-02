"use client";

import { useRef, useState } from "react";
import type { DadosBiblioteca } from "@/lib/biblioteca";
import { FACCOES_BESTIARIO, fichaDoItem, type EntradaBestiario, type TokenAmeaca } from "@/lib/bestiario";
import { exportarBestiario, lerArquivoBestiario, planejarBestiario, type PlanoBestiario } from "@/lib/importarBestiario";
import { supabase } from "@/lib/supabase";

/**
 * Importar fichas do bestiário de um arquivo .json (uma ou muitas de uma vez).
 * Mostra antes o que entra, o que é atualizado e qual token cada ficha usa.
 */
export function ImportarBestiario({
  mesaId, entradas, salvar, bib, ligados, onFechar,
}: {
  mesaId: string;
  entradas: EntradaBestiario[];
  salvar: (e: Partial<EntradaBestiario> & { id?: string }) => Promise<EntradaBestiario>;
  bib: DadosBiblioteca;
  ligados: { porToken: Map<string, TokenAmeaca>; recarregar: () => Promise<void> | void };
  onFechar: () => void;
}) {
  const [plano, setPlano] = useState<PlanoBestiario | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ligarMapas, setLigarMapas] = useState(true);
  const [progresso, setProgresso] = useState("");
  const [resultado, setResultado] = useState<string | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  async function ler(f: File) {
    setErro(null);
    setResultado(null);
    try {
      const brutas = lerArquivoBestiario(await f.text());
      setPlano(planejarBestiario(brutas, entradas, bib.itens));
    } catch (e) {
      setPlano(null);
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function importar() {
    if (!plano) return;
    const salvas: EntradaBestiario[] = [];
    const falhas: string[] = [];
    for (const [k, f] of plano.fichas.entries()) {
      setProgresso(`Gravando ${k + 1} de ${plano.fichas.length}: ${f.nome}…`);
      try {
        salvas.push(await salvar(f.existente ? { ...f.dados, id: f.existente.id } : f.dados));
      } catch (e) {
        falhas.push(`${f.nome}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    // tokens que já estão nos mapas com a imagem dessas fichas passam a usar a ficha (PV próprio)
    let ligadosAgora = 0;
    if (ligarMapas && salvas.some((s) => s.token_chave)) {
      setProgresso("Ligando os tokens que já estão nos mapas…");
      const itemPorId = new Map(bib.itens.map((i) => [i.id, i]));
      // a ficha específica da variante ganha da ficha geral do token (entre as gravadas agora)
      const comToken = salvas.filter((s) => s.token_chave);
      const { data: tokens } = await supabase().from("tokens").select("id, mesa_id, biblioteca_id").eq("mesa_id", mesaId).not("biblioteca_id", "is", null);
      for (const t of tokens ?? []) {
        const item = itemPorId.get(String(t.biblioteca_id));
        const e = item ? fichaDoItem(item, comToken) : undefined;
        if (!e) continue;
        const atual = ligados.porToken.get(String(t.id));
        // ligado a outra ficha: não mexe
        if (atual?.bestiario_id && atual.bestiario_id !== e.id) continue;
        const pv = Number(e.ficha.pv ?? 0);
        const { error } = await supabase()
          .from("tokens_ameaca")
          .upsert({
            token_id: t.id,
            mesa_id: mesaId,
            bestiario_id: e.id,
            pv_max: pv,
            // quem já estava ligado mantém o dano que levou
            pv_atual: atual ? Math.min(atual.pv_atual, pv) : pv,
          });
        if (!error) ligadosAgora++;
      }
      await ligados.recarregar();
    }
    setProgresso("");
    const novas = plano.fichas.filter((f) => !f.existente).length;
    setResultado(
      `${salvas.length} ficha${salvas.length === 1 ? "" : "s"} gravada${salvas.length === 1 ? "" : "s"} (${novas} nova${novas === 1 ? "" : "s"}, ${salvas.length - novas} atualizada${salvas.length - novas === 1 ? "" : "s"}).` +
        (ligarMapas ? ` ${ligadosAgora} token${ligadosAgora === 1 ? "" : "s"} nos mapas ligado${ligadosAgora === 1 ? "" : "s"} às fichas.` : "") +
        (falhas.length ? `\nNão entraram:\n• ${falhas.join("\n• ")}` : ""),
    );
    setPlano(null);
  }

  function exportar() {
    const blob = new Blob([JSON.stringify(exportarBestiario(entradas), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "bestiario-paratus.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const nomeFaccao = (id: string) => FACCOES_BESTIARIO.find((f) => f.id === id)?.nome ?? id;
  const totalAvisos = plano?.fichas.reduce((n, f) => n + f.avisos.length, 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3" role="dialog" aria-modal aria-label="Importar fichas do bestiário" onClick={onFechar}>
      <div className="painel grid max-h-[92dvh] w-full max-w-3xl grid-rows-[auto_1fr_auto] overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="grid gap-2 border-b border-ouro/20 p-4">
          <h2 className="titulo text-lg text-ouro-claro">Importar fichas do bestiário</h2>
          <p className="text-sm text-nevoa/70">
            Um arquivo <code>.json</code> com uma ou muitas fichas. Cada ficha indica o <code>token</code> pelo id do pacote de tokens (ex.:{" "}
            <code>guarda_imperial</code>). Importar de novo uma ficha com o mesmo nome atualiza em vez de duplicar.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => arquivo.current?.click()} disabled={!!progresso} className="botao-ouro px-3 py-1.5 text-sm disabled:opacity-60">
              Escolher arquivo
            </button>
            <a href="/modelo-bestiario-paratus.json" download className="rounded-sm border border-ouro/35 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10">
              Baixar o modelo
            </a>
            <button onClick={exportar} disabled={!entradas.length} className="rounded-sm border border-ouro/35 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10 disabled:opacity-50">
              Exportar as {entradas.length} fichas atuais
            </button>
            <input
              ref={arquivo}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) ler(f);
              }}
            />
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto p-4">
          {erro && <p className="text-pv-vivo" role="alert">{erro}</p>}
          {resultado && <p className="whitespace-pre-line text-nevoa" role="status">{resultado}</p>}
          {progresso && <p className="text-ouro-claro" role="status">{progresso}</p>}
          {plano && !progresso && (
            <div className="grid gap-3">
              <p className="text-sm text-nevoa/80">
                {plano.fichas.length} ficha{plano.fichas.length === 1 ? "" : "s"} no arquivo:{" "}
                {plano.fichas.filter((f) => !f.existente).length} nova(s), {plano.fichas.filter((f) => f.existente).length} atualizam fichas que já existem
                {totalAvisos ? `, ${totalAvisos} aviso(s)` : ""}.
              </p>
              {plano.erros.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-pv-vivo">
                  {plano.erros.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              )}
              <ul className="divide-y divide-ouro/10">
                {plano.fichas.map((f) => {
                  const url = f.token?.imagem_caminho ? bib.urls[f.token.imagem_caminho] : null;
                  return (
                    <li key={`${f.nome}|${f.dados.token_chave}`} className="flex gap-3 py-2">
                      <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-sm border border-ouro/20 bg-noite">
                        {url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={url} alt="" className="h-full w-full object-contain" />
                        ) : (
                          <span className="text-xs text-nevoa/40">sem token</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-baseline gap-x-2">
                          <span className="titulo text-nevoa">{f.nome}</span>
                          <span className="text-sm text-nevoa/55">
                            {nomeFaccao(f.dados.faccao)} · VD {f.dados.vd} · PV {f.dados.ficha.pv} · Defesa {f.dados.ficha.defesa}
                          </span>
                          <span className={`text-xs ${f.existente ? "text-ouro-claro" : "text-pd-vivo"}`}>{f.existente ? "atualiza a existente" : "nova"}</span>
                        </p>
                        <p className="text-sm text-nevoa/60">
                          Token: {f.dados.token_chave?.split(":")[0] ?? "nenhum"}
                          {f.dados.token_chave?.includes(":") ? `, só a variante ${f.dados.token_chave.split(":")[1]}` : f.dados.token_chave ? ", todas as variantes" : ""}
                          {f.token ? ` (${f.token.nome})` : ""} · {f.dados.ficha.acoes?.length ?? 0} ações · {f.dados.ficha.habilidades?.length ?? 0} habilidades
                        </p>
                        {f.avisos.length > 0 && (
                          <ul className="mt-0.5 list-disc pl-4 text-sm text-orange-300">
                            {f.avisos.map((a) => (
                              <li key={a}>{a}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {!plano && !erro && !resultado && !progresso && (
            <p className="italic text-nevoa/55">Escolha o arquivo para ver a prévia. Nada é gravado antes de você confirmar.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-ouro/20 p-4">
          {plano && (
            <label className="flex items-center gap-2 text-sm text-nevoa/80">
              <input type="checkbox" checked={ligarMapas} onChange={(e) => setLigarMapas(e.target.checked)} className="accent-ouro" />
              Ligar às fichas os tokens que já estão nos mapas
            </label>
          )}
          <button onClick={onFechar} className="ml-auto px-3 py-1.5 text-sm text-nevoa/70">
            {resultado ? "Fechar" : "Cancelar"}
          </button>
          {plano && (
            <button onClick={importar} disabled={!plano.fichas.length || !!progresso} className="botao-ouro px-4 py-1.5 disabled:opacity-50">
              Importar {plano.fichas.length} ficha{plano.fichas.length === 1 ? "" : "s"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
