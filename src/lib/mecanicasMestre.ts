import type { IdMecanica, TextoMestre } from "./mecanicas";

/**
 * Textos do MESTRE das mecânicas secretas: nome real e regra.
 * Só as telas do mestre importam este arquivo (via CascaMestre / páginas /mestre),
 * para estes textos não irem parar nas telas dos jogadores.
 * Toda mecânica nova: um texto aqui e um neutro em `mecanicas.ts`.
 */
export const MECANICAS_MESTRE: Record<IdMecanica, TextoMestre> = {
  ficha_alternativa: {
    nome: "Âncora",
    explicacao:
      "Com a Âncora ativa (zona ou Marca do Império), o personagem passa a usar a ficha de 50%: valores próprios, só os poderes marcados para a 50% e itens paranormais adormecidos. PV, SAN, PE e PD acima do máximo da 50% ficam guardados e voltam ao sair.",
    textos: {
      abaEditor: "Ficha usada quando a Âncora está ativa (os jogadores leem só \"Ficha alternativa do agente\").",
      atributoRolador: "O atributo é lido da ficha ativa: com a Âncora ligada, o teste usa os valores da ficha de 50%.",
      opcao50: "também na ficha de 50% (vale com a Âncora)",
      marca: "Tem a Marca do Império (a Âncora pode ser ligada só nele)",
    },
  },
};
