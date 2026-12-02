"use client";

import { useEffect, useRef, useState } from "react";
import type { Exibicao } from "@/lib/ilustracoes";
import { useUrlArquivo } from "@/lib/quadro";

/**
 * Cada transição tem duas etapas:
 *  1. passagem: acontece por cima do que estiver na tela (mapa ou fundo vazio);
 *  2. revelação: a imagem aparece, só depois de a passagem acabar e a imagem carregar.
 * O efeito escolhido pelo mestre sempre acontece (é parte da cena, não enfeite da interface).
 */
const PASSAGEM: Record<Exibicao["transicao"], number> = { esmaecer: 1100, zoom: 900, cortina: 1000, corte: 0 };
const REVELACAO: Record<Exibicao["transicao"], number> = { esmaecer: 1400, zoom: 2600, cortina: 1300, corte: 0 };
const SAIDA = 900;

/**
 * Ilustração mostrada pelo mestre por cima do mapa. O mapa continua montado embaixo,
 * sem mudar nada: quando a exibição acaba, a camada some e a mesa volta como estava.
 */
export function CamadaIlustracao({ exibicao, rodape }: { exibicao: Exibicao | null; rodape?: React.ReactNode }) {
  // a exibição que está na tela (continua durante a saída, mesmo depois de o mestre encerrar)
  const [mostrada, setMostrada] = useState<Exibicao | null>(exibicao);
  const [saindo, setSaindo] = useState(false);
  const chave = exibicao ? `${exibicao.imagem_caminho}|${exibicao.iniciada_em}` : null;
  const chaveMostrada = mostrada ? `${mostrada.imagem_caminho}|${mostrada.iniciada_em}` : null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (chave === chaveMostrada) {
      setSaindo(false);
      return;
    }
    if (!exibicao) {
      // encerrou: esmaece e desmonta
      setSaindo(true);
      timer.current = setTimeout(() => {
        setMostrada(null);
        setSaindo(false);
      }, SAIDA);
      return;
    }
    setSaindo(false);
    setMostrada(exibicao);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  if (!mostrada) return null;
  return <Quadro key={chaveMostrada!} e={mostrada} saindo={saindo} rodape={rodape} />;
}

function Quadro({ e, saindo, rodape }: { e: Exibicao; saindo: boolean; rodape?: React.ReactNode }) {
  const url = useUrlArquivo(e.imagem_caminho);
  const [carregada, setCarregada] = useState(false);
  const [passou, setPassou] = useState(e.transicao === "corte");
  const img = useRef<HTMLImageElement>(null);
  const t = e.transicao;

  // a passagem começa na hora, mesmo com a imagem ainda chegando
  useEffect(() => {
    if (t === "corte") return;
    const id = setTimeout(() => setPassou(true), PASSAGEM[t]);
    return () => clearTimeout(id);
  }, [t]);

  // imagem que já estava no cache pode terminar antes do onLoad existir
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth) setCarregada(true);
  }, [url]);

  const revelar = passou && carregada;
  const estilo = {
    ["--passagem" as string]: `${PASSAGEM[t]}ms`,
    ["--revelacao" as string]: `${REVELACAO[t]}ms`,
    ["--saida" as string]: `${SAIDA}ms`,
  };

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col overflow-hidden ${saindo ? "ilu-saida" : ""} ${
        t === "corte" ? "bg-[#07090d]" : t === "cortina" ? "" : t === "zoom" ? "ilu-passagem-zoom" : "ilu-passagem-esmaecer"
      }`}
      style={estilo}
      data-animacao="sempre"
      role="img"
      aria-label={e.nome ?? "Ilustração mostrada pelo mestre"}
    >
      {/* cortina: dois panos fecham sobre o mapa e depois abrem mostrando a imagem */}
      {t === "cortina" && passou && <div className="absolute inset-0 bg-[#07090d]" />}

      <div className="relative min-h-0 flex-1">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={img}
            src={url}
            alt=""
            draggable={false}
            onLoad={() => setCarregada(true)}
            className={`absolute inset-0 h-full w-full select-none object-contain ${
              !revelar ? "opacity-0" : t === "zoom" ? "ilu-revela-zoom" : t === "esmaecer" ? "ilu-revela-esmaecer" : ""
            }`}
          />
        )}
        {passou && !carregada && <p className="absolute inset-0 grid place-items-center text-sm italic text-nevoa/50">Carregando a imagem…</p>}
      </div>

      {t === "cortina" && (
        <>
          <div className={`ilu-pano ilu-pano-esq ${revelar ? "ilu-pano-abre-esq" : "ilu-pano-fecha-esq"}`} aria-hidden />
          <div className={`ilu-pano ilu-pano-dir ${revelar ? "ilu-pano-abre-dir" : "ilu-pano-fecha-dir"}`} aria-hidden />
        </>
      )}

      {(e.nome || rodape) && (
        <div className="relative z-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-6 text-center">
          {e.nome && (
            <p className={`titulo text-lg tracking-wide text-ouro-claro drop-shadow sm:text-xl ${revelar ? "ilu-legenda" : "opacity-0"}`}>{e.nome}</p>
          )}
          {rodape}
        </div>
      )}
    </div>
  );
}
