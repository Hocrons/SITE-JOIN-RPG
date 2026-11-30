"use client";

import { createContext, useContext } from "react";
import { useSessao } from "./sessao";

/**
 * MECÂNICAS SECRETAS — regra do projeto:
 * toda mecânica que os jogadores não devem entender tem DOIS textos.
 *  - O texto neutro (este arquivo) é o único que pode aparecer para jogadores:
 *    ficha, edição, tokens, avisos, notificações, tooltips, glossário.
 *  - O texto do mestre (nome real e explicação da regra) fica em
 *    `mecanicasMestre.ts`, que só as telas do mestre importam e entregam por contexto.
 * O nome que os jogadores veem é configurável pelo mestre (mesas.rotulos).
 */

export type IdMecanica = "ficha_alternativa";

export interface MecanicaJogador {
  /** Nome neutro padrão, se o mestre não escolher outro. */
  nomePadrao: string;
  /** Ícone neutro (texto simples, também usado no mapa). */
  icone: string;
  /** Frases neutras; {nome} vira o nome visível. */
  textos: Record<string, string>;
}

export const MECANICAS: Record<IdMecanica, MecanicaJogador> = {
  ficha_alternativa: {
    nomePadrao: "Pressão da membrana",
    icone: "◐",
    textos: {
      abaEditor: "Ficha alternativa do agente.",
      avisoFicha: "{nome}: você está usando a ficha alternativa.",
      atributoRolador: "O atributo é lido da ficha em uso.",
      bloqueado: "Indisponível enquanto durar {nome}.",
      adormecido: "Adormecido enquanto durar {nome}.",
      opcao50: "também na ficha de 50%",
    },
  },
};

export const IDS_MECANICAS = Object.keys(MECANICAS) as IdMecanica[];

/** Texto neutro de uma mecânica com o nome visível já trocado. */
export function textoJogador(id: IdMecanica, chave: string, nome: string) {
  return (MECANICAS[id].textos[chave] ?? "").replaceAll("{nome}", nome);
}

/** Nome visível (o que o mestre configurou para a mesa, ou o padrão). */
export function nomeVisivel(rotulos: Record<string, string> | null | undefined, id: IdMecanica) {
  const n = rotulos?.[id]?.trim();
  return n || MECANICAS[id].nomePadrao;
}

/** Nome visível na mesa atual, ao vivo. */
export function useNomeMecanica(id: IdMecanica) {
  const { mesa } = useSessao();
  const nome = nomeVisivel((mesa as { rotulos?: Record<string, string> } | null)?.rotulos, id);
  return { nome, icone: MECANICAS[id].icone, texto: (chave: string) => textoJogador(id, chave, nome) };
}

// ------------------------------------------------------------------ textos do mestre (por contexto)

export interface TextoMestre {
  nome: string;
  explicacao: string;
  textos: Record<string, string>;
}

/** Vazio para jogadores; as telas do mestre preenchem com `mecanicasMestre.ts`. */
export const ContextoMestre = createContext<Partial<Record<IdMecanica, TextoMestre>>>({});

/** Texto do mestre de uma mecânica (undefined fora das telas do mestre). */
export function useTextoMestre(id: IdMecanica): TextoMestre | undefined {
  return useContext(ContextoMestre)[id];
}
