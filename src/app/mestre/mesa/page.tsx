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
import { useCenasMestre } from "@/lib/mapasMestre";
import { useExibicao, useIlustracoes } from "@/lib/ilustracoes";
import { CamadaIlustracao } from "@/components/tabuleiro/CamadaIlustracao";
import { ListaIlustracoes, OpcoesDeExibicao, previaDe, useOpcoesExibicao } from "@/components/mestre/ListaIlustracoes";
import type { Exibicao } from "@/lib/ilustracoes";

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
  const mapasMestre = useCenasMestre(mesa?.id);
  const [numerado, setNumerado] = useState(true);
  const il = useIlustracoes(mesa?.id);
  const exib = useExibicao(mesa?.id);
  const opExib = useOpcoesExibicao();
  const [atalhoIlu, setAtalhoIlu] = useState(false);
  // o mestre pode espiar o mapa por baixo sem encerrar para os jogadores
  const [espiando, setEspiando] = useState(false);
  const [previa, setPrevia] = useState<Exibicao | null>(null);
  useEffect(() => setEspiando(false), [exib.atual?.iniciada_em]);

  // abre a cena ativa (ou a primeira) ao chegar
  useEffect(() => {
    if (aberta && dados.cenas.some((c) => c.id === aberta)) return;
    setAberta(dados.ativa?.id ?? dados.cenas[0]?.id ?? null);
  }, [dados.cenas, dados.ativa, aberta]);

  const cena = dados.cenas.find((c) => c.id === aberta);
  const doMestre = cena ? mapasMestre.porCena.get(cena.id) : undefined;
  const temNumerado = !!doMestre?.mapa_mestre_caminho;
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
              mestre={mapasMestre}
              mesaId={mesa?.id}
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
            <div className="relative ml-auto">
              <button
                onClick={() => setAtalhoIlu(!atalhoIlu)}
                aria-expanded={atalhoIlu}
                className={`rounded-sm border px-3 py-1.5 text-sm ${exib.atual ? "border-sangue-vivo/70 text-nevoa" : "border-ouro/30 text-ouro-claro hover:bg-ouro/10"}`}
              >
                {exib.atual ? "● Ilustração na tela" : "Mostrar ilustração"}
              </button>
              {atalhoIlu && (
                <div className="painel absolute right-0 top-full z-40 mt-1 grid max-h-[70dvh] w-[min(92vw,26rem)] gap-3 overflow-y-auto p-3 shadow-2xl" role="dialog" aria-label="Mostrar ilustração">
                  {exib.atual && (
                    <button onClick={exib.encerrar} className="botao-ouro w-full py-1.5">
                      Encerrar e voltar ao mapa
                    </button>
                  )}
                  <OpcoesDeExibicao op={opExib} />
                  <ListaIlustracoes
                    il={il}
                    exib={exib}
                    op={opExib}
                    compacta
                    onPrevia={(i) => {
                      setPrevia(previaDe(i, opExib));
                      setAtalhoIlu(false);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
          {doMestre && (doMestre.legenda || doMestre.sessao || doMestre.secreta) && (
            <details className="rounded-sm border border-ouro/20 bg-noite-2/60 px-3 py-1.5 text-sm text-nevoa/80">
              <summary className="cursor-pointer text-ouro-claro">
                Legenda do mestre
                {doMestre.sessao ? <span className="text-nevoa/55"> · sessão {doMestre.sessao}</span> : null}
                {doMestre.secreta ? <span className="text-pv-vivo"> · reservado (não mostrar ainda)</span> : null}
              </summary>
              {doMestre.legenda && <p className="mt-1 whitespace-pre-line">{doMestre.legenda}</p>}
            </details>
          )}

          {cena ? (
            <Tabuleiro
              cena={cena}
              mapaMestre={temNumerado && numerado ? { leve: doMestre!.mapa_mestre_leve_caminho, boa: doMestre!.mapa_mestre_caminho } : null}
              cobertura={
                <CamadaIlustracao
                  exibicao={previa ?? (espiando ? null : exib.atual)}
                  rodape={
                    previa ? (
                      <span className="flex items-center gap-3">
                        <span className="text-sm italic text-nevoa/70">Prévia: só você está vendo</span>
                        <button onClick={() => setPrevia(null)} className="botao-ouro px-3 py-1 text-sm">
                          Fechar prévia
                        </button>
                      </span>
                    ) : (
                    <span className="flex gap-2">
                      <button onClick={() => setEspiando(true)} className="rounded-sm border border-ouro/40 bg-noite/80 px-3 py-1 text-sm text-nevoa">
                        Ver o mapa (só eu)
                      </button>
                      <button onClick={exib.encerrar} className="botao-ouro px-3 py-1 text-sm">
                        Encerrar para todos
                      </button>
                    </span>
                    )
                  }
                />
              }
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
                exib.atual && espiando ? (
                  <p className="pointer-events-auto rounded-sm border border-sangue-vivo/60 bg-noite/95 px-3 py-1.5 text-nevoa shadow-lg">
                    Os jogadores estão vendo “{exib.atual.nome ?? "a ilustração"}”.{" "}
                    <button onClick={() => setEspiando(false)} className="text-ouro-claro underline underline-offset-2">
                      Ver também
                    </button>{" "}
                    <button onClick={exib.encerrar} className="text-ouro-claro underline underline-offset-2">
                      Encerrar
                    </button>
                  </p>
                ) : somEscolhido ? (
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
                  {temNumerado && (
                    <BotaoMapa
                      rotulo={numerado ? "Ver o mapa limpo (como os jogadores)" : "Ver o mapa numerado (só você)"}
                      ativo={numerado}
                      onClick={() => setNumerado(!numerado)}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                        <circle cx="12" cy="12" r="8" />
                        <path d="M10.5 9.5 12 8v8" />
                      </svg>
                    </BotaoMapa>
                  )}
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
          ) : exib.atual || previa ? (
            <div className="relative h-[60dvh] overflow-hidden rounded-sm border border-ouro/25 bg-[#07090d]">
              <CamadaIlustracao
                exibicao={previa ?? exib.atual}
                rodape={
                  <button onClick={() => (previa ? setPrevia(null) : exib.encerrar())} className="botao-ouro px-3 py-1 text-sm">
                    {previa ? "Fechar prévia" : "Encerrar para todos"}
                  </button>
                }
              />
            </div>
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
