"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Vista } from "@/components/tabuleiro/Tabuleiro";
import { CascaMestre } from "@/components/mestre/CascaMestre";
import { PainelCena } from "@/components/tabuleiro/PainelCena";
import { PainelNevoa, SecaoBloqueios, useFerramentaBloqueio, useFerramentaNevoa, type EstadoNevoa } from "@/components/tabuleiro/PainelNevoa";
import { PainelBiblioteca } from "@/components/tabuleiro/PainelBiblioteca";
import { PainelTokens } from "@/components/tabuleiro/PainelTokens";
import { useBiblioteca } from "@/lib/biblioteca";
import { SeletorCenas } from "@/components/tabuleiro/SeletorCenas";
import { BotaoMapa, FaixaVez, IconeRegua } from "@/components/tabuleiro/BotaoMapa";
import { useFerramentaRegua } from "@/components/tabuleiro/regua";
import { tokenDaVez, tokensDerrotados, useVez } from "@/lib/combate";
import { useNevoa } from "@/lib/nevoa";
import { corDe, SONS, useSinais } from "@/lib/sinais";
import type { Ferramenta } from "@/components/tabuleiro/Tabuleiro";
import { useCenas } from "@/lib/cenas";
import { useSessao } from "@/lib/sessao";
import { useTokens } from "@/lib/tokens";
import { useMesa } from "@/lib/useMesa";
import { useEstatisticas } from "@/lib/estatisticas";
import { useBestiario, useTokensAmeaca } from "@/lib/bestiario";

const Tabuleiro = dynamic(() => import("@/components/tabuleiro/Tabuleiro").then((m) => m.Tabuleiro), {
  ssr: false,
  loading: () => <div className="grid h-[60dvh] place-items-center italic text-nevoa/50">Abrindo o tabuleiro…</div>,
});

/** Mesa (tabuleiro) do mestre: cenas, mapa, grade e qual cena os jogadores veem. */
export default function MesaMestre() {
  const { mesa } = useSessao();
  const dados = useCenas(mesa?.id);
  const [aberta, setAberta] = useState<string | null>(null);
  const [alinhando, setAlinhando] = useState(false);
  const [lado, setLado] = useState<"cena" | "tokens" | "biblioteca" | "nevoa">("tokens");
  const [estadoNevoa, setEstadoNevoa] = useState<EstadoNevoa | null>(null);
  const [raioNevoa, setRaioNevoa] = useState(1.5);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const fichas = useMesa(mesa?.id, true);
  const est = useEstatisticas(mesa?.id, fichas.fichas.linhas, fichas.detalhes.linhas);
  const bestiario = useBestiario(mesa?.id);
  const ligados = useTokensAmeaca(mesa?.id);
  const ameacas = { entradas: bestiario.entradas, porToken: ligados.porToken, mudarPV: ligados.mudarPV, recarregar: ligados.recarregar };
  const vistaAtual = useRef<{ v: Vista; w: number; h: number } | null>(null);

  // abre a cena ativa (ou a primeira) ao chegar
  useEffect(() => {
    if (aberta && dados.cenas.some((c) => c.id === aberta)) return;
    setAberta(dados.ativa?.id ?? dados.cenas[0]?.id ?? null);
  }, [dados.cenas, dados.ativa, aberta]);

  const cena = dados.cenas.find((c) => c.id === aberta);
  const dt = useTokens(mesa?.id, cena?.id);
  const bib = useBiblioteca(mesa?.id);
  const nevoa = useNevoa(cena, true);
  const [comRegua, setComRegua] = useState(false);
  const eu = useMemo(() => ({ id: "mestre", nome: "Mestre", cor: corDe(null, true) }), []);
  const sinais = useSinais(mesa?.id, cena?.id, eu);
  const regua = useFerramentaRegua(cena, comRegua, eu, sinais.transmitirRegua);
  // a ferramenta da névoa só vale com a aba da névoa aberta; a régua tem prioridade
  const pincel = useFerramentaNevoa(nevoa, cena, lado === "nevoa" ? estadoNevoa : null, raioNevoa);
  const [marcandoBloqueio, setMarcandoBloqueio] = useState(false);
  const salvarBloqueios = useCallback((lista: string[]) => cena && dados.salvar(cena.id, { bloqueios: lista }), [cena, dados]);
  const bloqueio = useFerramentaBloqueio(cena, lado === "nevoa" && marcandoBloqueio, salvarBloqueios);
  // som visual: escolhe na paleta e toca no mapa (pode tocar várias vezes)
  const [paletaSom, setPaletaSom] = useState(false);
  const [somEscolhido, setSomEscolhido] = useState<(typeof SONS)[number] | null>(null);
  const [somLivre, setSomLivre] = useState("");
  const emitirSom = sinais.emitirSom;
  const ferramentaSom = useMemo<Ferramenta | null>(
    () =>
      somEscolhido
        ? { cursor: "crosshair", inicio: (p) => emitirSom(p, somEscolhido), mover: () => {}, fim: () => {} }
        : null,
    [somEscolhido, emitirSom],
  );
  const ferramenta = regua.ferramenta ?? ferramentaSom ?? bloqueio.ferramenta ?? pincel;
  const { combate, vez, derrotados } = useVez(mesa?.id);
  const tokenVez = tokenDaVez(vez, dt.tokens);
  const [foco, setFoco] = useState<{ x: number; y: number; n: number } | null>(null);

  const centro = useCallback(() => {
    const a = vistaAtual.current;
    if (!cena || !a) return { c: 0, l: 0 };
    const s = cena.grade_tamanho;
    const wx = (a.w / 2 - a.v.x) / a.v.k;
    const wy = (a.h / 2 - a.v.y) / a.v.k;
    return {
      c: Math.floor((wx - cena.grade_x) / s),
      l: Math.floor((wy - cena.grade_y) / s),
    };
  }, [cena]);

  return (
    <CascaMestre
      subtitulo={dados.ativa ? `Mesa: os jogadores veem “${dados.ativa.nome}”` : "Mesa: nenhuma cena para os jogadores"}
      status={dados.status}
      largo
    >
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SeletorCenas
              dados={dados}
              aberta={cena}
              onAbrir={(c) => {
                setAberta(c.id);
                setAlinhando(false);
                setEstadoNevoa(null);
                setSelecionado(null);
              }}
            />
            {cena &&
              (cena.ativa ? (
                <span className="text-sm text-pd-vivo">Na mesa dos jogadores</span>
              ) : (
                <button onClick={() => dados.ativar(cena.id)} className="rounded-sm border border-ouro/30 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10">
                  Mostrar aos jogadores
                </button>
              ))}
          </div>

          {cena ? (
            <Tabuleiro
              cena={cena}
              modo={alinhando ? "alinhar" : "navegar"}
              onAlinhar={(a) => {
                dados.salvar(cena.id, {
                  grade_tamanho: a.tamanho,
                  grade_x: a.x,
                  grade_y: a.y,
                  grade_visivel: true,
                });
                setAlinhando(false);
              }}
              onVista={(v, t) => {
                vistaAtual.current = { v, w: t.w, h: t.h };
              }}
              onClicarFundo={() => setSelecionado(null)}
              ferramenta={alinhando ? null : ferramenta}
              foco={foco}
              bloqueios={bloqueio.bloqueios}
              pings={sinais.pings}
              sons={sinais.sons}
              reguas={regua.minha ? [...sinais.reguas, regua.minha] : sinais.reguas}
              onPing={sinais.pingar}
              faixa={
                somEscolhido ? (
                  <p className="pointer-events-auto rounded-sm border border-ouro/50 bg-noite/95 px-3 py-1.5 text-nevoa shadow-lg">
                    {somEscolhido.icone} Toque no mapa para “{somEscolhido.texto}”.{" "}
                    <button onClick={() => setSomEscolhido(null)} className="text-ouro-claro underline underline-offset-2">
                      Parar
                    </button>
                  </p>
                ) : combate && vez ? (
                  <FaixaVez
                    rodada={combate.rodada}
                    nome={vez.nome}
                    onVer={
                      tokenVez
                        ? () => {
                            const s = cena.grade_tamanho;
                            setFoco({
                              x: cena.grade_x + (tokenVez.coluna + tokenVez.tamanho / 2) * s,
                              y: cena.grade_y + (tokenVez.linha + tokenVez.tamanho / 2) * s,
                              n: (foco?.n ?? 0) + 1,
                            });
                          }
                        : undefined
                    }
                  />
                ) : null
              }
              extras={
                <>
                  <div className="relative">
                    <BotaoMapa
                      rotulo={somEscolhido ? `Tocando “${somEscolhido.texto}”: toque no mapa (clique para parar)` : "Som no mapa"}
                      ativo={paletaSom || !!somEscolhido}
                      onClick={() => {
                        if (somEscolhido) {
                          setSomEscolhido(null);
                          setPaletaSom(false);
                        } else setPaletaSom(!paletaSom);
                      }}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                        <path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
                      </svg>
                    </BotaoMapa>
                    {paletaSom && !somEscolhido && (
                      <div className="painel absolute bottom-0 right-12 z-20 grid w-64 gap-2 p-2.5 shadow-2xl" role="dialog" aria-label="Escolher som">
                        <p className="text-sm text-nevoa/70">Escolha o som e toque no mapa onde ele acontece. Todos veem, até através da névoa.</p>
                        <div className="grid grid-cols-2 gap-1">
                          {SONS.map((x) => (
                            <button
                              key={x.texto}
                              onClick={() => setSomEscolhido(x)}
                              className="flex items-center gap-1.5 rounded-sm border border-ouro/20 px-2 py-1 text-left text-sm text-nevoa hover:bg-ouro/10"
                            >
                              <span aria-hidden>{x.icone}</span>
                              {x.texto}
                            </button>
                          ))}
                        </div>
                        <form
                          className="flex gap-1"
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (somLivre.trim()) setSomEscolhido({ icone: "🔊", texto: somLivre.trim(), cor: "#e2c277" });
                          }}
                        >
                          <input
                            value={somLivre}
                            onChange={(e) => setSomLivre(e.target.value)}
                            placeholder="Outro som…"
                            maxLength={40}
                            aria-label="Outro som"
                            className="min-w-0 flex-1 rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-sm text-nevoa"
                          />
                          <button className="rounded-sm border border-ouro/35 px-2 text-sm text-ouro-claro">Usar</button>
                        </form>
                      </div>
                    )}
                  </div>
                  <BotaoMapa rotulo={comRegua ? "Guardar a régua" : "Régua"} ativo={comRegua} onClick={() => setComRegua(!comRegua)}>
                    <IconeRegua />
                  </BotaoMapa>
                </>
              }
              nevoa={nevoa.canvas && cena.nevoa_ativa ? { canvas: nevoa.canvas, versao: nevoa.versao, opacidade: 0.5 } : null}
              tokens={{
                tokens: dt.tokens,
                arrasto: dt.arrasto,
                personagens: fichas.personagens.linhas,
                fichas: fichas.fichas.linhas,
                podeMover: () => !alinhando && !ferramenta,
                selecionado,
                destacado: tokenVez?.id ?? null,
                derrotados: tokensDerrotados(derrotados, dt.tokens),
                iconeMestre: true,
                pvAmeaca: (id) => {
                  const l = ligados.porToken.get(id);
                  return l ? { atual: l.pv_atual, max: l.pv_max } : null;
                },
                resumo: (id) => {
                  const p = fichas.personagens.linhas.find((x) => x.id === id);
                  const e = p && p.tipo === "pj" ? est.de(p) : null;
                  return e ? { defesa: e.defesa.total, deslocamento: e.deslocamento.texto, alterado: !!(e.defesa.penalidade || e.deslocamento.condicao) } : null;
                },
                onSelecionar: (t) => {
                  setSelecionado(t.id);
                  setLado("tokens");
                },
                onMover: dt.mover,
                onArrastar: dt.transmitirArrasto,
              }}
              altura={typeof window !== "undefined" && window.innerWidth < 1024 ? "62dvh" : "calc(100dvh - 190px)"}
            />
          ) : (
            <div className="painel grid h-[50dvh] place-items-center p-6 text-center italic text-nevoa/60">
              Crie a primeira cena em “Escolher cena” (ex.: “Porto”, na região “Paratium”) e envie o mapa dela.
            </div>
          )}
        </div>

        {cena && (
          <aside
            className="painel p-4 lg:sticky lg:top-[4.5rem] lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
            aria-label="Configurar cena"
          >
            <div className="mb-4 grid grid-cols-4 gap-1 rounded-sm border border-ouro/20 p-1" role="tablist" aria-label="Painel">
              {(["tokens", "biblioteca", "nevoa", "cena"] as const).map((x) => (
                <button
                  key={x}
                  role="tab"
                  aria-selected={lado === x}
                  onClick={() => setLado(x)}
                  className={`rounded-sm py-1.5 titulo text-sm ${lado === x ? "bg-ouro/90 text-marinho" : "text-nevoa/70 hover:bg-ouro/10"}`}
                >
                  {x === "tokens" ? `Tokens (${dt.tokens.length})` : x === "biblioteca" ? "Biblioteca" : x === "nevoa" ? "Névoa" : "Cena"}
                </button>
              ))}
            </div>
            {lado === "biblioteca" ? (
              <PainelBiblioteca cena={cena} bib={bib} dt={dt} personagens={fichas.personagens.linhas} centro={centro} ameacas={ameacas} />
            ) : lado === "nevoa" ? (
              <PainelNevoa
                cena={cena}
                dados={dados}
                nevoa={nevoa}
                estado={estadoNevoa}
                onEstado={(e) => {
                  setEstadoNevoa(e);
                  if (e) setMarcandoBloqueio(false);
                }}
                raio={raioNevoa}
                onRaio={setRaioNevoa}
              />
            ) : null}
            {lado === "nevoa" ? (
              <div className="mt-4">
                <SecaoBloqueios
                  cena={cena}
                  ativo={marcandoBloqueio}
                  onAtivo={(a) => {
                    setMarcandoBloqueio(a);
                    if (a) setEstadoNevoa(null);
                  }}
                  onLimpar={() => dados.salvar(cena.id, { bloqueios: [] })}
                />
              </div>
            ) : lado === "cena" ? (
              <PainelCena key={cena.id} cena={cena} dados={dados} alinhando={alinhando} onAlinhar={() => setAlinhando(!alinhando)} />
            ) : lado === "tokens" ? (
              <PainelTokens
                cena={cena}
                dt={dt}
                personagens={fichas.personagens.linhas}
                selecionado={selecionado}
                onSelecionar={setSelecionado}
                centro={centro}
                bib={bib}
                ameacas={ameacas}
              />
            ) : null}
          </aside>
        )}
      </div>
    </CascaMestre>
  );
}
