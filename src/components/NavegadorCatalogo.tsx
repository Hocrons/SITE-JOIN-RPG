"use client";

import { useSessao } from "@/lib/sessao";
import { useMemo, useState } from "react";
import { IconeArma } from "@/components/IconeArma";
import {
  CATEGORIAS_ARMA, FILTROS, TIPOS, categoriaDaArma, detalhes, fonteCurta, linhaCurta, normalizar, useCatalogo, type CategoriaArma, type EntradaCatalogo, type Secao,
} from "@/lib/catalogo";
import { supabase } from "@/lib/supabase";
import { SeloFonte } from "@/components/SeloFonte";
import { AvisoLimite, type ResultadoAdicionar } from "@/components/AvisoLimite";

interface Props {
  mesaId: string;
  userId: string | null;
  /** Filtro inicial (ex.: "rituais" quando aberto pela seção de rituais). */
  filtroInicial?: string | null;
  /** Só "ok: true" marca como adicionado; erro aparece embaixo da entrada. */
  onEscolher: (e: EntradaCatalogo, secao: Secao, opcoes?: { forcar?: boolean }) => Promise<ResultadoAdicionar>;
  onFechar: () => void;
}

const ELEMENTOS = ["Conhecimento", "Energia", "Morte", "Sangue", "Medo"];

export function NavegadorCatalogo({ mesaId, userId, filtroInicial, onEscolher, onFechar }: Props) {
  const { todos, carregando, erro } = useCatalogo(mesaId);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<string | null>(filtroInicial ?? null);
  const [elemento, setElemento] = useState<string | null>(null);
  const [catArma, setCatArma] = useState<CategoriaArma | null>(null);
  const [fonte, setFonte] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<string | null>(null);
  const { eMestre } = useSessao();
  const [adicionados, setAdicionados] = useState<Set<string>>(new Set());
  const [salvando, setSalvando] = useState<string | null>(null);
  /** Item recém-criado que não entrou na ficha (o aviso fica no rodapé, mesmo antes de ele aparecer na lista). */
  const [criado, setCriado] = useState<{ e: EntradaCatalogo; r: Extract<ResultadoAdicionar, { ok: false }> } | null>(null);
  const [problemas, setProblemas] = useState<Record<string, Extract<ResultadoAdicionar, { ok: false }>>>({});

  const mostraElemento = filtro === "rituais" || filtro === "paranormal" || filtro === "amald";

  // Fontes presentes no catálogo, na ordem: Livro, SaH, AS 1…9, Mesa.
  const fontes = useMemo(() => {
    const vistas = new Map<string, number>();
    for (const e of todos) {
      const f = fonteCurta(e.fonte, !!e.mesa_id);
      const ordem = f.grupo === "livro" ? 0 : f.grupo === "sah" ? 1 : f.grupo === "as" ? 10 + Number(f.sigla.slice(3)) : f.grupo === "mesa" ? 99 : 50;
      vistas.set(f.sigla, ordem);
    }
    return [...vistas.entries()].sort((a, b) => a[1] - b[1]).map(([s]) => s);
  }, [todos]);

  const resultados = useMemo(() => {
    const tiposFiltro = filtro ? FILTROS.find((f) => f.id === filtro)?.tipos ?? [] : null;
    const termo = normalizar(busca.trim());
    return todos
      .filter((e) => !tiposFiltro || tiposFiltro.includes(e.tipo))
      .filter((e) => !elemento || String(e.dados.elemento ?? "").includes(elemento))
      .filter((e) => !catArma || categoriaDaArma(e) === catArma)
      .filter((e) => !fonte || fonteCurta(e.fonte, !!e.mesa_id).sigla === fonte)
      .filter((e) => {
        if (!termo) return true;
        const alvo = normalizar(`${e.nome} ${e.resumo} ${linhaCurta(e)}`);
        return termo.split(/\s+/).every((t) => alvo.includes(t));
      })
      .slice(0, 120);
  }, [todos, busca, filtro, elemento, catArma, fonte]);

  async function escolher(e: EntradaCatalogo, forcar = false): Promise<ResultadoAdicionar> {
    setSalvando(e.id);
    setProblemas((p) => semChave(p, e.id));
    let r: ResultadoAdicionar;
    try {
      r = await onEscolher(e, TIPOS[e.tipo]?.secao ?? "inventario", { forcar });
    } catch (err) {
      r = { ok: false, erro: err instanceof Error ? err.message : "Erro inesperado ao adicionar." };
    }
    setSalvando(null);
    if (r.ok === true) setAdicionados((s) => new Set(s).add(e.id));
    else if (r.ok === false) {
      setAdicionados((s) => {
        const n = new Set(s);
        n.delete(e.id);
        return n;
      });
      setProblemas((p) => ({ ...p, [e.id]: r as Extract<ResultadoAdicionar, { ok: false }> }));
    }
    return r;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/50 sm:items-center" role="dialog" aria-modal aria-label="Catálogo">
      <div className="folha folha-solida flex h-[92dvh] w-full max-w-xl flex-col text-tinta sm:h-[85dvh]">
        <header className="border-b border-ouro-escuro/25 px-4 pb-3 pt-3">
          <div className="flex items-center justify-between">
            <h2 className="titulo text-xl text-marinho">Catálogo</h2>
            <button onClick={onFechar} className="px-2 text-2xl leading-none text-tinta-suave" aria-label="Fechar catálogo">
              ×
            </button>
          </div>
          <input
            autoFocus
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar: katana, cura, sangue…"
            aria-label="Buscar no catálogo"
            className="campo mt-2 w-full"
          />
          <div className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-1">
            <Chip ativo={!filtro} onClick={() => setFiltro(null)}>
              Tudo
            </Chip>
            {FILTROS.map((f) => (
              <Chip key={f.id} ativo={filtro === f.id} onClick={() => { setFiltro(f.id); setElemento(null); setCatArma(null); }}>
                {f.rotulo}
              </Chip>
            ))}
          </div>
          {fontes.length > 1 && (
            <div className="-mx-4 mt-1.5 flex items-center gap-1.5 overflow-x-auto px-4" role="group" aria-label="Filtrar por livro">
              <span className="shrink-0 text-sm italic text-tinta-suave">De onde:</span>
              {fontes.map((f) => (
                <Chip key={f} ativo={fonte === f} onClick={() => setFonte(fonte === f ? null : f)} pequeno>
                  {f === "Livro" ? "Livro de Regras" : f === "SaH" ? "Sobrevivendo ao Horror" : f}
                </Chip>
              ))}
            </div>
          )}
          {filtro === "armas" && (
            <div className="-mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4">
              {CATEGORIAS_ARMA.filter((c) => c.id !== "improvisada").map((c) => (
                <Chip key={c.id} ativo={catArma === c.id} onClick={() => setCatArma(catArma === c.id ? null : c.id)} pequeno>
                  <span className="flex items-center gap-1">
                    <IconeArma categoria={c.id} tamanho={14} />
                    {c.nome}
                  </span>
                </Chip>
              ))}
            </div>
          )}
          {mostraElemento && (
            <div className="-mx-4 mt-1.5 flex gap-1.5 overflow-x-auto px-4">
              {ELEMENTOS.map((el) => (
                <Chip key={el} ativo={elemento === el} onClick={() => setElemento(elemento === el ? null : el)} pequeno>
                  {el}
                </Chip>
              ))}
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-2">
          {carregando && <p className="py-6 text-center italic text-tinta-suave">Abrindo os arquivos da Ordem…</p>}
          {erro && <p className="py-4 text-pv">Não consegui carregar o catálogo: {erro}</p>}
          {!carregando && resultados.length === 0 && (
            <p className="py-6 text-center italic text-tinta-suave">Nada encontrado. Você pode criar um item novo abaixo.</p>
          )}
          <ul className="divide-y divide-ouro-escuro/15">
            {resultados.map((e) => {
              const exp = aberto === e.id;
              return (
                <li key={e.id} className="py-2">
                  <div className="flex items-start gap-2">
                    <button className="min-w-0 flex-1 text-left" onClick={() => setAberto(exp ? null : e.id)} aria-expanded={exp}>
                      <span className="titulo inline-flex items-center gap-1.5 text-marinho">
                        {categoriaDaArma(e) && <IconeArma categoria={categoriaDaArma(e)!} className="shrink-0 text-ouro-escuro" />}
                        {e.nome}
                      </span>
                      <SeloFonte fonte={e.fonte} daMesa={!!e.mesa_id} className="ml-1.5" />
                      <span className="block truncate text-sm italic text-tinta-suave">
                        {TIPOS[e.tipo]?.rotulo ?? e.tipo}
                        {linhaCurta(e) ? `, ${linhaCurta(e)}` : ""}
                      </span>
                    </button>
                    <button
                      onClick={() => escolher(e)}
                      disabled={salvando === e.id}
                      className={`shrink-0 rounded-sm px-3 py-1 text-sm ${adicionados.has(e.id) ? "text-emerald-700" : "border border-ouro-escuro/50 text-marinho hover:bg-ouro-claro/30"}`}
                    >
                      {salvando === e.id ? "Salvando…" : adicionados.has(e.id) ? "Adicionado ✓" : "Adicionar"}
                    </button>
                  </div>
                  {problemas[e.id] && (
                    <AvisoLimite
                      erro={problemas[e.id].erro}
                      rotuloForcar={problemas[e.id].rotuloForcar}
                      onForcar={problemas[e.id].podeForcar ? () => escolher(e, true) : undefined}
                      onFechar={() => setProblemas((p) => semChave(p, e.id))}
                    />
                  )}
                  {exp && editando === e.id && (
                    <div className="mt-1.5 rounded-sm bg-pergaminho/60 p-2.5">
                      <FormItemMesa
                        mesaId={mesaId}
                        userId={userId}
                        inicial={e}
                        onSalvo={() => setEditando(null)}
                        onCancelar={() => setEditando(null)}
                      />
                    </div>
                  )}
                  {exp && editando !== e.id && (
                    <div className="mt-1.5 rounded-sm bg-pergaminho/60 p-2.5 text-[0.95rem]">
                      {e.resumo && <p>{e.resumo}</p>}
                      {e.descricao && <p className="mt-1.5 whitespace-pre-wrap">{e.descricao}</p>}
                      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                        {detalhes(e).map(([k, v]) => (
                          <div key={k} className="contents">
                            <dt className="text-tinta-suave">{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                      {e.fonte && <p className="mt-1.5 text-xs italic text-tinta-suave">{e.fonte}</p>}
                      {e.mesa_id && (eMestre || e.criado_por === userId) && (
                        <button onClick={() => setEditando(e.id)} className="mt-2 text-sm text-marinho underline underline-offset-2">
                          Editar item da mesa
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {resultados.length === 120 && <p className="py-2 text-center text-sm italic text-tinta-suave">Mostrando os 120 primeiros. Refine a busca.</p>}
        </div>

        <footer className="border-t border-ouro-escuro/25 px-4 py-3">
          {criando ? (
            <FormItemMesa
              mesaId={mesaId}
              userId={userId}
              onSalvo={async (e) => {
                setCriando(false);
                setFiltro(null);
                setFonte(null);
                setBusca(e.nome);
                const r = await escolher(e);
                setCriado(r.ok === false ? { e, r } : null);
              }}
              onCancelar={() => setCriando(false)}
            />
          ) : (
            <>
              {criado && (
                <div className="mb-2">
                  <p className="text-sm text-tinta-suave">“{criado.e.nome}” foi criado no catálogo da mesa, mas não entrou na ficha:</p>
                  <AvisoLimite
                    erro={criado.r.erro}
                    rotuloForcar={criado.r.rotuloForcar}
                    onForcar={
                      criado.r.podeForcar
                        ? async () => {
                            const r = await escolher(criado.e, true);
                            setCriado(r.ok === false ? { e: criado.e, r } : null);
                          }
                        : undefined
                    }
                    onFechar={() => setCriado(null)}
                  />
                </div>
              )}
              <button onClick={() => setCriando(true)} className="w-full rounded-sm border border-dashed border-ouro-escuro/60 py-2 text-marinho">
                + Criar item ou habilidade da mesa
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

function semChave<T>(o: Record<string, T>, k: string) {
  const n = { ...o };
  delete n[k];
  return n;
}

function Chip({ ativo, onClick, children, pequeno }: { ativo: boolean; onClick: () => void; children: React.ReactNode; pequeno?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={`shrink-0 rounded-full border px-3 ${pequeno ? "py-0.5 text-sm" : "py-1"} ${
        ativo ? "selo-imperial" : "border-ouro-escuro/40 text-marinho"
      }`}
    >
      {children}
    </button>
  );
}

const TIPOS_CRIAVEIS = [
  "item", "arma", "protecao", "item_amaldicoado", "modificacao", "maldicao",
  "ritual", "poder_paranormal", "poder_classe", "poder_geral", "habilidade_trilha", "aliado",
];
const ITENS = ["item", "arma", "protecao", "item_amaldicoado"];
const COM_ELEMENTO = ["ritual", "poder_paranormal", "item_amaldicoado", "maldicao"];

/** Criar (sem `inicial`) ou editar um item/habilidade do catálogo da mesa. */
export function FormItemMesa({
  mesaId, userId, inicial, onSalvo, onCancelar,
}: {
  mesaId: string;
  userId: string | null;
  inicial?: EntradaCatalogo;
  onSalvo: (e: EntradaCatalogo) => void;
  onCancelar: () => void;
}) {
  const d0 = (inicial?.dados ?? {}) as Record<string, unknown>;
  const txt = (v: unknown) => (v == null ? "" : String(v).replace(".", ","));
  const [tipo, setTipo] = useState(inicial?.tipo ?? "item");
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [resumo, setResumo] = useState(inicial?.resumo ?? "");
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [categoria, setCategoria] = useState(txt(d0.categoria));
  const [espacos, setEspacos] = useState(txt(d0.espacos));
  const [dano, setDano] = useState(txt(d0.dano));
  const [elemento, setElemento] = useState(txt(d0.elemento));
  const [defesa, setDefesa] = useState(txt(d0.defesa));
  const [desloc, setDesloc] = useState(txt(d0.deslocamento));
  const [paranormal, setParanormal] = useState(d0.paranormal === true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvandoForm, setSalvandoForm] = useState(false);

  const ehItem = ITENS.includes(tipo);
  const amaldicoado = tipo === "item_amaldicoado" || tipo === "maldicao";

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!nome.trim()) return setErro("Dê um nome.");
    const num = (t: string) => Number(t.replace(",", "."));
    if (espacos && !Number.isFinite(num(espacos))) return setErro("Espaços precisa ser um número (ex.: 1 ou 0,5).");
    if (defesa && !Number.isFinite(num(defesa))) return setErro("Bônus de Defesa precisa ser um número (ex.: 5).");
    if (desloc && !Number.isFinite(num(desloc))) return setErro("Deslocamento precisa ser em metros (ex.: 3).");
    // na edição, campos que o formulário não mostra (margem, alcance…) continuam
    const dados: Record<string, unknown> = { ...d0 };
    for (const k of ["categoria", "espacos", "dano", "elemento", "defesa", "deslocamento", "paranormal"]) delete dados[k];
    if (categoria.trim()) dados.categoria = categoria.trim().toUpperCase();
    if (espacos) dados.espacos = num(espacos);
    if (tipo === "arma" && dano.trim()) dados.dano = dano.trim();
    if (COM_ELEMENTO.includes(tipo) && elemento) dados.elemento = elemento;
    if (ehItem && defesa) dados.defesa = num(defesa);
    if (ehItem && desloc) dados.deslocamento = num(desloc);
    if (ehItem && (paranormal || amaldicoado)) dados.paranormal = true;
    const campos = { tipo, nome: nome.trim(), resumo: resumo.trim(), descricao: descricao.trim(), dados };
    setSalvandoForm(true);
    const { data, error } = inicial
      ? await supabase().from("catalogo").update(campos).eq("id", inicial.id).select().single()
      : await supabase()
          .from("catalogo")
          .insert({ ...campos, mesa_id: mesaId, criado_por: userId, fonte: "Criado pela mesa" })
          .select()
          .single();
    setSalvandoForm(false);
    if (error || !data) return setErro(`Não foi possível salvar: ${error?.message ?? "sem resposta do banco."}`);
    onSalvo(data as EntradaCatalogo);
  }

  return (
    <form onSubmit={salvar} className="grid gap-2">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input className="campo w-full min-w-0" placeholder="Nome" value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome" />
        <select className="campo" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
          {TIPOS_CRIAVEIS.map((t) => (
            <option key={t} value={t}>
              {TIPOS[t].rotulo}
            </option>
          ))}
        </select>
      </div>
      <input className="campo w-full" placeholder="Resumo (uma linha: o que faz)" value={resumo} onChange={(e) => setResumo(e.target.value)} aria-label="Resumo" />
      <textarea
        className="campo min-h-16 w-full"
        placeholder="Descrição completa (opcional)"
        value={descricao}
        onChange={(e) => setDescricao(e.target.value)}
        aria-label="Descrição"
      />
      <div className="grid grid-cols-3 gap-2">
        <Campo rotulo="Categoria" valor={categoria} onChange={setCategoria} dica="0, I, II…" />
        {ehItem && <Campo rotulo="Espaços" valor={espacos} onChange={setEspacos} dica="1" numerico />}
        {tipo === "arma" && <Campo rotulo="Dano" valor={dano} onChange={setDano} dica="1d8" />}
        {ehItem && (tipo === "protecao" || tipo === "item_amaldicoado" || tipo === "item") && (
          <Campo rotulo="Bônus de Defesa" valor={defesa} onChange={setDefesa} dica="+5" numerico />
        )}
        {ehItem && <Campo rotulo="Deslocamento (m)" valor={desloc} onChange={setDesloc} dica="+3" numerico />}
        {COM_ELEMENTO.includes(tipo) && (
          <label className="grid gap-0.5 text-sm">
            <span className="text-tinta-suave">Elemento</span>
            <select className="campo w-full min-w-0" value={elemento} onChange={(e) => setElemento(e.target.value)}>
              <option value="">—</option>
              {["Sangue", "Morte", "Conhecimento", "Energia", "Medo"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {ehItem && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="!w-4" checked={paranormal || amaldicoado} disabled={amaldicoado} onChange={(e) => setParanormal(e.target.checked)} />
          Item amaldiçoado ou paranormal
        </label>
      )}
      {erro && <p className="text-sm text-pv">{erro}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancelar} className="px-3 text-tinta-suave underline">
          Cancelar
        </button>
        <button className="botao-ouro px-4 py-1.5" disabled={salvandoForm}>
          {salvandoForm ? "Salvando…" : inicial ? "Salvar alterações" : "Criar e adicionar"}
        </button>
      </div>
    </form>
  );
}

function Campo({
  rotulo, valor, onChange, dica, numerico,
}: { rotulo: string; valor: string; onChange: (v: string) => void; dica?: string; numerico?: boolean }) {
  return (
    <label className="grid gap-0.5 text-sm">
      <span className="text-tinta-suave">{rotulo}</span>
      <input className="campo w-full min-w-0" placeholder={dica} inputMode={numerico ? "decimal" : undefined} value={valor} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
