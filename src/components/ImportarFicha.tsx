"use client";

import { useMemo, useRef, useState } from "react";
import { useCatalogo, useItensPersonagem } from "@/lib/catalogo";
import { exportarFicha, idDoFora, lerArquivo, MODELO, planejar, type Leitura } from "@/lib/importarFicha";
import { contarCategorias, usePatenteMesa } from "@/lib/patentes";
import { useSessao } from "@/lib/sessao";
import { supabase } from "@/lib/supabase";
import type { DadosMesa } from "@/lib/useMesa";
import type { Personagem } from "@/lib/tipos";

const NOME_SECAO = { inventario: "Inventário", habilidades: "Habilidades e poderes", rituais: "Rituais" } as const;

function baixar(nome: string, conteudo: unknown) {
  const blob = new Blob([JSON.stringify(conteudo, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const nomeArquivo = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "ficha";

/** Importar (e exportar) a ficha em JSON: lê, confere com o catálogo, mostra a prévia e grava tudo de uma vez. */
export function ImportarFicha({ p, dados, onFechar }: { p: Personagem; dados: DadosMesa; onFechar: () => void }) {
  const { eMestre } = useSessao();
  const { todos: catalogo, carregando } = useCatalogo(p.mesa_id);
  const itens = useItensPersonagem(p.mesa_id, p.id);
  const { patente } = usePatenteMesa(p.mesa_id);
  const [texto, setTexto] = useState("");
  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [aceitas, setAceitas] = useState<Set<string>>(new Set());
  const [incluirFora, setIncluirFora] = useState(true);
  const [forcarPatente, setForcarPatente] = useState(false);
  const [estado, setEstado] = useState<"" | "importando" | "feito">("");
  const [erro, setErro] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  const plano = useMemo(
    () => (leitura?.arquivo && catalogo.length ? planejar(leitura.arquivo, catalogo, itens.linhas, { usarSugestao: aceitas, incluirFora }) : null),
    [leitura, catalogo, itens.linhas, aceitas, incluirFora],
  );
  const contagem = plano && patente ? contarCategorias(plano.inventario, patente) : null;
  const estourou = !!contagem?.estouradas.length;
  const bloqueado = estourou && !(eMestre && forcarPatente);

  function ler(t: string) {
    setTexto(t);
    setErro(null);
    setEstado("");
    setAceitas(new Set());
    setForcarPatente(false);
    setLeitura(t.trim() ? lerArquivo(t) : null);
  }

  async function abrirArquivo(f: File | undefined) {
    if (!f) return;
    if (f.size > 1_000_000) return setErro("Arquivo grande demais (máximo 1 MB).");
    ler(await f.text());
  }

  async function importar() {
    if (!plano) return;
    setEstado("importando");
    setErro(null);
    const { error } = await supabase().rpc("importar_ficha", { p_personagem: p.id, p_dados: plano.pacote });
    if (error) {
      setEstado("");
      setErro(
        error.message.includes("importar_ficha") && error.message.includes("function")
          ? "Rode a migração 0034 no Supabase para usar a importação."
          : `Não foi possível importar: ${error.message}`,
      );
      return;
    }
    setEstado("feito");
    itens.recarregar();
  }

  function exportar() {
    const arq = exportarFicha(p, dados.fichas.linhas, dados.detalhes.linhas, itens.linhas, new Map(catalogo.map((c) => [c.id, c])));
    baixar(`ficha-${nomeArquivo(p.nome)}.json`, arq);
  }

  const id = leitura?.arquivo?.personagem;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/50 sm:items-center" role="dialog" aria-modal aria-label="Importar ficha">
      <div className="folha folha-solida flex max-h-[92dvh] w-full max-w-xl flex-col !rounded-b-none sm:!rounded-sm">
        <header className="flex items-center justify-between border-b border-ouro-escuro/25 px-4 py-3">
          <h2 className="titulo text-xl text-marinho">Importar ficha (JSON)</h2>
          <button onClick={onFechar} className="px-2 text-2xl leading-none text-tinta-suave" aria-label="Fechar">
            ×
          </button>
        </header>

        <div className="overflow-y-auto px-4 py-4">
          {estado === "feito" ? (
            <div className="py-6 text-center">
              <p className="titulo text-2xl text-marinho">Ficha importada ✓</p>
              <p className="mt-1 text-tinta-suave">Defesa, deslocamento e carga já foram recalculados.</p>
              <button onClick={onFechar} className="botao-ouro mt-4 px-5 py-2">
                Ver a ficha
              </button>
            </div>
          ) : (
            <>
              <p className="text-[0.95rem] text-tinta-suave">
                Atualiza as fichas 99% e 50% de <b className="text-tinta">{p.nome}</b> a partir de um arquivo. Defesa e deslocamento não vêm do
                arquivo: o site calcula. Os valores atuais (PV, SAN, PE, PD) não mudam.
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <button onClick={() => baixar("modelo-ficha-paratus.json", MODELO)} className="text-marinho underline underline-offset-2">
                  Baixar modelo
                </button>
                <button onClick={exportar} disabled={carregando} className="text-marinho underline underline-offset-2">
                  Exportar a ficha atual
                </button>
              </div>

              <div className="mt-3 grid gap-2">
                <input ref={entrada} type="file" accept=".json,application/json" className="hidden" onChange={(e) => abrirArquivo(e.target.files?.[0])} />
                <button onClick={() => entrada.current?.click()} className="w-full rounded-sm border border-dashed border-ouro-escuro/60 py-3 text-marinho">
                  Escolher arquivo .json
                </button>
                <textarea
                  className="campo min-h-24 w-full font-mono text-xs"
                  placeholder="…ou cole o JSON aqui"
                  value={texto}
                  onChange={(e) => ler(e.target.value)}
                  aria-label="JSON da ficha"
                  spellCheck={false}
                />
              </div>

              {erro && (
                <p role="alert" className="mt-2 rounded-sm border border-pv/50 bg-pv/8 px-2.5 py-1.5 text-sm text-pv">
                  ⚠ {erro}
                </p>
              )}

              {leitura && leitura.erros.length > 0 && (
                <Caixa titulo="O arquivo tem problemas" cor="erro">
                  <ul className="list-disc pl-5">
                    {leitura.erros.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </Caixa>
              )}
              {leitura && leitura.avisos.length > 0 && (
                <Caixa titulo="Avisos" cor="aviso">
                  <ul className="list-disc pl-5">
                    {leitura.avisos.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </Caixa>
              )}

              {leitura?.arquivo && carregando && <p className="mt-3 text-sm italic text-tinta-suave">Carregando o catálogo para conferir…</p>}

              {plano && (
                <>
                  <h3 className="titulo mt-4 text-lg text-marinho">Prévia</h3>
                  {id && (
                    <p className="text-sm">
                      {[id.nome, id.classe, id.trilha && `(${id.trilha})`, id.origem && `origem ${id.origem}`].filter(Boolean).join(" ")}
                    </p>
                  )}
                  {plano.resumo.length > 0 && (
                    <table className="mt-1.5 w-full text-sm">
                      <thead>
                        <tr className="text-left text-tinta-suave">
                          <th className="font-normal">Ficha</th>
                          <th className="font-normal">NEX</th>
                          <th className="font-normal">PV</th>
                          <th className="font-normal">SAN</th>
                          <th className="font-normal">PE</th>
                          <th className="font-normal">Perícias</th>
                        </tr>
                      </thead>
                      <tbody className="numeros">
                        {plano.resumo.map((r) => (
                          <tr key={r.variante} className="border-t border-ouro-escuro/15">
                            <td className="py-1">{r.variante}%</td>
                            <td>{r.nex ?? "—"}</td>
                            <td>{r.pv ?? "—"}</td>
                            <td>{r.san ?? "—"}</td>
                            <td>{r.pe ?? "—"}</td>
                            <td>{r.pericias ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {plano.secoes.length > 0 && (
                    <ul className="mt-2 text-sm">
                      {plano.secoes.map((s) => (
                        <li key={s.secao}>
                          {NOME_SECAO[s.secao]}:{" "}
                          {s.atual === 0
                            ? "vazio hoje; recebe"
                            : `${s.atual} ${s.atual === 1 ? "item atual será trocado" : "itens atuais serão trocados"} por`}{" "}
                          <b>{s.novo}</b> do arquivo.
                        </li>
                      ))}
                    </ul>
                  )}
                  {plano.secoes.length < 3 && (
                    <p className="mt-0.5 text-xs italic text-tinta-suave">Seções que o arquivo não traz ficam como estão.</p>
                  )}

                  {plano.fora.length > 0 && (
                    <Caixa titulo={`Fora do catálogo (${plano.fora.length})`} cor="aviso">
                      <p className="mb-1.5">Estes nomes não existem no site (inventados, de outro material ou escritos diferente):</p>
                      <ul className="grid gap-1.5">
                        {plano.fora.map((f) => {
                          const k = idDoFora(f);
                          return (
                            <li key={k} className="flex flex-wrap items-baseline gap-x-2">
                              <b className="font-semibold">{f.nome}</b>
                              <span className="text-tinta-suave">{f.onde ?? NOME_SECAO[f.secao]}</span>
                              {f.sugestao && (
                                <button
                                  onClick={() => setAceitas(new Set(aceitas).add(k))}
                                  className="text-marinho underline underline-offset-2"
                                >
                                  Usar “{f.sugestao.nome}” do catálogo
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                      <label className="mt-2 flex items-center gap-2">
                        <input type="checkbox" className="!w-4" checked={incluirFora} onChange={(e) => setIncluirFora(e.target.checked)} />
                        Importar mesmo assim, como itens livres (sem efeitos automáticos)
                      </label>
                    </Caixa>
                  )}
                  {aceitas.size > 0 && (
                    <p className="mt-1 text-sm text-tinta-suave">
                      {aceitas.size} {aceitas.size === 1 ? "nome trocado" : "nomes trocados"} pela sugestão do catálogo.{" "}
                      <button onClick={() => setAceitas(new Set())} className="underline">
                        Desfazer
                      </button>
                    </p>
                  )}
                  {plano.periciasDesconhecidas.length > 0 && (
                    <Caixa titulo="Perícias que não são do livro" cor="aviso">
                      {plano.periciasDesconhecidas.join(", ")}. Entram assim mesmo; confira o atributo.
                    </Caixa>
                  )}
                  {plano.alvosPerdidos.length > 0 && (
                    <Caixa titulo="Habilidades sem alvo" cor="aviso">
                      {plano.alvosPerdidos.join("; ")}. Escolha a arma na ficha depois de importar.
                    </Caixa>
                  )}
                  {patente && contagem && (
                    <p className={`mt-2 text-sm ${estourou ? "font-semibold text-pv" : "text-tinta-suave"}`}>
                      Patente {patente.nome}:{" "}
                      {["I", "II", "III", "IV"]
                        .map((r, k) => (contagem.usados[k] || patente.limites[k] ? `${r} ${contagem.usados[k]}/${patente.limites[k]}` : null))
                        .filter(Boolean)
                        .join(" · ")}
                      {estourou && " — o inventário do arquivo passa do limite."}
                    </p>
                  )}
                  {estourou && !eMestre && <p className="text-sm text-pv">Tire itens do arquivo ou peça ao mestre para importar.</p>}
                  {estourou && eMestre && (
                    <label className="mt-1 flex items-center gap-2 text-sm">
                      <input type="checkbox" className="!w-4" checked={forcarPatente} onChange={(e) => setForcarPatente(e.target.checked)} />
                      Importar mesmo assim (ignorar o limite da patente)
                    </label>
                  )}
                </>
              )}
            </>
          )}
        </div>

        {estado !== "feito" && (
          <footer className="flex items-center justify-end gap-3 border-t border-ouro-escuro/25 px-4 py-3">
            <button onClick={onFechar} className="px-3 py-2 text-tinta-suave underline underline-offset-2">
              Cancelar
            </button>
            <button onClick={importar} disabled={!plano || bloqueado || estado === "importando"} className="botao-ouro px-5 py-2 disabled:opacity-50">
              {estado === "importando" ? "Importando…" : "Importar ficha"}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}

function Caixa({ titulo, cor, children }: { titulo: string; cor: "erro" | "aviso"; children: React.ReactNode }) {
  return (
    <div
      role={cor === "erro" ? "alert" : undefined}
      className={`mt-3 rounded-sm border px-3 py-2 text-sm ${cor === "erro" ? "border-pv/50 bg-pv/8 text-pv" : "border-ouro-escuro/40 bg-ouro-claro/20"}`}
    >
      <p className="mb-1 font-semibold">{titulo}</p>
      {children}
    </div>
  );
}
