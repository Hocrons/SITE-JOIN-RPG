/**
 * Ornamentos do tema "Pergaminho de Paratus". Todos originais e geométricos
 * (traço dourado, sem preenchimento), conforme a especificação do tema.
 * Não usar o emblema circular com estrela de oito pontas da campanha: é pista de lore.
 */

const OURO = "var(--c-destaque)";

/** Águia de Paratus: cabeça em losango voltada para a esquerda, corpo em escudo, asas em três divisas. */
export function Aguia({ largura = 120, className = "" }: { largura?: number; className?: string }) {
  const altura = (largura * 46) / 120;
  // divisas: cada uma 8 unidades mais longa que a de cima
  const asas = [36, 44, 52].map((L, i) => {
    const y = 20 + i * 7;
    return { L, y };
  });
  return (
    <svg width={largura} height={altura} viewBox="0 0 120 46" fill="none" stroke={OURO} strokeWidth={1.5} strokeLinejoin="miter" aria-hidden className={className}>
      {/* cabeça e bico */}
      <path d="M53 11 L58 4 L63 11 L58 18 Z" />
      <path d="M53 11 L48.5 12.6 L53 14" />
      {/* corpo em escudo */}
      <path d="M52 20 H68 V31 L60 40 L52 31 Z" />
      <path d="M60 22 V36" strokeWidth={0.8} />
      {/* asas: divisas em degrau */}
      {asas.map(({ L, y }) => (
        <g key={y}>
          <path d={`M68 ${y + 5} L${68 + L * 0.55} ${y - 1} L${68 + L} ${y + 5}`} />
          <path d={`M52 ${y + 5} L${52 - L * 0.55} ${y - 1} L${52 - L} ${y + 5}`} />
        </g>
      ))}
    </svg>
  );
}

/** Coroa de raios: arco de 60°, sete raios finos (o do meio maior) com um ponto na ponta. */
export function Coroa({ largura = 28, className = "", style }: { largura?: number; className?: string; style?: React.CSSProperties }) {
  const raios = [-3, -2, -1, 0, 1, 2, 3].map((k) => {
    const x = 14 + k * 3.4;
    const base = 17 - (9 - k * k) * 0.35;
    const alto = k === 0 ? 14 : 10;
    return { x, base, topo: base - alto };
  });
  return (
    <svg width={largura} height={(largura * 22) / 28} viewBox="0 -3 28 22" fill="none" aria-hidden className={className} style={style}>
      <path d="M3 18 Q14 11.4 25 18" stroke={OURO} strokeWidth={1.2} />
      {raios.map((r) => (
        <g key={r.x}>
          <path d={`M${r.x - 1} ${r.base} L${r.x} ${r.topo} L${r.x + 1} ${r.base} Z`} fill={OURO} />
          <circle cx={r.x} cy={r.topo - 1.6} r={1.5} fill={OURO} />
        </g>
      ))}
    </svg>
  );
}

/** Módulo do meandro quebrado (12×12): um "L" que dobra duas vezes para dentro e para no meio. */
const MODULO = "M0.5 11.5 H11.5 V0.5 H3.5 V8.5 H8.5 V4.5";

/** Faixa de meandro em SVG (para a moldura e o cabeçalho). altura = escala do módulo. */
export function Meandro({ altura = 12, opacidade = 1, className = "" }: { altura?: number; opacidade?: number; className?: string }) {
  const id = `meandro-${altura}`;
  return (
    <svg width="100%" height={altura} className={className} aria-hidden style={{ opacity: opacidade, display: "block" }}>
      <defs>
        <pattern id={id} width={altura * 4} height={altura} patternUnits="userSpaceOnUse">
          {[0, 1, 2, 3].map((k) => (
            <path
              key={k}
              d={MODULO}
              transform={`translate(${k * altura} 0) scale(${altura / 12})`}
              fill="none"
              stroke={OURO}
              strokeWidth={12 / altura}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <circle cx={altura * 4 - 1} cy={altura / 2} r={Math.max(0.8, altura / 12)} fill={OURO} />
        </pattern>
      </defs>
      <rect width="100%" height={altura} fill={`url(#${id})`} />
    </svg>
  );
}

/** Meandro como imagem de fundo CSS. vertical = módulo girado para as laterais da moldura. */
export function meandroCss(cor: string, opacidade: number, vertical = false) {
  const g = [0, 1, 2, 3].map((k) => `<path transform='translate(${k * 12} 0)' d='${MODULO}'/>`).join("");
  const conteudo = `<g fill='none' stroke='${cor}' stroke-opacity='${opacidade}' stroke-width='1'>${g}</g><circle cx='47' cy='6' r='1' fill='${cor}' fill-opacity='${opacidade}'/>`;
  const svg = vertical
    ? `<svg xmlns='http://www.w3.org/2000/svg' width='12' height='48'><g transform='rotate(90 6 6)'>${conteudo}</g></svg>`
    : `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='12'>${conteudo}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Selo de cera com borda serrilhada: insígnia de atributo. */
export function Selo({ valor, sigla, tamanho = 56, onClick, rotulo, pressionado }: {
  valor: number;
  sigla: string;
  tamanho?: number;
  onClick?: () => void;
  rotulo?: string;
  pressionado?: boolean;
}) {
  const dentes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const r1 = 27.5;
    const r2 = 31.5;
    const w = 0.13;
    const p = (r: number, ang: number) => `${32 + r * Math.cos(ang)},${32 + r * Math.sin(ang)}`;
    return `${p(r1, a - w)} ${p(r2, a)} ${p(r1, a + w)}`;
  });
  const conteudo = (
    <>
      <svg width={tamanho + 8} height={tamanho + 8} viewBox="0 0 64 64" aria-hidden className={`cinema-selo ${pressionado ? "cinema-selo-pressionado" : ""}`}>
        {dentes.map((pts) => (
          <polygon key={pts} points={pts} fill={OURO} />
        ))}
        <circle cx="32" cy="32" r="27" fill="var(--c-destaque2)" stroke={OURO} strokeWidth="2" />
        <circle cx="32" cy="32" r="23" fill="none" stroke={OURO} strokeWidth="1" />
        <text x="32" y="33" textAnchor="middle" dominantBaseline="central" fill="var(--c-texto-fundo)" style={{ font: "700 28px var(--f-numeros)" }}>
          {valor}
        </text>
      </svg>
      <span className="cinema-sigla">{sigla}</span>
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="cinema-selo-botao" aria-label={rotulo}>
      {conteudo}
    </button>
  ) : (
    <span className="cinema-selo-botao">{conteudo}</span>
  );
}

/** Divisor: linha dourada que se afina até sumir, com um losango no centro. */
export function Divisor({ className = "" }: { className?: string }) {
  return (
    <div className={`cinema-divisor ${className}`} aria-hidden>
      <span />
      <svg width="8" height="8" viewBox="0 0 8 8">
        <path d="M4 1 L7 4 L4 7 L1 4 Z" fill="none" stroke={OURO} strokeWidth="1" />
      </svg>
      <span />
    </div>
  );
}

/** Canto da moldura: quadrado girado 45° com um losango menor dentro. */
function Canto({ style }: { style: React.CSSProperties }) {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" className="absolute" style={style} aria-hidden>
      <rect x="5" y="5" width="14" height="14" transform="rotate(45 12 12)" fill="var(--c-fundo)" stroke={OURO} strokeWidth="1.5" />
      <rect x="9" y="9" width="6" height="6" transform="rotate(45 12 12)" fill="none" stroke={OURO} strokeWidth="1" />
    </svg>
  );
}

/** Moldura da página: linhas duplas com meandro entre elas, cantos em losango, águia no topo e na base. */
export function Moldura() {
  return (
    <div className="cinema-moldura" aria-hidden>
      <div className="cinema-moldura-externa" />
      <div className="cinema-moldura-faixa cinema-moldura-faixa-cima" />
      <div className="cinema-moldura-faixa cinema-moldura-faixa-baixo" />
      <div className="cinema-moldura-faixa-v cinema-moldura-faixa-esq" />
      <div className="cinema-moldura-faixa-v cinema-moldura-faixa-dir" />
      <div className="cinema-moldura-interna" />
      <Canto style={{ left: "calc(var(--moldura) - 12px)", top: "calc(var(--moldura) - 12px)" }} />
      <Canto style={{ right: "calc(var(--moldura) - 12px)", top: "calc(var(--moldura) - 12px)" }} />
      <Canto style={{ left: "calc(var(--moldura) - 12px)", bottom: "calc(var(--moldura) - 12px)" }} />
      <Canto style={{ right: "calc(var(--moldura) - 12px)", bottom: "calc(var(--moldura) - 12px)" }} />
      <div className="cinema-moldura-aguia cinema-moldura-aguia-cima">
        <Aguia largura={120} />
      </div>
      <div className="cinema-moldura-aguia cinema-moldura-aguia-baixo">
        <Aguia largura={96} />
      </div>
    </div>
  );
}
