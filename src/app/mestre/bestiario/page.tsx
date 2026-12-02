"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CascaMestre } from "@/components/mestre/CascaMestre";
import { EditorBestiario } from "@/components/mestre/EditorBestiario";
import { ImportarBestiario } from "@/components/mestre/ImportarBestiario";
import { FichaBestiario } from "@/components/mestre/FichaBestiario";
import { useAoVivo } from "@/lib/aoVivo";
import {
  FACCOES_BESTIARIO, adicionarAoCombate, colocarAmeacas, dificuldade, fichaVazia, somaVD,
  useBestiario, useTokensAmeaca, type EntradaBestiario, type FaccaoBestiario,
} from "@/lib/bestiario";
import { basePersonagem, nomeDoPersonagem, rotuloVariante, useBiblioteca } from "@/lib/biblioteca";
import { useCenas } from "@/lib/cenas";
import { useCombateAtivo, type Participante } from "@/lib/combate";
import { fichaAtiva } from "@/lib/regras";
import { useSessao } from "@/lib/sessao";
import { useTokens } from "@/lib/tokens";
import { useMesa } from "@/lib/useMesa";

type L<T> = T & Record<string, unknown>;
type Rascunho = Parameters<typeof EditorBestiario>[0]["inicial"];

const COR_DIFICULDADE: Record<string, string> = {
  "muito fácil": "text-nevoa/70",
  fácil: "text-emerald-300",
  equilibrado: "text-ouro-claro",
  difícil: "text-orange-300",
  "muito difícil": "text-sangue-vivo",
};

export default function Bestiario() {
  const router = useRouter();
  const { carregando, membro, mesa, eMestre } = useSessao();
  const mesaId = eMestre ? mesa?.id : null;
  const best = useBestiario(mesaId);
  const bib = useBiblioteca(mesaId);
  const { ativa: cena } = useCenas(mesaId);
  const dt = useTokens(mesaId, cena?.id);
  const ligados = useTokensAmeaca(mesaId);
  const dados = useMesa(mesaId, true);
  const { ativo: combate } = useCombateAtivo(mesaId);
  const participantes = useAoVivo<L<Participante>>("participantes", mesaId, { chave: (p) => String(p.id) });

  const [busca, setBusca] = useState("");
  const [faccao, setFaccao] = useState<FaccaoBestiario | null>(null);
  const [vdMin, setVdMin] = useState("");
  const [vdMax, setVdMax] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [encontro, setEncontro] = useState<Record<string, number>>({});
  const [importando, setImportando] = useState(false);
  const [ausentes, setAusentes] = useState<Set<string>>(new Set());
  const [avisoEncontro, setAvisoEncontro] = useState<string | null>(null);

  useEffect(() => {
    if (carregando) return;
    if (!membro) router.replace("/");
    else if (!eMestre) router.replace("/ficha");
  }, [carregando, membro, eMestre, router]);

  // ?id= abre direto uma ficha (link vindo do combate ou do mapa)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (id) setSel(id);
  }, []);

  // cada token aparece "para todas as variantes" e, se tiver mais de uma, também variante por variante
  const tokensBib = useMemo(() => {
    const grupos = new Map<string, { chave: string; nome: string; variantes: { chave: string; nome: string }[] }>();
    for (const i of bib.itens) {
      const k = basePersonagem(i);
      const g = grupos.get(k) ?? { chave: k, nome: nomeDoPersonagem(bib.itens.filter((x) => basePersonagem(x) === k)), variantes: [] };
      g.variantes.push({ chave: i.chave, nome: `${g.nome}: só ${rotuloVariante(i).toLowerCase()}` });
      grupos.set(k, g);
    }
    return [...grupos.values()]
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .flatMap((g) => (g.variantes.length > 1 ? [{ chave: g.chave, nome: `${g.nome}: todas as variantes` }, ...g.variantes] : [{ chave: g.chave, nome: g.nome }]));
  }, [bib.itens]);

  const lista = useMemo(() => {
    const q = busca.trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "");
    const min = vdMin === "" ? -Infinity : Number(vdMin);
    const max = vdMax === "" ? Infinity : Number(vdMax);
    return best.entradas.filter(
      (e) =>
        (!faccao || e.faccao === faccao) &&
        e.vd >= min &&
        e.vd <= max &&
        (!q || e.nome.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)),
    );
  }, [best.entradas, busca, faccao, vdMin, vdMax]);

  if (!mesa || !eMestre) return <main className="tema-mestre grid place-items-center italic text-nevoa/60">Abrindo o bestiário…</main>;

  const atual = best.entradas.find((e) => e.id === sel) ?? null;
  const pjs = dados.personagens.linhas.filter((p) => p.tipo === "pj" && !p.arquivado);
  const presentes = pjs.filter((p) => !ausentes.has(p.id));
  const somaNEX = presentes.reduce((s, p) => s + (fichaAtiva(p, dados.fichas.linhas)?.nex ?? 0), 0);
  const escolhas = Object.entries(encontro)
    .map(([id, qtd]) => ({ e: best.entradas.find((x) => x.id === id)!, qtd }))
    .filter((x) => x.e && x.qtd > 0);
  const vd = somaVD(escolhas);
  const dif = dificuldade(vd, somaNEX);

  async function salvar(r: Rascunho) {
    const nova = await best.salvar(r);
    setEditando(null);
    setSel(nova.id);
  }

  function duplicar(e: EntradaBestiario) {
    const { id: _id, mesa_id: _m, criado_em: _c, atualizado_em: _a, ...resto } = e;
    void _id; void _m; void _c; void _a;
    setEditando({ ...JSON.parse(JSON.stringify(resto)), nome: `${e.nome} (cópia)` });
  }

  async function colocar(e: EntradaBestiario, qtd: number): Promise<string | null> {
    if (!cena) return "Não há cena ativa na Mesa. Ative uma cena para pôr tokens.";
    try {
      const t = await colocarAmeacas({ entrada: e, qtd, cenaId: cena.id, dt, itens: bib.itens, ligados: ligados.porToken, pos: { c: 1, l: 1 } });
      ligados.recarregar();
      return `${t.map((x) => x.nome).join(", ")} ${t.length > 1 ? "estão" : "está"} na cena “${cena.nome}”${e.token_chave ? "" : " (sem imagem: ligue um token na ficha)"}.`;
    } catch (x) {
      return x instanceof Error ? x.message : "Não foi possível pôr no mapa.";
    }
  }

  async function encontroNoCombate() {
    if (!combate) return setAvisoEncontro("Não há combate ativo. Comece um na aba Combate.");
    const doCombate = participantes.linhas.filter((p) => p.combate_id === combate.id);
    try {
      const novos = await adicionarAoCombate({
        combateId: combate.id,
        escolhas,
        tokensDaCena: dt.tokens,
        ligados: ligados.porToken,
        jaNoCombate: new Set(doCombate.map((p) => p.token_id as string).filter(Boolean)),
        ordemInicial: doCombate.length,
      });
      setAvisoEncontro(`${novos.length} ${novos.length === 1 ? "ameaça entrou" : "ameaças entraram"} na iniciativa de “${combate.nome}”, com a Iniciativa já rolada.`);
    } catch (x) {
      setAvisoEncontro(x instanceof Error ? x.message : "Não foi possível adicionar.");
    }
  }

  async function encontroNoMapa() {
    const partes: string[] = [];
    for (const { e, qtd } of escolhas) partes.push((await colocar(e, qtd)) ?? "");
    setAvisoEncontro(partes.join(" "));
  }

  const nomeFaccao = (f: string) => FACCOES_BESTIARIO.find((x) => x.id === f)?.nome ?? f;

  return (
    <CascaMestre subtitulo="Bestiário">
      {importando && mesaId && (
        <ImportarBestiario
          mesaId={mesaId}
          entradas={best.entradas}
          salvar={best.salvar}
          bib={bib}
          ligados={ligados}
          onFechar={() => setImportando(false)}
        />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,340px)_1fr_300px]">
        {/* ------------------------------------------------ lista */}
        <section className="painel grid gap-2 p-3" aria-label="Fichas do bestiário">
          <div className="flex items-center justify-between gap-2">
            <h2 className="titulo text-lg text-ouro-claro">Fichas ({best.entradas.length})</h2>
            <button
              onClick={() => setImportando(true)}
              className="ml-auto rounded-sm border border-ouro/35 px-2.5 py-1 text-sm text-ouro-claro hover:bg-ouro/10"
              title="Importar uma ou muitas fichas de um arquivo .json"
            >
              Importar
            </button>
            <button
              onClick={() => setEditando({ nome: "", tipo: "ameaca", faccao: faccao ?? "imperio", vd: 20, token_chave: null, ficha: fichaVazia(), nota: "" })}
              className="botao-ouro px-3 py-1 text-sm"
            >
              + Nova
            </button>
          </div>
          <input
            className="w-full rounded-sm border border-ouro/25 bg-noite px-2.5 py-1.5 text-nevoa placeholder:text-nevoa/40"
            placeholder="Buscar por nome"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar no bestiário"
          />
          <div className="flex flex-wrap gap-1" role="group" aria-label="Facção">
            {[{ id: null, nome: "Todas" }, ...FACCOES_BESTIARIO].map((f) => (
              <button
                key={f.id ?? "todas"}
                aria-pressed={faccao === f.id}
                onClick={() => setFaccao(f.id as FaccaoBestiario | null)}
                className={`rounded-sm border px-2 py-0.5 text-sm ${faccao === f.id ? "border-ouro bg-ouro/20 text-ouro-claro" : "border-ouro/25 text-nevoa/75 hover:bg-ouro/10"}`}
              >
                {f.nome}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 text-sm text-nevoa/70">
            VD
            <input className="numeros w-16 rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-nevoa" inputMode="numeric" placeholder="mín." value={vdMin} onChange={(e) => setVdMin(e.target.value.replace(/\D/g, ""))} aria-label="VD mínimo" />
            até
            <input className="numeros w-16 rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-nevoa" inputMode="numeric" placeholder="máx." value={vdMax} onChange={(e) => setVdMax(e.target.value.replace(/\D/g, ""))} aria-label="VD máximo" />
          </div>
          {best.status === "conectando" && best.entradas.length === 0 ? (
            <p className="italic text-nevoa/60">Carregando…</p>
          ) : lista.length === 0 ? (
            <p className="text-sm italic text-nevoa/60">
              {best.entradas.length ? "Nada com esses filtros." : "Nenhuma ficha ainda. Crie a primeira com “+ Nova”."}
            </p>
          ) : (
            <ul className="grid max-h-[65vh] gap-1 overflow-y-auto pr-1">
              {lista.map((e) => (
                <li key={e.id}>
                  <button
                    onClick={() => {
                      setSel(e.id);
                      setEditando(null);
                    }}
                    aria-current={sel === e.id}
                    className={`grid w-full grid-cols-[1fr_auto] gap-x-2 rounded-sm px-2 py-1.5 text-left ${sel === e.id ? "bg-ouro/20" : "hover:bg-ouro/10"}`}
                  >
                    <span className="truncate text-nevoa">{e.nome}</span>
                    <span className="numeros text-ouro-claro">VD {e.vd}</span>
                    <span className="text-xs text-nevoa/55">
                      {nomeFaccao(e.faccao)}
                      {e.tipo === "npc" ? " · NPC" : ""}
                      {e.token_chave?.includes(":") ? ` · variante ${e.token_chave.split(":")[1].replace(/_/g, " ")}` : ""}
                    </span>
                    <span className="numeros text-xs text-nevoa/55">
                      PV {e.ficha.pv ?? "—"} · Def {e.ficha.defesa ?? "—"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ------------------------------------------------ ficha */}
        <section aria-label="Ficha">
          {editando ? (
            <EditorBestiario key={editando.id ?? "novo"} inicial={editando} tokens={tokensBib} onSalvar={salvar} onCancelar={() => setEditando(null)} />
          ) : atual ? (
            <FichaBestiario
              key={atual.id}
              e={atual}
              mesaId={mesa.id}
              nomeToken={atual.token_chave ? (tokensBib.find((t) => t.chave === atual.token_chave)?.nome ?? atual.token_chave) : null}
              onEditar={() => setEditando(JSON.parse(JSON.stringify(atual)))}
              onDuplicar={() => duplicar(atual)}
              onApagar={async () => {
                if (!confirm(`Apagar a ficha “${atual.nome}”? Tokens já no mapa continuam, sem a ficha.`)) return;
                await best.apagar(atual.id);
                setSel(null);
              }}
              onColocar={(qtd) => colocar(atual, qtd)}
              onEncontro={() => setEncontro((m) => ({ ...m, [atual.id]: (m[atual.id] ?? 0) + 1 }))}
            />
          ) : (
            <div className="painel p-6 text-center italic text-nevoa/60">Escolha uma ficha na lista ou crie uma nova.</div>
          )}
        </section>

        {/* ------------------------------------------------ encontro */}
        <aside className="painel grid gap-2 p-3" aria-label="Calculadora de encontro">
          <h2 className="titulo text-lg text-ouro-claro">Encontro</h2>
          {escolhas.length === 0 ? (
            <p className="text-sm italic text-nevoa/60">Use “+ Encontro” numa ficha para montar o combate.</p>
          ) : (
            <ul className="grid gap-1 text-sm">
              {escolhas.map(({ e, qtd }) => (
                <li key={e.id} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={qtd}
                    onChange={(x) => setEncontro((m) => ({ ...m, [e.id]: Math.max(0, Math.min(20, Number(x.target.value) || 0)) }))}
                    className="numeros w-12 rounded-sm border border-ouro/25 bg-noite px-1.5 py-0.5 text-nevoa"
                    aria-label={`Quantos ${e.nome}`}
                  />
                  <span className="truncate">{e.nome}</span>
                  <span className="numeros ml-auto text-nevoa/70">{e.vd * qtd}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="border-t border-ouro/20 pt-2 text-sm">
            <p className="mb-1 text-nevoa/60">Agentes presentes</p>
            <ul className="grid gap-0.5">
              {pjs.map((p) => (
                <li key={p.id}>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="!w-4"
                      checked={!ausentes.has(p.id)}
                      onChange={() =>
                        setAusentes((s) => {
                          const n = new Set(s);
                          if (n.has(p.id)) n.delete(p.id);
                          else n.add(p.id);
                          return n;
                        })
                      }
                    />
                    <span className="truncate">{p.nome}</span>
                    <span className="numeros ml-auto text-nevoa/70">NEX {fichaAtiva(p, dados.fichas.linhas)?.nex ?? 0}%</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-sm border border-ouro/25 px-3 py-2 text-center">
            <p className="numeros text-sm text-nevoa/70">
              VD {vd} × NEX {somaNEX}
            </p>
            <p className={`titulo text-2xl capitalize ${COR_DIFICULDADE[dif.nivel]}`}>{escolhas.length ? dif.nivel : "—"}</p>
            {escolhas.length > 0 && somaNEX > 0 && (
              <p className="text-xs text-nevoa/55">
                {Math.round(dif.razao * 100)}% do NEX do grupo · fácil ≈ {Math.round(somaNEX / 2)}, equilibrado ≈ {somaNEX}, difícil ≈ {Math.round(somaNEX * 1.5)}
              </p>
            )}
          </div>
          {escolhas.length > 0 && (
            <div className="grid gap-1.5 text-sm">
              <button onClick={encontroNoCombate} className="botao-ouro px-3 py-1.5" disabled={!combate} title={combate ? undefined : "Comece um combate na aba Combate"}>
                Pôr na iniciativa{combate ? "" : " (sem combate ativo)"}
              </button>
              <button onClick={encontroNoMapa} className="rounded-sm border border-ouro/35 px-3 py-1.5 text-ouro-claro hover:bg-ouro/10">
                Pôr tudo no mapa
              </button>
              <button onClick={() => setEncontro({})} className="text-nevoa/60 underline underline-offset-2">
                Limpar encontro
              </button>
            </div>
          )}
          {avisoEncontro && <p className="text-sm text-nevoa/80">{avisoEncontro}</p>}
          <p className="text-xs italic text-nevoa/45">
            Livro de Regras: soma do VD igual à soma do NEX = equilibrado; metade = fácil; uma vez e meia = difícil.
          </p>
        </aside>
      </div>
    </CascaMestre>
  );
}
