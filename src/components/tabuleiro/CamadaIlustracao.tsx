"use client";

import { useEffect, useRef, useState } from "react";
import type { Exibicao } from "@/lib/ilustracoes";
import { useUrlArquivo } from "@/lib/quadro";

/** Tempo de entrada de cada transição, em ms (a saída é sempre um esmaecer curto). */
const ENTRADA: Record<Exibicao["transicao"], number> = { esmaecer: 2200, zoom: 2600, cortina: 1600, corte: 0 };
const SAIDA = 900;

/**
 * Ilustração mostrada pelo mestre por cima do mapa. O mapa continua montado embaixo,
 * sem mudar nada: quando a exibição acaba, a camada some e a mesa volta como estava.
 */
export function CamadaIlustracao({ exibicao, rodape }: { exibicao: Exibicao | null; rodape?: React.ReactNode }) {
  // a exibição que está na tela (continua durante a saída, mesmo depois de o mestre encerrar)
  const [mostrada, setMostrada] = useState<Exibicao | null>(exibicao);
  const [fase, setFase] = useState<"entrando" | "visivel" | "saindo">("entrando");
  const chave = exibicao ? `${exibicao.imagem_caminho}|${exibicao.iniciada_em}` : null;
  const chaveMostrada = mostrada ? `${mostrada.imagem_caminho}|${mostrada.iniciada_em}` : null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (chave === chaveMostrada) return;
    if (!exibicao) {
      // encerrou: esmaece e desmonta
      setFase("saindo");
      timer.current = setTimeout(() => setMostrada(null), SAIDA);
      return;
    }
    setMostrada(exibicao);
    setFase("entrando");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  if (!mostrada) return null;
  return <Quadro key={chaveMostrada!} e={mostrada} fase={fase} onPronta={() => setFase("visivel")} rodape={rodape} />;
}

function Quadro({ e, fase, onPronta, rodape }: { e: Exibicao; fase: "entrando" | "visivel" | "saindo"; onPronta: () => void; rodape?: React.ReactNode }) {
  const url = useUrlArquivo(e.imagem_caminho);
  const [carregada, setCarregada] = useState(false);
  const reduzido = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const transicao = reduzido && e.transicao !== "corte" ? "esmaecer" : e.transicao;
  const dur = reduzido ? 500 : ENTRADA[transicao];

  useEffect(() => {
    if (!carregada) return;
    const t = setTimeout(onPronta, dur);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carregada]);

  const classeImagem = !carregada
    ? "opacity-0"
    : transicao === "zoom" && !reduzido
      ? "ilustracao-zoom"
      : transicao === "cortina" && !reduzido
        ? "ilustracao-cortina"
        : transicao === "corte"
          ? ""
          : "ilustracao-esmaecer";

  return (
    <div
      className={`absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#07090d] ${fase === "saindo" ? "ilustracao-saindo" : transicao === "corte" ? "" : "ilustracao-veu"}`}
      style={{ ["--ilu-dur" as string]: `${dur}ms`, ["--ilu-saida" as string]: `${SAIDA}ms` }}
      role="img"
      aria-label={e.nome ?? "Ilustração mostrada pelo mestre"}
    >
      <div className="relative min-h-0 flex-1">
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt=""
            draggable={false}
            onLoad={() => setCarregada(true)}
            className={`absolute inset-0 h-full w-full select-none object-contain ${classeImagem}`}
          />
        )}
        {!carregada && <p className="absolute inset-0 grid place-items-center text-sm italic text-nevoa/50">Carregando a imagem…</p>}
      </div>
      {(e.nome || rodape) && (
        <div
          className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-6 text-center ${
            carregada ? "ilustracao-legenda" : "opacity-0"
          }`}
        >
          {e.nome && <p className="titulo text-lg tracking-wide text-ouro-claro drop-shadow sm:text-xl">{e.nome}</p>}
          {rodape}
        </div>
      )}
    </div>
  );
}
