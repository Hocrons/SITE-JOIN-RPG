"use client";

import { BlocoAmeaca, type DadosAmeacas } from "./BlocoAmeaca";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { basePersonagem, nomeBase, rotuloVariante, trocarVariante, type DadosBiblioteca, type ItemBiblioteca } from "@/lib/biblioteca";
import { CampoAltura } from "./CampoAltura";
import type { Cena } from "@/lib/cenas";
import { corFaccao, FACCOES, type DadosTokens, type Faccao, type Token } from "@/lib/tokens";
import type { Personagem } from "@/lib/tipos";

const CAMPO = "w-full rounded-sm border border-ouro/25 bg-noite px-2.5 py-1.5 text-nevoa placeholder:text-nevoa/40";
const TAMANHOS = [
  { n: 1, nome: "1×1 · normal" },
  { n: 2, nome: "2×2 · grande" },
  { n: 3, nome: "3×3 · enorme" },
  { n: 4, nome: "4×4 · colossal" },
  { n: 6, nome: "6×6" },
];

/** Tokens da cena: colocar agentes, criar NPCs, mostrar/esconder e editar. */
export function PainelTokens({
  cena, dt, personagens, selecionado, onSelecionar, centro, bib, ameacas,
}: {
  /** Bestiário e PV dos tokens ligados (só no mestre). */
  ameacas?: DadosAmeacas;
  cena: Cena;
  dt: DadosTokens;
  bib?: DadosBiblioteca;
  personagens: Personagem[];
  selecionado: string | null;
  onSelecionar: (id: string | null) => void;
  /** Quadrado no centro da tela, onde os tokens novos aparecem. */
  centro: () => { c: number; l: number };
}) {
  const naCena = new Set(dt.tokens.map((t) => t.personagem_id).filter(Boolean));
  const agentesFora = personagens.filter((p) => p.tipo === "pj" && !p.arquivado && !naCena.has(p.id));
  const sel = dt.tokens.find((t) => t.id === selecionado) ?? null;

  async function colocarAgentes(lista: Personagem[]) {
    const { c, l } = centro();
    for (let i = 0; i < lista.length; i++) {
      const p = lista[i];
      await dt.criar({
        cena_id: cena.id,
        personagem_id: p.id,
        nome: p.nome.split(" ")[0],
        faccao: "agente",
        coluna: c + (i % 4),
        linha: l + Math.floor(i / 4),
      });
    }
  }

  return (
    <div className="grid gap-5">
      {sel && <EditorToken key={sel.id} t={sel} dt={dt} personagens={personagens} bib={bib} ameacas={ameacas} onFechar={() => onSelecionar(null)} />}

      <section className="grid gap-2">
        <h3 className="titulo text-ouro-claro">Agentes</h3>
        {agentesFora.length === 0 ? (
          <p className="text-sm text-nevoa/50">Todos os agentes já estão nesta cena.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {agentesFora.map((p) => (
              <button key={p.id} onClick={() => colocarAgentes([p])} className="rounded-sm border border-ouro/30 px-2.5 py-1 text-sm text-ouro-claro hover:bg-ouro/10">
                + {p.nome}
              </button>
            ))}
            {agentesFora.length > 1 && (
              <button onClick={() => colocarAgentes(agentesFora)} className="botao-ouro px-2.5 py-1 text-sm">
                Colocar todos
              </button>
            )}
          </div>
        )}
      </section>

      <NovoToken cena={cena} dt={dt} personagens={personagens} centro={centro} onCriado={(t) => onSelecionar(t.id)} />

      <section className="grid gap-1.5">
        <h3 className="titulo text-ouro-claro">Nesta cena</h3>
        {dt.tokens.length === 0 && <p className="text-sm text-nevoa/50">Nenhum token ainda.</p>}
        <ul className="grid gap-1">
          {dt.tokens.map((t) => (
            <li key={t.id} className={`flex items-center gap-2 rounded-sm px-2 py-1 ${t.id === selecionado ? "bg-ouro/15" : "hover:bg-ouro/5"}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: corFaccao(t.faccao) }} aria-hidden />
              <button onClick={() => onSelecionar(t.id)} className={`min-w-0 flex-1 truncate text-left ${t.oculto ? "text-nevoa/50 italic" : "text-nevoa"}`}>
                {t.nome}
                {t.tamanho > 1 && <span className="numeros ml-1 text-xs text-nevoa/50">{t.tamanho}×{t.tamanho}</span>}
              </button>
              <BotaoOlho t={t} dt={dt} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function BotaoOlho({ t, dt }: { t: Token; dt: DadosTokens }) {
  return (
    <button
      onClick={() => dt.salvar(t, { oculto: !t.oculto })}
      title={t.oculto ? "Escondido dos jogadores. Clique para revelar." : "Visível para os jogadores. Clique para esconder."}
      aria-label={t.oculto ? `Revelar ${t.nome}` : `Esconder ${t.nome}`}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-sm border ${t.oculto ? "border-nevoa/20 text-nevoa/50" : "border-ouro/35 text-ouro-claro"}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        {t.oculto && <path d="M4 4l16 16" />}
      </svg>
    </button>
  );
}

function SeletorFaccao({ valor, onMudar }: { valor: Faccao; onMudar: (f: Faccao) => void }) {
  return (
    <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Facção">
      {FACCOES.map((f) => (
        <button
          key={f.id}
          role="radio"
          aria-checked={valor === f.id}
          onClick={() => onMudar(f.id)}
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-sm ${valor === f.id ? "border-ouro bg-ouro/15 text-nevoa" : "border-ouro/20 text-nevoa/70"}`}
        >
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: f.cor }} aria-hidden />
          {f.nome}
        </button>
      ))}
    </div>
  );
}

function SeletorVinculo({ valor, personagens, onMudar }: { valor: string | null; personagens: Personagem[]; onMudar: (id: string | null) => void }) {
  const opcoes = personagens.filter((p) => !p.arquivado);
  return (
    <label className="grid gap-0.5 text-sm text-nevoa/70">
      Ligado à ficha
      <select className={CAMPO} value={valor ?? ""} onChange={(e) => onMudar(e.target.value || null)}>
        <option value="">Nenhuma</option>
        {opcoes.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
            {p.tipo !== "pj" ? ` (${p.tipo === "npc" ? "NPC" : "ameaça"})` : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function NovoToken({
  cena, dt, personagens, centro, onCriado,
}: {
  cena: Cena;
  dt: DadosTokens;
  personagens: Personagem[];
  centro: () => { c: number; l: number };
  onCriado: (t: Token) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [faccao, setFaccao] = useState<Faccao>("inimigo");
  const [tamanho, setTamanho] = useState(1);
  const [oculto, setOculto] = useState(true);
  const [vinculo, setVinculo] = useState<string | null>(null);
  const [imagem, setImagem] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  if (!aberto) {
    return (
      <button onClick={() => setAberto(true)} className="justify-self-start rounded-sm border border-ouro/35 px-4 py-1.5 text-ouro-claro hover:bg-ouro/10">
        Novo token (NPC, criatura…)
      </button>
    );
  }

  return (
    <form
      className="grid gap-2.5 rounded-sm border border-ouro/25 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!nome.trim()) return;
        setEnviando(true);
        const { c, l } = centro();
        const t = await dt.criar({ cena_id: cena.id, nome: nome.trim(), faccao, tamanho, oculto, personagem_id: vinculo, coluna: c, linha: l }, imagem);
        setEnviando(false);
        if (t) {
          setNome("");
          setImagem(null);
          setAberto(false);
          onCriado(t);
        }
      }}
    >
      <h3 className="titulo text-ouro-claro">Novo token</h3>
      <input className={CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (ex.: Cultista)" maxLength={60} aria-label="Nome do token" autoFocus />
      <SeletorFaccao valor={faccao} onMudar={setFaccao} />
      <label className="grid gap-0.5 text-sm text-nevoa/70">
        Tamanho
        <select className={CAMPO} value={tamanho} onChange={(e) => setTamanho(Number(e.target.value))}>
          {TAMANHOS.map((t) => (
            <option key={t.n} value={t.n}>
              {t.nome}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => arquivo.current?.click()} className="rounded-sm border border-ouro/30 px-3 py-1 text-sm text-ouro-claro hover:bg-ouro/10">
          {imagem ? "Trocar imagem" : "Escolher imagem"}
        </button>
        <span className="min-w-0 truncate text-sm text-nevoa/60">{imagem?.name ?? "PNG de corpo inteiro com fundo transparente"}</span>
        <input ref={arquivo} type="file" accept="image/png,image/webp,image/*" hidden onChange={(e) => setImagem(e.target.files?.[0] ?? null)} />
      </div>
      <SeletorVinculo valor={vinculo} personagens={personagens} onMudar={setVinculo} />
      <label className="flex items-center gap-2 text-sm text-nevoa/80">
        <input type="checkbox" className="h-4 w-4 accent-[#b8912f]" checked={oculto} onChange={(e) => setOculto(e.target.checked)} />
        Começar escondido dos jogadores
      </label>
      <div className="flex gap-2">
        <button className="botao-ouro px-4 py-1.5" disabled={!nome.trim() || enviando}>
          {enviando ? "Colocando…" : "Colocar no mapa"}
        </button>
        <button type="button" onClick={() => setAberto(false)} className="px-3 text-sm text-nevoa/60 underline underline-offset-2">
          Cancelar
        </button>
      </div>
    </form>
  );
}

function EditorToken({
  t, dt, personagens, bib, ameacas, onFechar,
}: { t: Token; dt: DadosTokens; personagens: Personagem[]; bib?: DadosBiblioteca; ameacas?: DadosAmeacas; onFechar: () => void }) {
  // variantes do mesmo personagem na biblioteca (ferido, caído…)
  const [escolhaManual, setEscolhaManual] = useState<string | null>(null);
  const variantes = bib ? acharVariantes(t, bib, personagens, escolhaManual) : [];
  const origem = bib?.itens.find((i) => i.id === t.biblioteca_id);
  const [nome, setNome] = useState(t.nome);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => setNome(t.nome), [t.nome]);

  return (
    <section className="grid gap-2.5 rounded-sm border border-ouro/50 bg-ouro/5 p-3" aria-label={`Editar ${t.nome}`}>
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-full" style={{ background: corFaccao(t.faccao) }} aria-hidden />
        <h3 className="titulo mr-auto truncate text-ouro-claro">{t.nome}</h3>
        <button onClick={onFechar} className="text-sm text-nevoa/60 underline underline-offset-2">
          Fechar
        </button>
      </div>
      <input
        className={CAMPO}
        value={nome}
        maxLength={60}
        aria-label="Nome do token"
        onChange={(e) => setNome(e.target.value)}
        onBlur={() => nome.trim() && nome !== t.nome && dt.salvar(t, { nome: nome.trim() })}
      />
      {ameacas && !t.personagem_id && <BlocoAmeaca t={t} dt={dt} am={ameacas} />}
      <label className="flex items-center gap-2 text-sm text-nevoa/80">
        <input type="checkbox" className="h-4 w-4 accent-[#b8912f]" checked={!t.oculto} onChange={(e) => dt.salvar(t, { oculto: !e.target.checked })} />
        Visível para os jogadores
      </label>
      <SeletorFaccao valor={t.faccao} onMudar={(f) => dt.salvar(t, { faccao: f })} />
      <label className="grid gap-0.5 text-sm text-nevoa/70">
        Tamanho
        <select className={CAMPO} value={t.tamanho} onChange={(e) => dt.salvar(t, { tamanho: Number(e.target.value) })}>
          {TAMANHOS.map((x) => (
            <option key={x.n} value={x.n}>
              {x.nome}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => arquivo.current?.click()}
          disabled={enviando}
          className="rounded-sm border border-ouro/30 px-3 py-1 text-sm text-ouro-claro hover:bg-ouro/10 disabled:opacity-60"
        >
          {enviando ? "Enviando…" : t.imagem_caminho ? "Trocar imagem" : "Enviar imagem"}
        </button>
        {t.imagem_caminho && (
          <button onClick={() => dt.removerImagem(t)} className="text-sm text-nevoa/60 underline underline-offset-2">
            Tirar imagem
          </button>
        )}
        <input
          ref={arquivo}
          type="file"
          accept="image/png,image/webp,image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setEnviando(true);
            await dt.enviarImagem(t, f);
            setEnviando(false);
          }}
        />
      </div>
      <CampoAltura
        valor={t.altura_m}
        onMudar={async (m) => {
          // vale para todos os tokens desse personagem nesta cena e para a biblioteca
          const irmaos = dt.tokens.filter((x) => x.id === t.id || (t.personagem_id && x.personagem_id === t.personagem_id) || (t.biblioteca_id && origem && variantes.some((v) => v.id === x.biblioteca_id)));
          for (const x of irmaos) await dt.salvar(x, { altura_m: m });
          if (bib) for (const v of variantes.length ? variantes : origem ? [origem] : []) await bib.salvar(v, { altura_m: m });
        }}
        ajuda="Ex.: 1,70. Use a mesma régua para todos e as figuras ficam proporcionais. Vazio = a figura se ajusta sozinha."
      />
      {bib && variantes.length === 0 && (
        <label className="grid gap-0.5 text-sm text-nevoa/70">
          Variantes da biblioteca
          <select className={CAMPO} value="" onChange={(e) => setEscolhaManual(e.target.value || null)}>
            <option value="">Escolher o personagem da biblioteca…</option>
            {[...new Map(bib.itens.map((i) => [basePersonagem(i), i])).values()]
              .sort((a, b) => nomeBase(a.nome).localeCompare(nomeBase(b.nome), "pt-BR"))
              .map((i) => (
                <option key={basePersonagem(i)} value={basePersonagem(i)}>
                  {nomeBase(i.nome)}
                </option>
              ))}
          </select>
          <span className="text-xs text-nevoa/50">Não achei este token na biblioteca pelo nome. Escolha de quem são as imagens.</span>
        </label>
      )}
      {variantes.length > 0 && (
        <div className="grid gap-1">
          <span className="text-sm text-nevoa/70">Variante</span>
          <div className="flex flex-wrap gap-1.5">
            {variantes.map((v) => (
              <button
                key={v.id}
                onClick={() => trocarVariante(t, v, dt)}
                aria-pressed={t.biblioteca_id === v.id}
                title={rotuloVariante(v)}
                className={`grid w-14 gap-0.5 rounded-sm border p-0.5 text-[0.7rem] ${t.biblioteca_id === v.id ? "border-ouro bg-ouro/15 text-nevoa" : "border-ouro/20 text-nevoa/60 hover:border-ouro/60"}`}
              >
                {v.imagem_caminho && bib?.urls[v.imagem_caminho] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={bib.urls[v.imagem_caminho]} alt="" className="h-14 w-full object-contain" />
                ) : (
                  <span className="h-14" />
                )}
                <span className="truncate">{rotuloVariante(v)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <SeletorVinculo valor={t.personagem_id} personagens={personagens} onMudar={(id) => dt.salvar(t, { personagem_id: id })} />
      {t.personagem_id && (
        <Link href={`/mestre/ficha/${t.personagem_id}`} target="_blank" className="justify-self-start text-sm text-ouro-claro underline underline-offset-2">
          Abrir a ficha em outra aba
        </Link>
      )}
      <p className="text-xs text-nevoa/50">
        {t.personagem_id
          ? "Mostra as barras de PV, SAN e PE da ficha. Cada jogador só vê as barras do próprio agente."
          : "Sem ficha ligada, o token não mostra barras."}
      </p>
      <div className="flex flex-wrap gap-3">
        <button onClick={() => dt.duplicar(t)} className="rounded-sm border border-ouro/30 px-3 py-1 text-sm text-ouro-claro hover:bg-ouro/10">
          Duplicar
        </button>
        <button
          onClick={() => confirm(`Tirar “${t.nome}” do mapa?`) && (dt.excluir(t), onFechar())}
          className="text-sm text-pv-vivo underline underline-offset-2"
        >
          Tirar do mapa
        </button>
      </div>
    </section>
  );
}

const semAcento = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * Variantes do personagem deste token, na ordem: a imagem de onde ele veio, a ficha
 * ligada, o nome (do token ou da ficha) e, por último, a escolha manual.
 */
function acharVariantes(t: Token, bib: DadosBiblioteca, personagens: Personagem[], manual: string | null): ItemBiblioteca[] {
  const porBase = (base: string) => bib.itens.filter((i) => basePersonagem(i) === base);
  if (manual) return porBase(manual);
  const origem = bib.itens.find((i) => i.id === t.biblioteca_id);
  if (origem) return porBase(basePersonagem(origem));
  if (t.personagem_id) {
    const ligada = bib.itens.find((i) => i.personagem_id === t.personagem_id);
    if (ligada) return porBase(basePersonagem(ligada));
  }
  const nomes = [t.nome, personagens.find((p) => p.id === t.personagem_id)?.nome].filter((x): x is string => !!x).map((n) => semAcento(nomeBase(n)));
  for (const n of nomes) {
    const exato = bib.itens.find((i) => semAcento(nomeBase(i.nome)) === n);
    if (exato) return porBase(basePersonagem(exato));
  }
  for (const n of nomes) {
    const primeiro = n.split(" ")[0];
    if (primeiro.length < 3) continue;
    const parecido = bib.itens.filter((i) => semAcento(nomeBase(i.nome)).split(" ")[0] === primeiro);
    const bases = new Set(parecido.map(basePersonagem));
    if (bases.size === 1) return porBase([...bases][0]);
  }
  return [];
}
