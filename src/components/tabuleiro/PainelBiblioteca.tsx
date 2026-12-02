"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { basePersonagem, colocarNoMapa, nomeDoPersonagem, nomeGrupo, rotuloVariante, type DadosBiblioteca, type ItemBiblioteca } from "@/lib/biblioteca";
import type { Cena } from "@/lib/cenas";
import { corFaccao, FACCOES, type DadosTokens, type Faccao } from "@/lib/tokens";
import type { Personagem } from "@/lib/tipos";
import { ligarToken, proximoNumero } from "@/lib/bestiario";
import type { DadosAmeacas } from "./BlocoAmeaca";
import { CampoAltura } from "./CampoAltura";

const CAMPO = "w-full rounded-sm border border-ouro/25 bg-noite px-2.5 py-1.5 text-nevoa placeholder:text-nevoa/40";
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Biblioteca de tokens: tudo o que o mestre importou, por grupo e personagem, com as
 * variantes lado a lado. Tocar numa miniatura põe o token no centro da tela.
 */
export function PainelBiblioteca({
  cena, bib, dt, personagens, centro, ameacas,
}: {
  /** Ao pôr um token cujo id é o de uma ficha do bestiário, ele já entra com PV próprio. */
  ameacas?: DadosAmeacas;
  cena: Cena;
  bib: DadosBiblioteca;
  dt: DadosTokens;
  personagens: Personagem[];
  centro: () => { c: number; l: number };
}) {
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [progresso, setProgresso] = useState("");
  const [resultado, setResultado] = useState<string | null>(null);
  const zip = useRef<HTMLInputElement>(null);
  const avulsa = useRef<HTMLInputElement>(null);

  const grupos = useMemo(() => [...new Set(bib.itens.map((i) => i.grupo))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "pt-BR"))), [bib.itens]);
  const filtrados = useMemo(() => {
    const q = sem(busca.trim());
    return bib.itens.filter((i) => (grupo === null || i.grupo === grupo) && (!q || sem(`${i.nome} ${i.variante} ${i.grupo} ${i.nota}`).includes(q)));
  }, [bib.itens, busca, grupo]);
  // grupo → personagem → variantes
  const arvore = useMemo(() => {
    const m = new Map<string, Map<string, ItemBiblioteca[]>>();
    for (const i of filtrados) {
      const g = m.get(i.grupo) ?? new Map<string, ItemBiblioteca[]>();
      g.set(basePersonagem(i), [...(g.get(basePersonagem(i)) ?? []), i]);
      m.set(i.grupo, g);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "pt-BR")));
  }, [filtrados]);
  const naCena = new Set(dt.tokens.map((t) => t.personagem_id).filter(Boolean));

  async function importar(f: File) {
    setResultado(null);
    try {
      const r = await bib.importarPacote(f, personagens, setProgresso);
      setResultado(
        `${r.feitos} ${r.feitos === 1 ? "imagem" : "imagens"} na biblioteca.` + (r.erros.length ? `\nNão entraram:\n• ${r.erros.slice(0, 8).join("\n• ")}${r.erros.length > 8 ? `\n… e mais ${r.erros.length - 8}` : ""}` : ""),
      );
    } catch (e) {
      setProgresso("");
      setResultado(`Não consegui ler o pacote: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button onClick={() => zip.current?.click()} disabled={!!progresso} className="botao-ouro px-3 py-1.5 text-sm disabled:opacity-60">
          Importar pacote (.zip)
        </button>
        <button onClick={() => avulsa.current?.click()} disabled={!!progresso} className="rounded-sm border border-ouro/35 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10 disabled:opacity-60">
          + Imagens soltas
        </button>
        <input
          ref={zip}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) importar(f);
          }}
        />
        <input
          ref={avulsa}
          type="file"
          accept="image/png,image/webp,image/*"
          multiple
          hidden
          onChange={async (e) => {
            const fs = [...(e.target.files ?? [])];
            e.target.value = "";
            const existentes = new Map(bib.itens.map((i) => [i.chave, i]));
            let n = 0;
            for (const f of fs) {
              setProgresso(`Enviando ${++n} de ${fs.length}…`);
              const base = f.name.replace(/\.[^.]+$/, "");
              const nome = base.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
              try {
                await bib.guardar({ chave: `avulsa_${sem(base).replace(/[^a-z0-9]+/g, "_")}`, nome, grupo: grupo ?? "", variante: "padrao" }, f, existentes);
              } catch (err) {
                alert(err instanceof Error ? err.message : String(err));
              }
            }
            setProgresso("");
            bib.recarregar();
          }}
        />
      </div>
      {progresso && (
        <p className="text-sm text-ouro-claro" aria-live="polite">
          {progresso}
        </p>
      )}
      {resultado && <p className="whitespace-pre-line rounded-sm border border-ouro/20 bg-noite/60 px-3 py-2 text-sm text-nevoa/80">{resultado}</p>}

      {bib.itens.length === 0 ? (
        <p className="text-sm text-nevoa/55">
          A biblioteca está vazia. Importe o <b>paratus_tokens.zip</b> (com o manifest.json) ou um zip com pastas de imagens: cada pasta vira um grupo e o nome
          do arquivo vira o nome do token. Reimportar o pacote atualizado só troca as imagens e acrescenta as novas.
        </p>
      ) : (
        <>
          <input className={CAMPO} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome, variante, nota…" aria-label="Buscar na biblioteca" />
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Grupo">
            {[null, ...grupos].map((g) => (
              <button
                key={g ?? "*"}
                role="radio"
                aria-checked={grupo === g}
                onClick={() => setGrupo(g)}
                className={`rounded-sm border px-2 py-0.5 text-sm ${grupo === g ? "border-ouro bg-ouro/90 text-marinho" : "border-ouro/20 text-nevoa/70 hover:bg-ouro/10"}`}
              >
                {g === null ? "Todos" : g || "Sem grupo"}
              </button>
            ))}
          </div>
          <p className="text-xs text-nevoa/50">Toque numa imagem para pôr no centro da tela. As marcadas com “oculto” entram escondidas dos jogadores.</p>

          {arvore.map(([g, pessoas]) => (
            <section key={g || "-"} className="grid gap-1.5">
              {grupo === null && <h3 className="titulo border-b border-ouro/15 pb-0.5 text-ouro-claro">{g || "Sem grupo"}</h3>}
              {[...pessoas.entries()].map(([chaveBase, variantes]) => {
                const nome = nomeDoPersonagem(variantes);
                const pers = variantes.find((v) => v.personagem_id)?.personagem_id ?? null;
                return (
                  <div key={chaveBase} className="rounded-sm border border-ouro/15 p-2">
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: corFaccao(variantes[0].faccao) }} aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-nevoa" title={variantes[0].nota || undefined}>
                        {nome}
                      </span>
                      {pers && (
                        <Link href={`/mestre/ficha/${pers}`} target="_blank" className="shrink-0 text-xs text-ouro-claro underline underline-offset-2">
                          Ficha
                        </Link>
                      )}
                      {pers && naCena.has(pers) && <span className="shrink-0 text-xs italic text-nevoa/45">no mapa</span>}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {variantes.map((v) => (
                        <div key={v.id} className="grid w-[4.5rem] gap-0.5">
                          <button
                            onClick={async () => {
                              const t = await colocarNoMapa(v, cena.id, centro(), dt);
                              const ficha = t && !t.personagem_id ? ameacas?.entradas.find((e) => e.token_chave && e.token_chave === basePersonagem(v)) : undefined;
                              let nome = v.nome;
                              if (t && ficha && ameacas) {
                                const n = proximoNumero(ficha, dt.tokens, ameacas.porToken);
                                nome = `${ficha.nome} ${n}`;
                                await ligarToken(t, ficha, n, dt).catch(() => undefined);
                                ameacas.recarregar();
                              }
                              if (t)
                                setResultado(
                                  `${nome} (${rotuloVariante(v).toLowerCase()}) no mapa${v.visivel ? "" : ", escondido dos jogadores"}${ficha ? ", com o PV da ficha do bestiário" : ""}.`,
                                );
                            }}
                            title={`Pôr ${v.nome} no mapa${v.nota ? ` · ${v.nota}` : ""}`}
                            aria-label={`Pôr ${v.nome}, ${rotuloVariante(v)}, no mapa`}
                            className="relative grid h-24 place-items-center overflow-hidden rounded-sm border border-ouro/20 bg-[#1b1a20] hover:border-ouro"
                          >
                            {v.imagem_caminho && bib.urls[v.imagem_caminho] ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={bib.urls[v.imagem_caminho]} alt="" className="h-full w-full object-contain p-0.5" loading="lazy" />
                            ) : (
                              <span className="text-xs text-nevoa/40">…</span>
                            )}
                            {!v.visivel && (
                              <span className="absolute right-0.5 top-0.5 rounded-sm bg-noite/90 px-1 text-[0.65rem] text-nevoa/80" title="Entra escondido">
                                oculto
                              </span>
                            )}
                          </button>
                          <button onClick={() => setEditando(editando === v.id ? null : v.id)} className="truncate text-left text-xs text-nevoa/60 hover:text-ouro-claro" title="Editar">
                            {rotuloVariante(v)} ✎
                          </button>
                        </div>
                      ))}
                    </div>
                    {variantes.some((v) => v.id === editando) && (
                      <EditorItem key={editando} item={variantes.find((v) => v.id === editando)!} bib={bib} personagens={personagens} onFechar={() => setEditando(null)} />
                    )}
                  </div>
                );
              })}
            </section>
          ))}
          {arvore.length === 0 && <p className="text-sm italic text-nevoa/50">Nada com “{busca}”.</p>}
        </>
      )}
    </div>
  );
}

function EditorItem({ item, bib, personagens, onFechar }: { item: ItemBiblioteca; bib: DadosBiblioteca; personagens: Personagem[]; onFechar: () => void }) {
  const [nome, setNome] = useState(item.nome);
  const [grupo, setGrupo] = useState(item.grupo);
  const [variante, setVariante] = useState(item.variante);
  const salvarTexto = () => {
    const p: Partial<ItemBiblioteca> = {};
    if (nome.trim() && nome.trim() !== item.nome) p.nome = nome.trim();
    if (grupo.trim() !== item.grupo) p.grupo = nomeGrupo(grupo);
    if (variante.trim() && variante.trim() !== item.variante) p.variante = variante.trim();
    if (Object.keys(p).length) bib.salvar(item, p);
  };
  return (
    <div className="mt-2 grid gap-2 border-t border-ouro/15 pt-2 text-sm">
      <div className="grid grid-cols-3 gap-1.5">
        <input className={CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} onBlur={salvarTexto} aria-label="Nome" />
        <input className={CAMPO} value={grupo} onChange={(e) => setGrupo(e.target.value)} onBlur={salvarTexto} aria-label="Grupo" placeholder="Grupo" />
        <input className={CAMPO} value={variante} onChange={(e) => setVariante(e.target.value)} onBlur={salvarTexto} aria-label="Variante" placeholder="padrao, ferido…" />
      </div>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Borda">
        {FACCOES.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={item.faccao === f.id}
            onClick={() => bib.salvar(item, { faccao: f.id as Faccao })}
            className={`flex items-center gap-1 rounded-sm border px-1.5 py-0.5 ${item.faccao === f.id ? "border-ouro bg-ouro/15 text-nevoa" : "border-ouro/20 text-nevoa/60"}`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: f.cor }} aria-hidden />
            {f.nome}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <select className={CAMPO} value={item.tamanho} onChange={(e) => bib.salvar(item, { tamanho: Number(e.target.value) })} aria-label="Tamanho">
          {[1, 2, 3, 4, 6].map((n) => (
            <option key={n} value={n}>
              {n}×{n}
            </option>
          ))}
        </select>
        <select className={CAMPO} value={item.personagem_id ?? ""} onChange={(e) => bib.salvar(item, { personagem_id: e.target.value || null })} aria-label="Ficha ligada">
          <option value="">Sem ficha</option>
          {personagens
            .filter((p) => !p.arquivado)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
        </select>
      </div>
      <CampoAltura
        valor={item.altura_m}
        onMudar={async (m) => {
          // todas as variantes do mesmo personagem
          for (const v of bib.itens.filter((x) => basePersonagem(x) === basePersonagem(item))) await bib.salvar(v, { altura_m: m });
        }}
        ajuda="Vale para todas as variantes. Os tokens novos já entram com essa altura."
      />
      <label className="flex items-center gap-2 text-nevoa/80">
        <input type="checkbox" className="h-4 w-4 accent-[#b8912f]" checked={item.visivel} onChange={(e) => bib.salvar(item, { visivel: e.target.checked })} />
        Entra visível para os jogadores
      </label>
      {item.nota && <p className="text-xs italic text-nevoa/55">{item.nota}</p>}
      <div className="flex gap-3">
        <button onClick={onFechar} className="text-ouro-claro underline underline-offset-2">
          Pronto
        </button>
        <button
          onClick={() => confirm(`Tirar “${item.nome} (${rotuloVariante(item)})” da biblioteca? Os tokens já no mapa continuam.`) && bib.excluir(item)}
          className="text-pv-vivo underline underline-offset-2"
        >
          Tirar da biblioteca
        </button>
      </div>
    </div>
  );
}
