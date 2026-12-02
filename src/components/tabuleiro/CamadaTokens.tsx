"use client";

import type Konva from "konva";
import { useEffect, useRef, useState } from "react";
import { Arc, Circle, Ellipse, Group, Image as KImage, Layer, Line, Rect, Text } from "react-konva";
import type { Cena } from "@/lib/cenas";
import { useUrlArquivo } from "@/lib/quadro";
import { fichaAtiva } from "@/lib/regras";
import { corFaccao, type Arrasto, type Token } from "@/lib/tokens";
import type { Ficha, Personagem } from "@/lib/tipos";

export interface PropsCamadaTokens {
  cena: Cena;
  tokens: Token[];
  k: number;
  arrasto: Arrasto;
  /** Personagens com status visíveis para quem está olhando (o banco já filtra). */
  personagens: Personagem[];
  fichas: Ficha[];
  podeMover: (t: Token) => boolean;
  selecionado?: string | null;
  destacado?: string | null;
  /** Quadrado bloqueado para este token? (o mestre passa undefined e move livre) */
  bloqueado?: (t: Token, coluna: number, linha: number) => boolean;
  onBloqueado?: (t: Token) => void;
  /** Tokens de participantes derrotados no combate. */
  derrotados?: Set<string>;
  onSelecionar?: (t: Token) => void;
  onMover: (t: Token, coluna: number, linha: number) => void;
  onArrastar?: (t: Token, x: number, y: number, fim?: boolean) => void;
  /** Defesa e deslocamento do personagem do token (null = não mostrar para quem olha). */
  resumo?: (personagemId: string) => { defesa: number; deslocamento: string; alterado?: boolean } | null;
  /** O mestre vê a âncora no token; os jogadores, um ícone neutro. */
  iconeMestre?: boolean;
  /** PV de tokens ligados ao bestiário (só o mestre recebe). */
  pvAmeaca?: (tokenId: string) => { atual: number; max: number } | null;
}

/** Camada dos tokens: imagem de corpo inteiro em pé sobre a base colorida pela facção. */
export function CamadaTokens(p: PropsCamadaTokens) {
  const s = p.cena.grade_tamanho;
  const larg = p.cena.mapa_largura ?? 0;
  const alt = p.cena.mapa_altura ?? 0;
  const porId = new Map(p.personagens.map((x) => [x.id, x]));
  return (
    <Layer>
      {p.tokens.map((t) => {
        const pers = t.personagem_id ? porId.get(t.personagem_id) : undefined;
        return (
          <NoToken
            key={t.id}
            t={t}
            s={s}
            gx={p.cena.grade_x}
            gy={p.cena.grade_y}
            limites={{ larg, alt }}
            k={p.k}
            remoto={p.arrasto[t.id]}
            personagem={pers}
            ficha={pers ? fichaAtiva(pers, p.fichas) : undefined}
            movel={p.podeMover(t)}
            selecionado={p.selecionado === t.id}
            destacado={p.destacado === t.id}
            derrotado={!!p.derrotados?.has(t.id)}
            escala={p.cena.escala_figuras ?? 1}
            bloqueado={p.bloqueado}
            onBloqueado={p.onBloqueado}
            onSelecionar={p.onSelecionar}
            onMover={p.onMover}
            onArrastar={p.onArrastar}
            resumo={pers && p.resumo ? p.resumo(pers.id) : null}
            iconeMestre={!!p.iconeMestre}
            pvAmeaca={!pers && p.pvAmeaca ? p.pvAmeaca(t.id) : null}
          />
        );
      })}
    </Layer>
  );
}

/** Altura (m) que corresponde ao tamanho padrão de uma figura de 1 quadrado. */
export const ALTURA_PADRAO = 1.8;

function NoToken({
  escala = 1,
  derrotado,
  bloqueado,
  onBloqueado,
  t,
  s,
  gx,
  gy,
  limites,
  k,
  remoto,
  personagem,
  ficha,
  movel,
  selecionado,
  destacado,
  onSelecionar,
  onMover,
  onArrastar,
  resumo,
  iconeMestre = false,
  pvAmeaca,
}: {
  pvAmeaca?: { atual: number; max: number } | null;
  resumo?: { defesa: number; deslocamento: string; alterado?: boolean } | null;
  iconeMestre?: boolean;
  escala?: number;
  derrotado?: boolean;
  bloqueado?: (t: Token, coluna: number, linha: number) => boolean;
  onBloqueado?: (t: Token) => void;
  t: Token;
  s: number;
  gx: number;
  gy: number;
  limites: { larg: number; alt: number };
  k: number;
  remoto?: { x: number; y: number };
  personagem?: Personagem;
  ficha?: Ficha;
  movel: boolean;
  selecionado: boolean;
  destacado: boolean;
  onSelecionar?: (t: Token) => void;
  onMover: (t: Token, coluna: number, linha: number) => void;
  onArrastar?: (t: Token, x: number, y: number, fim?: boolean) => void;
}) {
  const lado = t.tamanho * s;
  const cor = corFaccao(t.faccao);
  const grupo = useRef<Konva.Group>(null);
  const [arrastando, setArrastando] = useState(false);
  const imagem = useImagem(t.imagem_caminho);
  const retrato = useImagem(t.imagem_caminho ? null : personagem?.foto_caminho);

  const xBanco = gx + t.coluna * s;
  const yBanco = gy + t.linha * s;
  // enquanto outra pessoa arrasta, mostra onde está a mão dela
  const x = !arrastando && remoto ? remoto.x : xBanco;
  const y = !arrastando && remoto ? remoto.y : yBanco;

  // a posição gravada mudou (ou a grade foi realinhada): reposiciona
  useEffect(() => {
    if (!arrastando) grupo.current?.position({ x, y });
  }, [x, y, arrastando]);

  const encaixar = (px: number, py: number) => {
    const maxC = Math.floor((limites.larg - gx) / s) - t.tamanho;
    const maxL = Math.floor((limites.alt - gy) / s) - t.tamanho;
    const minC = Math.ceil(-gx / s);
    const minL = Math.ceil(-gy / s);
    const c = Math.round((px - gx) / s);
    const l = Math.round((py - gy) / s);
    return {
      c: limites.larg ? Math.max(minC, Math.min(maxC, c)) : c,
      l: limites.alt ? Math.max(minL, Math.min(maxL, l)) : l,
    };
  };

  // tamanhos de tela (não crescem com o zoom)
  const px = (n: number) => n / k;
  const fonte = Math.max(px(11), Math.min(px(15), lado * 0.2));

  // corpo inteiro: largura do espaço, em pé na base, pode passar do quadrado para cima
  let figura: React.ReactNode = null;
  let topo = 0;
  if (imagem) {
    const prop = imagem.height / imagem.width;
    let w: number;
    let h: number;
    if (t.altura_m) {
      // altura real: 1,80 m ≈ 1,9 quadrado (o padrão do mapa); a largura sai da imagem
      h = s * 1.9 * (t.altura_m / ALTURA_PADRAO) * escala;
      w = h / prop;
    } else {
      w = lado * 0.96;
      h = w * prop;
      if (h > lado * 2.1) {
        h = lado * 2.1;
        w = h / prop;
      }
      w *= escala;
      h *= escala;
    }
    topo = lado * 0.92 - h;
    figura = (
      <KImage
        image={imagem}
        x={(lado - w) / 2}
        y={topo}
        width={w}
        height={h}
        shadowColor={cor}
        shadowBlur={px(destacado ? 14 : 7)}
        shadowOpacity={0.95}
        shadowForStrokeEnabled={false}
        perfectDrawEnabled={false}
      />
    );
  } else {
    // sem imagem: placa com o retrato do personagem ou as iniciais
    const m = lado * 0.1;
    const q = lado - 2 * m;
    topo = m;
    const crop = retrato ? recorteQuadrado(retrato) : undefined;
    figura = (
      <Group>
        <Rect x={m} y={m} width={q} height={q} cornerRadius={q * 0.12} fill="#1b1a20" stroke={cor} strokeWidth={px(2.5)} />
        {retrato ? (
          <Group clipFunc={(ctx) => ctx.roundRect?.(m + px(2), m + px(2), q - px(4), q - px(4), q * 0.1) ?? ctx.rect(m, m, q, q)}>
            <KImage image={retrato} x={m} y={m} width={q} height={q} crop={crop} perfectDrawEnabled={false} />
          </Group>
        ) : (
          <Text
            x={m}
            y={m}
            width={q}
            height={q}
            text={iniciais(t.nome)}
            align="center"
            verticalAlign="middle"
            fontFamily={fonteDe("titulo")}
            fontSize={q * 0.38}
            fill={cor}
          />
        )}
      </Group>
    );
  }

  // longe demais: só a figura (nome e barras virariam borrão em cima de tudo)
  const telaPx = lado * k;
  const barras =
    telaPx < 18
      ? null
      : personagem && ficha
        ? montarBarras(personagem, ficha)
        : pvAmeaca && pvAmeaca.max > 0
          ? [{ id: "pv", cor: "#d8262f", frac: Math.max(0, Math.min(1, pvAmeaca.atual / pvAmeaca.max)) }]
          : null;
  const comNome = telaPx >= 30 || selecionado || destacado;
  // plaqueta sob os pés: nome e, embaixo dele, as barras (a cabeça fica livre)
  const nomeExibido = derrotado ? `${t.nome} (derrotado)` : t.nome;
  const larguraNome = medirTexto(nomeExibido, fonte);
  const textoResumo = resumo && barras ? `DEF ${resumo.defesa} · ${resumo.deslocamento}` : null;
  const fonteResumo = fonte * 0.78;
  const larguraResumo = textoResumo ? medirTexto(textoResumo, fonteResumo) : 0;
  const larguraPlaca = Math.max(larguraNome + px(12), barras ? px(64) : 0, larguraResumo + px(12));
  const alturaBarra = px(3.5);
  const alturaBarras = barras ? barras.length * (alturaBarra + px(2)) + px(2) : 0;
  const alturaPlaca = fonte + px(6) + alturaBarras + (textoResumo ? fonteResumo + px(3) : 0);

  return (
    <Group
      ref={grupo}
      x={x}
      y={y}
      opacity={t.oculto ? 0.55 : derrotado ? 0.6 : 1}
      draggable={movel}
      onMouseEnter={(e) => movel && (e.target.getStage()!.container().style.cursor = "grab")}
      onMouseLeave={(e) => (e.target.getStage()!.container().style.cursor = "")}
      onClick={() => onSelecionar?.(t)}
      onTap={() => onSelecionar?.(t)}
      onDragStart={(e) => {
        e.cancelBubble = true;
        setArrastando(true);
        grupo.current?.moveToTop();
      }}
      onDragMove={(e) => {
        e.cancelBubble = true;
        onArrastar?.(t, e.target.x(), e.target.y());
      }}
      onDragEnd={(e) => {
        e.cancelBubble = true;
        const { c, l } = encaixar(e.target.x(), e.target.y());
        if (bloqueado?.(t, c, l)) {
          // volta para onde estava
          e.target.position({ x: xBanco, y: yBanco });
          onArrastar?.(t, xBanco, yBanco, true);
          setArrastando(false);
          onBloqueado?.(t);
          return;
        }
        const nx = gx + c * s;
        const ny = gy + l * s;
        e.target.position({ x: nx, y: ny });
        onArrastar?.(t, nx, ny, true);
        setArrastando(false);
        onMover(t, c, l);
      }}
    >
      {/* área que pega o clique/toque: o espaço no chão e o corpo inteiro */}
      <Rect y={Math.min(0, topo)} width={lado} height={lado - Math.min(0, topo)} fill="rgba(0,0,0,0.001)" />
      {(selecionado || arrastando) && (
        <Rect width={lado} height={lado} stroke="#e2c277" strokeWidth={px(2)} dash={[px(6), px(4)]} fill="rgba(226,194,119,0.12)" />
      )}
      {destacado && (
        <>
          <Ellipse x={lado / 2} y={lado * 0.88} radiusX={lado * 0.62} radiusY={lado * 0.22} stroke="#e2c277" strokeWidth={px(2)} opacity={0.5} />
          <Ellipse x={lado / 2} y={lado * 0.88} radiusX={lado * 0.52} radiusY={lado * 0.17} stroke="#f4d98c" strokeWidth={px(4)} shadowColor="#e2c277" shadowBlur={px(12)} />
        </>
      )}
      <Ellipse
        x={lado / 2}
        y={lado * 0.88}
        radiusX={lado * 0.42}
        radiusY={lado * 0.13}
        fill={cor}
        opacity={0.35}
        stroke={cor}
        strokeWidth={px(2)}
      />
      {figura}
      {derrotado && (
        <Group listening={false}>
          <Line points={[lado * 0.2, lado * 0.7, lado * 0.8, lado * 0.98]} stroke="#e0414b" strokeWidth={px(4)} lineCap="round" />
          <Line points={[lado * 0.8, lado * 0.7, lado * 0.2, lado * 0.98]} stroke="#e0414b" strokeWidth={px(4)} lineCap="round" />
        </Group>
      )}
      {t.oculto && <Rect width={lado} height={lado} stroke="#e8e2d4" strokeWidth={px(1.5)} dash={[px(3), px(3)]} listening={false} />}

      {comNome && (
        <Group x={lado / 2} y={lado * 0.97} listening={false}>
          <Rect
            x={-larguraPlaca / 2}
            width={larguraPlaca}
            height={alturaPlaca}
            cornerRadius={px(3)}
            fill="rgba(13,12,16,0.86)"
            stroke={cor}
            strokeWidth={px(1)}
          />
          <Text x={-larguraNome / 2} y={px(3)} text={nomeExibido} fontSize={fonte} fontFamily={fonteDe("corpo")} fill="#f1e9d6" />
          {barras?.map((b, i) => {
            const w = larguraPlaca - px(10);
            return (
              <Group key={b.id} x={-w / 2} y={fonte + px(6) + i * (alturaBarra + px(2))}>
                <Rect width={w} height={alturaBarra} fill="rgba(255,255,255,0.12)" cornerRadius={alturaBarra / 2} />
                <Rect width={w * b.frac} height={alturaBarra} fill={b.cor} cornerRadius={alturaBarra / 2} />
              </Group>
            );
          })}
          {textoResumo && (
            <Text
              x={-larguraResumo / 2}
              y={fonte + px(6) + alturaBarras}
              text={textoResumo}
              fontSize={fonteResumo}
              fontFamily={fonteDe("corpo")}
              fill={resumo?.alterado ? "#f08a8f" : "#d9cfb6"}
            />
          )}
          {personagem?.ancora_ativa && (
            <Group x={-larguraPlaca / 2 - px(10)} y={alturaPlaca / 2}>
              <Circle radius={px(9)} fill="#1a2440" stroke="#e2c277" strokeWidth={px(1.5)} />
              {iconeMestre ? (
                <Text text="⚓" fontSize={px(11)} x={-px(6)} y={-px(6.5)} width={px(12)} align="center" fill="#e2c277" />
              ) : (
                <>
                  <Circle radius={px(5)} stroke="#e2c277" strokeWidth={px(1.2)} />
                  <Arc innerRadius={0} outerRadius={px(5)} angle={180} rotation={90} fill="#e2c277" />
                </>
              )}
            </Group>
          )}
        </Group>
      )}
    </Group>
  );
}

function montarBarras(p: Personagem, f: Ficha) {
  const frac = (a: number, m: number) => (m > 0 ? Math.max(0, Math.min(1, a / m)) : 0);
  const pvMax = f.pv_max + 0;
  const l = [{ id: "pv", cor: "#d8262f", frac: frac(p.pv_atual + (p.pv_temp ?? 0), pvMax) }];
  if (p.usa_determinacao && f.pd_max) l.push({ id: "pd", cor: "#9c6ade", frac: frac(p.pd_atual ?? 0, f.pd_max) });
  else l.push({ id: "san", cor: "#4b7be5", frac: frac(p.san_atual, f.san_max) });
  if (!p.usa_determinacao) l.push({ id: "pe", cor: "#e0a92e", frac: frac(p.pe_atual, f.pe_max) });
  return l;
}

function iniciais(nome: string) {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

const fontes: Record<string, string> = {};
/** As fontes do site (nomes gerados pelo next/font), para o canvas usar as mesmas. */
function fonteDe(tipo: "titulo" | "corpo") {
  if (fontes[tipo]) return fontes[tipo];
  if (typeof document === "undefined") return "Georgia, serif";
  let f = getComputedStyle(document.body).fontFamily;
  if (tipo === "titulo") {
    const el = document.querySelector(".titulo");
    if (el) f = getComputedStyle(el).fontFamily;
  }
  return (fontes[tipo] = f || "Georgia, serif");
}

let ctxMedida: CanvasRenderingContext2D | null = null;
function medirTexto(texto: string, fonte: number) {
  if (typeof document === "undefined") return texto.length * fonte * 0.5;
  ctxMedida ??= document.createElement("canvas").getContext("2d");
  if (!ctxMedida) return texto.length * fonte * 0.5;
  ctxMedida.font = `${fonte}px ${fonteDe("corpo")}`;
  return ctxMedida.measureText(texto).width;
}

function recorteQuadrado(img: HTMLImageElement) {
  const l = Math.min(img.width, img.height);
  return { x: (img.width - l) / 2, y: Math.max(0, (img.height - l) / 4), width: l, height: l };
}

/** Carrega uma imagem do Storage (cache de URL assinada compartilhado). */
function useImagem(caminho: string | null | undefined) {
  const url = useUrlArquivo(caminho ?? null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) {
      setImg(null);
      return;
    }
    let vivo = true;
    const i = new window.Image();
    i.crossOrigin = "anonymous";
    i.onload = () => vivo && setImg(i);
    i.src = url;
    return () => {
      vivo = false;
    };
  }, [url]);
  return caminho ? img : null;
}
