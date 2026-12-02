"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Sigilo } from "@/components/Sigilo";
import { useCenas } from "@/lib/cenas";
import { useExibicao } from "@/lib/ilustracoes";
import { CamadaIlustracao } from "./CamadaIlustracao";
import { tokenDaVez, tokensDerrotados, useVez } from "@/lib/combate";
import type { DadosMesa } from "@/lib/useMesa";
import { useEstatisticas } from "@/lib/estatisticas";
import type { FichaDetalhes } from "@/lib/tipos";
import { LateralJogador, type AlcanceEscolhido } from "./LateralJogador";
import { useNevoa } from "@/lib/nevoa";
import { corDe, useSinais } from "@/lib/sinais";
import { BotaoMapa, FaixaVez, IconeRegua } from "./BotaoMapa";
import { useFerramentaRegua } from "./regua";
import { useTokens } from "@/lib/tokens";
import type { Ficha, Personagem } from "@/lib/tipos";

const Tabuleiro = dynamic(() => import("@/components/tabuleiro/Tabuleiro").then((m) => m.Tabuleiro), {
  ssr: false,
  loading: () => <div className="grid h-[60dvh] place-items-center italic text-tinta-suave">Abrindo o tabuleiro…</div>,
});

/** Aba "Mesa" do jogador: a cena que o mestre pôs na mesa. */
export function MesaJogador({
  mesaId,
  meuPersonagem,
  personagens,
  fichas,
  eu: euPersonagem,
  dados,
}: {
  mesaId: string;
  meuPersonagem: string | null;
  eu?: Personagem;
  dados?: DadosMesa;
  /** Só o próprio personagem chega completo (o banco filtra). */
  personagens: Personagem[];
  fichas: Ficha[];
}) {
  const { ativa } = useCenas(mesaId);
  const exib = useExibicao(mesaId);
  const est = useEstatisticas(mesaId, fichas, (dados?.detalhes.linhas ?? []) as FichaDetalhes[]);
  const dt = useTokens(mesaId, ativa?.id);
  const [foco, setFoco] = useState<{ x: number; y: number; n: number; largura?: number } | null>(null);
  const nevoa = useNevoa(ativa, false);
  // na névoa, só os agentes continuam aparecendo
  const { coberto } = nevoa;
  const visiveis = useMemo(() => {
    if (!ativa || !nevoa.ativa) return dt.tokens;
    const s = ativa.grade_tamanho;
    return dt.tokens.filter(
      (t) =>
        t.faccao === "agente" ||
        t.personagem_id === meuPersonagem ||
        !coberto(ativa.grade_x + (t.coluna + t.tamanho / 2) * s, ativa.grade_y + (t.linha + t.tamanho / 2) * s),
    );
  }, [dt.tokens, ativa, nevoa.ativa, coberto, meuPersonagem]);
  const eu = useMemo(() => {
    const p = personagens.find((x) => x.id === meuPersonagem);
    return { id: meuPersonagem ?? "jogador", nome: p?.nome.split(" ")[0] ?? "Jogador", cor: corDe(meuPersonagem, false) };
  }, [personagens, meuPersonagem]);
  const sinais = useSinais(mesaId, ativa?.id, eu);
  const [comRegua, setComRegua] = useState(false);
  const regua = useFerramentaRegua(ativa, comRegua, eu, sinais.transmitirRegua);
  const { combate, vez, derrotados } = useVez(mesaId);
  const [alcance, setAlcance] = useState<AlcanceEscolhido | null>(null);
  const [lateralAberta, setLateralAberta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const avisar = (t: string) => {
    setAviso(t);
    setTimeout(() => setAviso((a) => (a === t ? null : a)), 2200);
  };
  const tokenVez = tokenDaVez(vez, visiveis);
  const meu = dt.tokens.find((t) => meuPersonagem && t.personagem_id === meuPersonagem);
  if (!ativa) {
    // sem mapa aberto, a ilustração ocupa o lugar dele
    if (exib.atual)
      return (
        <section className="relative h-[70dvh] overflow-hidden rounded-sm border border-ouro/25 bg-[#07090d]">
          <CamadaIlustracao exibicao={exib.atual} />
        </section>
      );
    return (
      <section className="folha relative overflow-hidden px-4 py-10 text-center">
        <Sigilo tamanho={150} className="pointer-events-none absolute -right-8 -top-8 text-ouro-escuro/15" />
        <h1 className="titulo text-2xl text-marinho">Mesa</h1>
        <p className="mt-1 text-tinta-suave">O mestre ainda não abriu uma cena. Quando abrir, o mapa aparece aqui.</p>
      </section>
    );
  }
  const focar = (t: { coluna: number; linha: number; tamanho: number }) => {
    const s = ativa.grade_tamanho;
    setFoco({ x: ativa.grade_x + (t.coluna + t.tamanho / 2) * s, y: ativa.grade_y + (t.linha + t.tamanho / 2) * s, n: (foco?.n ?? 0) + 1 });
  };

  const derrotadosIds = tokensDerrotados(derrotados, visiveis);
  const alcances =
    alcance && meu
      ? [
          {
            coluna: meu.coluna,
            linha: meu.linha,
            tamanho: meu.tamanho,
            quadrados: Math.max(1, Math.round(alcance.metros / (ativa.metros_por_quadrado || 1.5))),
            cor: "#e2c277",
            rotulo: alcance.rotulo,
          },
        ]
      : [];
  const lateral =
    euPersonagem && dados ? (
      <LateralJogador
        mesaId={mesaId}
        eu={euPersonagem}
        dados={dados}
        alcance={alcance}
        onAlcance={(a) => {
          setAlcance(a);
          // no celular, fecha o painel para mostrar a área no mapa
          if (a) setLateralAberta(false);
          if (a && meu) {
            const sq = ativa.grade_tamanho;
            const n = Math.max(1, Math.round(a.metros / (ativa.metros_por_quadrado || 1.5)));
            setFoco({
              x: ativa.grade_x + (meu.coluna + meu.tamanho / 2) * sq,
              y: ativa.grade_y + (meu.linha + meu.tamanho / 2) * sq,
              n: (foco?.n ?? 0) + 1,
              largura: (meu.tamanho + 2 * n + 1) * sq,
            });
          }
        }}
      />
    ) : null;

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h1 className="titulo pincelada text-xl text-marinho">{ativa.nome}</h1>
          <p className="text-sm text-tinta-suave">Segure parado no mapa para marcar um ponto para todos.</p>
        </div>
        <Tabuleiro
          cena={ativa}
          cobertura={<CamadaIlustracao exibicao={exib.atual} />}
          foco={foco}
          ferramenta={regua.ferramenta}
          pings={sinais.pings}
          sons={sinais.sons}
          reguas={regua.minha ? [...sinais.reguas, regua.minha] : sinais.reguas}
          onPing={sinais.pingar}
          faixa={
            aviso ? (
              <p className="rounded-sm border border-pv-vivo/60 bg-noite/95 px-3 py-1.5 text-nevoa shadow-lg" role="status">
                {aviso}
              </p>
            ) : combate && vez ? (
              <FaixaVez
                rodada={combate.rodada}
                nome={vez.nome}
                minhaVez={!!meuPersonagem && vez.personagem_id === meuPersonagem}
                onVer={tokenVez ? () => focar(tokenVez) : undefined}
              />
            ) : null
          }
          extras={
            <>
              <BotaoMapa rotulo={comRegua ? "Guardar a régua" : "Régua"} ativo={comRegua} onClick={() => setComRegua(!comRegua)}>
                <IconeRegua />
              </BotaoMapa>
              {meu && <BotaoFoco onClick={() => focar(meu)} />}
              {lateral && (
                <span className="lg:hidden">
                  <BotaoMapa rotulo="Minha ficha (status, alcance e dados)" onClick={() => setLateralAberta(true)}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                      <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5" />
                    </svg>
                  </BotaoMapa>
                </span>
              )}
              {alcance && (
                <BotaoMapa rotulo="Esconder o alcance" ativo onClick={() => setAlcance(null)}>
                  ⨯
                </BotaoMapa>
              )}
            </>
          }
          versaoJogador={nevoa.ativa}
          areaVisivel={nevoa.ativa ? nevoa.areaRevelada : null}
          nevoa={nevoa.canvas && nevoa.ativa ? { canvas: nevoa.canvas, versao: nevoa.versao, opacidade: 1 } : null}
          alcances={alcances}
          tokens={{
            tokens: visiveis,
            arrasto: dt.arrasto,
            personagens,
            fichas,
            podeMover: (t) => !comRegua && !!meuPersonagem && t.personagem_id === meuPersonagem,
            destacado: tokenVez?.id ?? null,
            derrotados: derrotadosIds,
            resumo: (id) => {
              // só o próprio agente: a ficha dos outros não chega ao jogador
              const p = id === meuPersonagem ? personagens.find((x) => x.id === id) : undefined;
              const e = p ? est.de(p) : null;
              return e ? { defesa: e.defesa.total, deslocamento: e.deslocamento.texto, alterado: !!(e.defesa.penalidade || e.deslocamento.condicao) } : null;
            },
          bloqueado: (t, c, l) => {
            const b = ativa.bloqueios ?? [];
            if (!b.length) return false;
            for (let dx = 0; dx < t.tamanho; dx++) for (let dy = 0; dy < t.tamanho; dy++) if (b.includes(`${c + dx}:${l + dy}`)) return true;
            return false;
          },
          onBloqueado: () => avisar("Não dá para parar aí: o caminho está bloqueado."),
            onMover: dt.mover,
            onArrastar: dt.transmitirArrasto,
          }}
          altura="max(320px, calc(100dvh - 232px))"
        />
      </div>
      {lateral && (
        <aside className="hidden max-h-[calc(100dvh-7rem)] overflow-y-auto lg:sticky lg:top-24 lg:block" aria-label="Minha ficha">
          {lateral}
        </aside>
      )}
      {lateral && lateralAberta && (
        <div className="fixed inset-0 z-50 grid items-end bg-black/50 lg:hidden" onClick={() => setLateralAberta(false)}>
          <div
            className="max-h-[85dvh] overflow-y-auto rounded-t-md bg-[#141218] p-3 pb-8"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Minha ficha"
          >
            <div className="mb-2 flex justify-between">
              <span className="titulo text-ouro-claro">Minha ficha</span>
              <button onClick={() => setLateralAberta(false)} className="text-sm text-nevoa/70 underline underline-offset-2">
                Voltar ao mapa
              </button>
            </div>
            {lateral}
          </div>
        </div>
      )}
    </div>
  );
}

function BotaoFoco({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Ir para o meu agente"
      title="Ir para o meu agente"
      className="grid h-10 w-10 place-items-center rounded-sm border border-ouro/35 bg-noite/90 text-ouro-claro shadow-lg hover:bg-noite-3"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <circle cx="12" cy="12" r="7" />
        <circle cx="12" cy="12" r="2" fill="currentColor" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    </button>
  );
}
