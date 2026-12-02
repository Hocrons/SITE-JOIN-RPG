import { armaComMelhorias, type EntradaCatalogo, type ItemPersonagem } from "./catalogo";
import type { Preset } from "./dados";
import { normalizar } from "./catalogo";
import { municaoCarregada, melhoriasComMunicao } from "./municao";
import { chaveHabilidade, efeitosDaFicha, ehArmaDeFogo, type TipoAtaque } from "./efeitos";
import { temMiraDePrecisao } from "./habilidades";
import type { Atributo, Pericia } from "./tipos";

export interface RolagemFicha {
  preset: Preset;
  /** De onde veio (nome do item, ritual ou poder). */
  origem: string;
  /** Texto curto extra: custo em PE, modificações aplicadas… */
  nota?: string;
  /** Só armas: tipo do ataque, para as habilidades preparadas. */
  ataque?: TipoAtaque;
  /** Só armas que usam munição: qual pacote entra na rolagem. */
  municao?: { texto: string; falta: boolean };
  /** Regra da arma que não pôde ser aplicada (ex.: mirar sem ser veterano). */
  aviso?: string;
}

export interface GrupoFicha {
  titulo: string;
  itens: RolagemFicha[];
}

// "3d8+3", "2d6", "1d8 + 2" (sem pegar o "x 10" de "3d10 x 10")
const RE_DADOS = /(\d+d\d+(?:\s*[+-]\s*\d+(?!d))?)/gi;

function dadosNoTexto(texto: string | null | undefined): string[] {
  if (!texto) return [];
  const achados = [...texto.matchAll(RE_DADOS)].map((m) => m[1].replace(/\s/g, "").toLowerCase());
  return [...new Set(achados)];
}

function presetVirtual(id: string, campos: Partial<Preset> & Pick<Preset, "titulo" | "tipo" | "expressao">): Preset {
  return {
    id: `ficha:${id}`,
    mesa_id: "",
    personagem_id: null,
    atributo: null,
    bonus: 0,
    margem: 20,
    multiplicador: 2,
    ordem: 0,
    ...campos,
  };
}

function bonusPericia(pericias: Pericia[], nome: string) {
  return pericias.find((p) => normalizar(p.nome) === normalizar(nome))?.bonus ?? 0;
}

/**
 * Rolagens tiradas automaticamente dos itens, rituais e poderes da ficha.
 * Armas já somam a perícia (Luta ou Pontaria) e as modificações/maldições aplicadas.
 * Como são calculadas na hora, mudar uma modificação atualiza a rolagem sozinho.
 */
export function rolagensDaFicha(
  itens: ItemPersonagem[],
  catalogo: Map<string, EntradaCatalogo>,
  pericias: Pericia[],
  atributos: Partial<Record<Atributo, number>> = {},
  nex = 0,
): GrupoFicha[] {
  const armas: RolagemFicha[] = [];
  const rituais: RolagemFicha[] = [];
  const outros: RolagemFicha[] = [];
  const habilidades: RolagemFicha[] = [];
  const efeitos = efeitosDaFicha(itens, catalogo, atributos);
  const poderes = new Set(itens.filter((i) => i.secao === "habilidades").map((i) => chaveHabilidade(i.nome)));
  // Ritual Potente (+Int) e Ritual Intenso (+Pre) no dano e na cura dos rituais
  const somaRitual =
    (poderes.has("ritual potente") ? atributos.INT ?? 0 : 0) + (poderes.has("ritual intenso") ? atributos.PRE ?? 0 : 0);
  const notaRitual = [poderes.has("ritual potente") ? "Ritual Potente" : null, poderes.has("ritual intenso") ? "Ritual Intenso" : null]
    .filter(Boolean)
    .join(" e ");
  const comSoma = (expr: string) => (somaRitual ? `${expr}+${somaRitual}` : expr);

  for (const i of itens) {
    const c = i.catalogo_id ? catalogo.get(i.catalogo_id) : undefined;
    const d = (c?.dados ?? {}) as Record<string, unknown>;
    const mel = i.melhorias ?? [];

    if (c?.tipo === "arma" && d.dano) {
      const mun = municaoCarregada(i, c, itens, catalogo);
      const melArma = melhoriasComMunicao(i, mun.carregada);
      const daMunicao = (mun.carregada?.melhorias ?? []).filter((m) => !mel.some((x) => x.nome === m.nome));
      const sub = String(d.subtipo ?? "");
      const corpo = /corpo a corpo/i.test(sub);
      const arremesso = /arremess/i.test(`${sub} ${c.resumo}`);
      const bonus = efeitos.arma(i, c);
      const pericia = bonus.pericia?.nome ?? (corpo ? "Luta" : "Pontaria");
      const atributo: Atributo = bonus.pericia?.atributo ?? (corpo ? "FOR" : "AGI");
      // corpo a corpo e arremesso somam a Força no dano (não multiplica no crítico)
      const forca = corpo || arremesso ? atributos.FOR ?? 0 : 0;
      const precisao = temMiraDePrecisao(`${c.nome} ${i.nome}`);
      const veterano = bonusPericia(pericias, "Pontaria") >= 10;
      const arma = armaComMelhorias(String(d.dano).split("/")[0], Number(d.margem ?? 20), Number(d.multiplicador ?? 2), melArma, forca, bonus);
      armas.push({
        origem: i.nome,
        municao: mun.carregada
          ? { texto: `Munição: ${mun.carregada.nome}${daMunicao.length ? ` (${daMunicao.map((m) => m.nome).join(", ")})` : ""}`, falta: false }
          : mun.falta
            ? { texto: "Escolha a munição na aba Itens", falta: true }
            : undefined,
        ataque: { corpo, fogo: ehArmaDeFogo(c), disparo: /disparo/i.test(sub), favorita: bonus.favorita, miraPrecisa: precisao && veterano },
        aviso: precisao && !veterano ? "Mirar dá +5 na margem só para veterano em Pontaria" : undefined,
        preset: presetVirtual(i.id, {
          titulo: i.nome,
          tipo: "arma",
          atributo,
          bonus: bonusPericia(pericias, pericia) + arma.ataque,
          margem: arma.margem,
          multiplicador: arma.multiplicador,
          expressao: arma.dano,
          dadosCrit: arma.dadosCrit,
          critMaximo: !!bonus.critMaximo,
          dadosAtaque: bonus.d20 || undefined,
        }),
        nota: [
          bonus.favorita ? "★ Favorita" : null,
          `${pericia}`,
          forca ? `Força +${forca} no dano` : null,
          mel.length ? mel.map((m) => m.nome).join(", ") : null,
          ...bonus.notas,
        ]
          .filter(Boolean)
          .join("; "),
      });
      continue;
    }

    if (c?.tipo === "ritual") {
      const custo = Number(d.custo_pe ?? 0);
      const base = dadosNoTexto(c.resumo)[0];
      if (base) {
        rituais.push({
          origem: i.nome,
          preset: presetVirtual(`${i.id}:b`, { titulo: i.nome, tipo: "livre", expressao: comSoma(base) }),
          nota: [custo ? `${custo} PE` : null, somaRitual ? `${notaRitual} +${somaRitual}` : null].filter(Boolean).join("; ") || undefined,
        });
      }
      for (const [forma, rotulo] of [["discente", "discente"], ["verdadeiro", "verdadeiro"]] as const) {
        const txt = d[forma] ? String(d[forma]) : "";
        const expr = dadosNoTexto(txt).find((x) => !x.startsWith("+"));
        const extra = txt.match(/\+(\d+)\s*PE/i)?.[1];
        if (expr) {
          rituais.push({
            origem: i.nome,
            preset: presetVirtual(`${i.id}:${forma}`, { titulo: `${i.nome} (${rotulo})`, tipo: "livre", expressao: comSoma(expr) }),
            nota: extra ? `${custo + Number(extra)} PE` : undefined,
          });
        }
      }
      continue;
    }

    // demais itens, poderes e habilidades: qualquer dado citado no texto
    const textos = dadosNoTexto(c?.resumo ?? i.resumo);
    // habilidades e poderes ficam no painel de habilidades da aba Dados
    if (i.secao !== "inventario") continue;
    const destino = outros;
    textos.forEach((expr, k) =>
      destino.push({
        origem: i.nome,
        preset: presetVirtual(`${i.id}:${k}`, {
          titulo: textos.length > 1 ? `${i.nome} (${expr})` : i.nome,
          tipo: "livre",
          expressao: expr,
        }),
        nota: (c?.resumo ?? i.resumo)?.slice(0, 90),
      }),
    );
  }

  // Artista Marcial: o ataque desarmado vira arma com o dado do NEX
  if (poderes.has("artista marcial")) {
    const dado = nex >= 70 ? "1d10" : nex >= 35 ? "1d8" : "1d6";
    const forca = atributos.FOR ?? 0;
    const sem: TipoAtaque = { corpo: true, fogo: false, disparo: false, favorita: false };
    const extra = (poderes.has("lutador") ? 2 : 0) + forca;
    armas.push({
      origem: "Artista Marcial",
      ataque: sem,
      preset: presetVirtual("desarmado", {
        titulo: "Desarmado (Artista Marcial)",
        tipo: "arma",
        atributo: "FOR",
        bonus: bonusPericia(pericias, "Luta"),
        margem: 20 - (poderes.has("golpe de sorte") ? 1 : 0),
        multiplicador: 2,
        expressao: `${dado}${extra ? `+${extra}` : ""}`,
        dadosCrit: 1,
      }),
      nota: ["Luta", forca ? `Força +${forca} no dano` : null, poderes.has("lutador") ? "Lutador +2" : null, "arma ágil: pode usar Agilidade"].filter(Boolean).join("; "),
    });
  }

  return [
    { titulo: "Armas", itens: armas },
    { titulo: "Rituais", itens: rituais },
    { titulo: "Itens", itens: outros },
    { titulo: "Habilidades e poderes", itens: habilidades },
  ].filter((g) => g.itens.length);
}
