import { normalizar, type ItemPersonagem } from "./catalogo";
import { chaveHabilidade, regraDe, type TipoAtaque } from "./efeitos";
import type { Atributo } from "./tipos";

/**
 * Como cada habilidade, poder, origem e aliado entra no site.
 *
 * - auto: o sistema aplica sozinho (rolagens, Defesa, carga, deslocamento).
 * - antes: o jogador ativa antes de atacar ou de um teste; o efeito entra na próxima rolagem que valer
 *   (ou fica ativo até o fim da cena).
 * - uso: botão "Usar" que desconta o custo e registra na mesa (e rola os dados, se houver).
 * - ficha: valor fixo que já deve estar na ficha (PV máximo, perícia com +2…); o site lembra de conferir.
 * - passiva: não tem ação nem número para aplicar (proficiência, ritual aprendido, regra narrativa).
 *
 * As habilidades sem entrada nesta tabela são classificadas pelo texto do catálogo (custo, tipo de ação).
 */

export type Recurso = "PE" | "PV" | "SAN";
export type Modo = "auto" | "antes" | "uso" | "ficha" | "passiva";

export interface EfeitoAtaque {
  margem?: number;
  mult?: number;
  bonus?: number;
  /** Dados de d20 a mais no teste de ataque. */
  d20?: number;
  /** Dados de dano a mais (não multiplicam no crítico). */
  dano?: string[];
  danoFixo?: number;
  /** Dados da própria arma a mais (multiplicam no crítico). */
  dadoArma?: number;
}

export interface EfeitoTeste {
  bonus?: number;
  d20?: number;
  /** Dado extra somado ao teste (ex.: 1d6). */
  dado?: string;
  /** Soma o valor de um atributo. */
  soma?: Atributo;
}

export type FiltroAtaque = "todos" | "corpo" | "distancia" | "fogo" | "fogo_disparo" | "favorita" | "mira";

export interface FiltroTeste {
  pericias?: string[];
  atributos?: Atributo[];
  exceto?: string[];
  resistencias?: boolean;
  /** Qualquer teste de perícia ou atributo (menos os de "exceto"). */
  qualquer?: boolean;
  /** As perícias vêm da anotação do item (ex.: Foco em Perícia). */
  daNota?: boolean;
}

export interface Contexto {
  nex: number;
  atributos: Partial<Record<Atributo, number>>;
  tem: (chave: string) => boolean;
}

export interface Ativavel {
  id: string;
  nome: string;
  /** Nome do item na ficha que libera o efeito (preenchido ao montar). */
  habilidade: string;
  /** Anotação do item (para filtros que leem a perícia escolhida). */
  nota?: string;
  tipo: "ataque" | "teste";
  custo: number;
  /** Custo de cada uso a mais no mesmo ataque (padrão: igual ao primeiro). */
  custoMais?: number;
  recurso?: Recurso;
  /** Usos que podem ser somados para o mesmo ataque ou teste. */
  maxVezes?: (ctx: Contexto) => number;
  /** Ativáveis do mesmo grupo dividem custo e limite (Ataque Especial no ataque ou no dano). */
  grupo?: string;
  efeito: (vezes: number, ctx: Contexto) => EfeitoAtaque & EfeitoTeste;
  ataque?: FiltroAtaque;
  teste?: FiltroTeste;
  /** proximo: some depois da rolagem; cena: fica até "Fim da cena"; sempre: entra sozinho. */
  duracao?: "proximo" | "cena" | "sempre";
  requisito?: string;
  textoVale: string;
}

type DefAtivavel = Omit<Ativavel, "habilidade" | "nota">;

export interface Regra {
  modo: Modo;
  /** Custo mínimo quando é variável (o campo começa nele). */
  custoMin?: number;
  /** Os dados rolados são cura (Agente de Saúde soma Intelecto). */
  cura?: boolean;
  /** O que o site faz (ou o que conferir). */
  texto: string;
  custo?: number | "variavel";
  recurso?: Recurso;
  limite?: string;
  /** Dados rolados ao usar. */
  dados?: string;
  ativaveis?: DefAtivavel[];
}

/* ------------------------------------------------------------------ ajudas */

const PERICIAS_SOCIAIS = ["Diplomacia", "Enganação", "Intimidação", "Intuição"];
const RES = { resistencias: true };
const faixaNex = (nex: number) => (nex >= 85 ? 4 : nex >= 55 ? 3 : nex >= 25 ? 2 : 1);

function ataque(id: string, nome: string, custo: number, ef: EfeitoAtaque, vale: FiltroAtaque, textoVale: string, extra: Partial<DefAtivavel> = {}): DefAtivavel {
  return { id, nome, tipo: "ataque", custo, efeito: () => ef, ataque: vale, textoVale, ...extra };
}
function teste(id: string, nome: string, custo: number, ef: EfeitoTeste, filtro: FiltroTeste, textoVale: string, extra: Partial<DefAtivavel> = {}): DefAtivavel {
  return { id, nome, tipo: "teste", custo, efeito: () => ef, teste: filtro, textoVale, ...extra };
}
const antes = (texto: string, ...ativaveis: DefAtivavel[]): Regra => ({ modo: "antes", texto, ativaveis });
const auto = (texto: string, ...ativaveis: DefAtivavel[]): Regra => ({ modo: "auto", texto, ativaveis: ativaveis.length ? ativaveis : undefined });
const uso = (custo: number | "variavel", texto: string, extra: Partial<Regra> = {}): Regra => ({ modo: "uso", custo, texto, ...extra });
const ficha = (texto: string): Regra => ({ modo: "ficha", texto });
const passiva = (texto: string): Regra => ({ modo: "passiva", texto });
const sempre = (id: string, nome: string, ef: EfeitoTeste, filtro: FiltroTeste, textoVale: string) =>
  teste(id, nome, 0, ef, filtro, textoVale, { duracao: "sempre" });
/** Bônus que só vale numa situação: o jogador aplica com um toque, sem custo. */
const situacao = (id: string, nome: string, ef: EfeitoTeste, filtro: FiltroTeste, requisito: string) =>
  teste(id, nome, 0, ef, filtro, "próximo teste", { requisito });

function danoFurtivo(ctx: Contexto) {
  const n = ctx.nex >= 99 ? 4 : ctx.nex >= 65 ? 3 : ctx.nex >= 40 ? 2 : 1;
  const extra = (ctx.tem("assassinato furtivo") ? 1 : 0) + (ctx.tem("jae-yoon") ? 1 : 0);
  return `${n + extra}d6`;
}

/* ------------------------------------------------------------------ a tabela */

const TABELA: Record<string, Regra> = {
  // ---------- ataque: antes de atacar
  "ataque especial": antes(
    "Antes de atacar: 2 PE para +5 no ataque ou no dano; cada PE a mais soma outro +5, até o limite do NEX.",
    { id: "ae-ataque", nome: "Ataque Especial: ataque", tipo: "ataque", custo: 2, custoMais: 1, grupo: "ataque-especial", maxVezes: (c) => faixaNex(c.nex), efeito: (v) => ({ bonus: 5 * v }), ataque: "todos", textoVale: "próximo ataque" },
    { id: "ae-dano", nome: "Ataque Especial: dano", tipo: "ataque", custo: 2, custoMais: 1, grupo: "ataque-especial", maxVezes: (c) => faixaNex(c.nex), efeito: (v) => ({ danoFixo: 5 * v }), ataque: "todos", textoVale: "próximo ataque" },
  ),
  "especialista em matar": antes(
    "Antes de atacar: 2 PE para +4 no ataque ou no dano; cada PE a mais soma outro +4.",
    { id: "em-ataque", nome: "Especialista em Matar: ataque", tipo: "ataque", custo: 2, custoMais: 1, grupo: "especialista-matar", maxVezes: (c) => faixaNex(c.nex), efeito: (v) => ({ bonus: 4 * v }), ataque: "todos", textoVale: "próximo ataque" },
    { id: "em-dano", nome: "Especialista em Matar: dano", tipo: "ataque", custo: 2, custoMais: 1, grupo: "especialista-matar", maxVezes: (c) => faixaNex(c.nex), efeito: (v) => ({ danoFixo: 4 * v }), ataque: "todos", textoVale: "próximo ataque" },
  ),
  "ataque furtivo": antes("Antes de atacar: 1 PE para o dano furtivo (cresce com o NEX).", {
    id: "furtivo", nome: "Ataque Furtivo", tipo: "ataque", custo: 1, efeito: (_v, c) => ({ dano: [danoFurtivo(c)] }), ataque: "todos",
    textoVale: "próximo ataque", requisito: "Alvo desprevenido ou flanqueado; uma vez por rodada",
  }),
  assassinar: antes("Antes de atacar: 3 PE dobram os dados do próximo Ataque Furtivo.", {
    id: "assassinar", nome: "Assassinar", tipo: "ataque", custo: 3, efeito: (_v, c) => ({ dano: [danoFurtivo(c)] }), ataque: "todos",
    textoVale: "próximo Ataque Furtivo", requisito: "Use junto com Ataque Furtivo; o alvo testa Fortitude para não cair",
  }),
  "pancada forte": antes("Antes de atacar: 1 PE para +1d20 no ataque.", ataque("pancada", "Pancada Forte", 1, { d20: 1 }, "todos", "próximo ataque")),
  "disparo letal": antes("Antes de atacar: depois de mirar, 1 PE para +2 na margem.", ataque("disparo-letal", "Disparo Letal", 1, { margem: 2 }, "distancia", "próximo ataque à distância", { requisito: "Só depois de mirar" })),
  "tiro intuitivo": antes("Antes de atacar: sem mirar, 2 PE para +2 na margem.", ataque("tiro-intuitivo", "Tiro Intuitivo", 2, { margem: 2 }, "distancia", "próximo ataque à distância", { requisito: "Sem ter mirado" })),
  "disparo da morte": antes("Antes de atacar: 3 PE para +2 na margem com arma de fogo ou de disparo.", ataque("disparo-da-morte", "Disparo da Morte", 3, { margem: 2 }, "fogo_disparo", "próximo ataque com arma de fogo ou de disparo")),
  "tecnica sublime": antes("Antes de atacar com a favorita: Letal, 2 PE para +2 na margem (+5 se pago duas vezes). Perfurante fica como lembrete.", {
    id: "sublime-letal", nome: "Letal (Técnica Sublime)", tipo: "ataque", custo: 2, maxVezes: () => 2, efeito: (v) => ({ margem: v >= 2 ? 5 : 2 }), ataque: "favorita", textoVale: "próximo ataque com a favorita",
  }),
  "tecnica secreta": antes("Antes de atacar com a favorita: Destruidor, 2 PE para +1 no multiplicador. Amplo fica como lembrete.",
    ataque("secreta-destruidor", "Destruidor (Técnica Secreta)", 2, { mult: 1 }, "favorita", "próximo ataque com a favorita")),
  jasper: antes("Antes de atacar: Letalidade do Ceifador, 2 PE para +2 na margem. Resistência paranormal 5 fica como lembrete.",
    ataque("jasper-letalidade", "Letalidade do Ceifador (Jasper)", 2, { margem: 2 }, "todos", "próximo ataque")),
  "alvo-prioritario": antes("5 PE marcam um alvo: +5 na margem contra ele até o fim da cena. O dano que zera alvos de VD até 200 o mestre aplica.",
    ataque("alvo-prioritario", "Alvo-prioritário", 5, { margem: 5 }, "todos", "ataques contra o alvo marcado", { duracao: "cena", requisito: "Só contra o alvo marcado" })),
  "estudar a presa": antes("Contra a presa: +1 na margem e no multiplicador (ative na cena) e +1d20 nas perícias contra ela. RD 5 fica como lembrete.",
    ataque("presa-ataque", "Estudar a Presa: ataque", 0, { margem: 1, mult: 1 }, "todos", "ataques contra a presa", { duracao: "cena", requisito: "Só contra a presa" }),
    situacao("presa-teste", "Estudar a Presa: perícia", { d20: 1 }, { qualquer: true }, "Teste contra a presa")),
  "acido corrosivo": antes("1 PE: +2 no ataque e +5 no dano até o fim da cena (com afinidade, +4 e +10).", {
    id: "acido", nome: "Ácido Corrosivo", tipo: "ataque", custo: 1, efeito: () => ({ bonus: 2, danoFixo: 5 }), ataque: "todos", textoVale: "ataques desarmados ou com a arma escolhida", duracao: "cena",
    requisito: "A arma é destruída no fim da cena",
  }),
  "cicatrizes expostas": antes("Movimento: +1d8 de dano até o fim da cena (e –1 dado em Vontade).",
    ataque("cicatrizes", "Cicatrizes Expostas", 0, { dano: ["1d8"] }, "todos", "ataques nesta cena", { duracao: "cena", requisito: "–1 dado em Vontade e testes de calma na cena" })),
  "predador de sangue": antes("3 PE com algo da vítima: +1d20 para atacar, rastrear e perceber ela até o fim da cena.",
    ataque("predador-ataque", "Predador de Sangue: ataque", 3, { d20: 1 }, "todos", "ataques contra a vítima", { duracao: "cena", requisito: "Só contra a vítima" })),
  "zona dos sussurros": antes("3 PE marcam um cômodo: +5 para atacar dentro dele (dura a cena).",
    ataque("zona-sussurros", "Zona dos Sussurros", 3, { bonus: 5 }, "todos", "ataques dentro da zona", { duracao: "cena", requisito: "Só dentro do cômodo marcado" })),
  "ferro maculado": antes("Movimento e 2 PV: um projétil causa +1d6 de Sangue.",
    ataque("ferro-maculado", "Ferro Maculado", 2, { dano: ["1d6"] }, "distancia", "próximo disparo", { recurso: "PV" })),
  "pressao atmosferica": antes("Ao acertar um alvo agarrado, 3 PE: +1d10 de Energia (o alvo testa Fortitude contra atordoado).",
    ataque("pressao", "Pressão Atmosférica", 3, { dano: ["1d10"] }, "corpo", "próximo ataque corpo a corpo", { requisito: "Alvo agarrado; uma vez por cena por ser" })),
  "golpe demolidor": antes("1 PE: dois dados de dano a mais ao quebrar ou atacar objetos.",
    ataque("demolidor", "Golpe Demolidor", 1, { dadoArma: 2 }, "todos", "próximo ataque contra objeto", { requisito: "Só ao quebrar ou atacar objetos" })),
  "drone atirador": auto("+1d20 nos testes de ataque (já entra na rolagem). Metralhar Tudo: 2 PE para +2d8 se acertar.",
    ataque("drone-metralhar", "Metralhar Tudo (Drone Atirador)", 2, { dano: ["2d8"] }, "todos", "próximo ataque")),
  serpente: antes("Peçonhenta: ao causar dano, 1 PE para o alvo perder mais 1d12 PV. +2 em Enganação e Intimidação vai na ficha.",
    ataque("serpente", "Peçonhenta (Serpente)", 1, { dano: ["1d12"] }, "todos", "próximo ataque")),

  // ---------- ataque: automático (efeitos.ts aplica nas armas)
  "golpe pesado": auto("Armas corpo a corpo causam um dado de dano a mais."),
  lutador: auto("+2 no dano corpo a corpo."),
  militar: auto("+2 no dano com armas de fogo."),
  "balistica avancada": auto("+2 no dano com armas táticas de fogo. A proficiência fica como lembrete."),
  "ninja urbano": auto("+2 no dano com armas táticas corpo a corpo e de disparo."),
  "tiro certeiro": auto("Soma Agilidade no dano das armas de disparo."),
  "especialista em armas improvisadas": auto("Um dado de dano a mais com armas improvisadas."),
  operario: auto("+1 no ataque, no dano e na margem da arma escolhida."),
  "jonas aguiar": auto("+1d20 nos testes de ataque (já entra na rolagem). Investigador e Caçador: 1 PE para +1d8 ao buscar pistas.",
    teste("jonas-pistas", "Investigador e Caçador (Jonas)", 1, { dado: "1d8" }, { pericias: ["Investigação", "Sobrevivência"] }, "próximo teste", { requisito: "Ao buscar pistas ou rastros" })),
  tuco: auto("+1d20 nos ataques corpo a corpo e +1d6 no dano corpo a corpo."),
  ana: auto("Um dado de dano a mais nos ataques corpo a corpo. Dupla Empunhadura: 1 PE (use pelo botão)."),
  argano: auto("+1d12 de dano ao causar dano. Cobertura Viva: 1 PE (use pelo botão)."),
  "dalmo magno": auto("+1d10 de dano de Energia ao causar dano. Motorista Veterano: 2 PE (use pelo botão)."),
  kemi: auto("+3d4 de dano de Morte ao causar dano. Atiradora Móvel: 2 PE (use pelo botão)."),
  "jae-yoon": auto("Ataque Furtivo com +1d6 (já soma no Ataque Furtivo). Figura Influente: 3 PE (use pelo botão)."),
  "assassinato furtivo": auto("+1d6 no Ataque Furtivo (já soma). Trocar d6 por d8: 2 PE (use pelo botão)."),

  // ---------- testes: antes do teste
  academico: antes("2 PE: +5 num teste de Intelecto.", teste("academico", "Acadêmico", 2, { bonus: 5 }, { atributos: ["INT"] }, "próximo teste de Intelecto")),
  atleta: antes("2 PE: +5 num teste de Força ou Agilidade (menos Luta e Pontaria).", teste("atleta", "Atleta", 2, { bonus: 5 }, { atributos: ["FOR", "AGI"], exceto: ["Luta", "Pontaria"] }, "próximo teste de Força ou Agilidade")),
  ecletico: antes("2 PE: conta como treinado (+5) no teste.", teste("ecletico", "Eclético", 2, { bonus: 5 }, { qualquer: true }, "próximo teste", { requisito: "Só em perícia sem treino" })),
  perito: antes("2 PE: +1d6 numa das duas perícias escolhidas (o dado cresce com o NEX). Escreva as perícias na anotação do item.", {
    id: "perito", nome: "Perito", tipo: "teste", custo: 2, efeito: (_v, c) => ({ dado: c.nex >= 85 ? "1d12" : c.nex >= 55 ? "1d10" : c.nex >= 25 ? "1d8" : "1d6" }),
    teste: { daNota: true, exceto: ["Luta", "Pontaria"] }, textoVale: "próximo teste nas perícias escolhidas",
  }),
  empenho: antes("1 PE: +2 num teste de perícia.", teste("empenho", "Empenho", 1, { bonus: 2 }, { qualquer: true }, "próximo teste")),
  entendido: antes("1 PE: +1d4 numa das duas perícias escolhidas. Escreva as perícias na anotação do item.", teste("entendido", "Entendido", 1, { dado: "1d4" }, { daNota: true, exceto: ["Luta", "Pontaria"] }, "próximo teste nas perícias escolhidas")),
  executivo: antes("2 PE: +5 em teste estendido ou para revisar documentos.", teste("executivo", "Executivo", 2, { bonus: 5 }, { qualquer: true }, "próximo teste", { requisito: "Teste estendido ou revisar documentos" })),
  explorador: antes("2 PE: +5 contra armadilhas, clima, doença, fome, sede, fumaça, sono, sufocamento ou veneno.", teste("explorador", "Explorador", 2, { bonus: 5 }, { qualquer: true }, "próximo teste", { requisito: "Contra os perigos da lista" })),
  fotografo: antes("2 PE: +5 em Investigação ou Percepção com a câmera.", teste("fotografo", "Fotógrafo", 2, { bonus: 5 }, { pericias: ["Investigação", "Percepção"] }, "próximo teste", { requisito: "Olhando pela câmera ou analisando fotos" })),
  investigador: antes("Uma vez por cena, 1 PE: +5 para procurar pistas.", teste("investigador", "Investigador", 1, { bonus: 5 }, { qualquer: true }, "próximo teste", { requisito: "Procurando pistas; uma vez por cena" })),
  "legista do turno da noite": antes("2 PE: +5 em Medicina para primeiros socorros ou necropsia.", teste("legista", "Legista do Turno da Noite", 2, { bonus: 5 }, { pericias: ["Medicina"] }, "próximo teste de Medicina")),
  motorista: antes("Pilotando, 2 PE: +5 em Pilotagem ou resistência.", teste("motorista", "Motorista", 2, { bonus: 5 }, { pericias: ["Pilotagem"], resistencias: true }, "próximo teste", { requisito: "Pilotando" })),
  "reporter investigativo": antes("2 PE: +5 em Investigação.", teste("reporter", "Repórter Investigativo", 2, { bonus: 5 }, { pericias: ["Investigação"] }, "próximo teste de Investigação")),
  "trabalhador rural": antes("2 PE: +5 em Adestramento ou Sobrevivência.", teste("rural", "Trabalhador Rural", 2, { bonus: 5 }, { pericias: ["Adestramento", "Sobrevivência"] }, "próximo teste")),
  "seguranca ex-panacea": antes("2 PE: +5 num teste de manobra de combate.", teste("seguranca", "Segurança Ex-Panacea", 2, { bonus: 5 }, { pericias: ["Luta"] }, "próxima manobra")),
  "maos firmes": antes("2 PE: +1d20 em Furtividade ao se esconder ou mexer em silêncio.", teste("maos-firmes", "Mãos Firmes", 2, { d20: 1 }, { pericias: ["Furtividade"] }, "próximo teste de Furtividade")),
  "minha dor me impulsiona": antes("Com 5+ de dano, 1 PE: +1d6 em Acrobacia, Atletismo ou Furtividade.", teste("minha-dor", "Minha Dor me Impulsiona", 1, { dado: "1d6" }, { pericias: ["Acrobacia", "Atletismo", "Furtividade"] }, "próximo teste", { requisito: "Com 5 ou mais de dano nos PV" })),
  "palpite confiante": antes("1 PE: soma Intelecto num teste de Intelecto ou Presença.", teste("palpite", "Palpite Confiante", 1, { soma: "INT" }, { atributos: ["INT", "PRE"] }, "próximo teste de Intelecto ou Presença")),
  "treinado nas telas": antes("1 PE: soma Intelecto em Iniciativa ou Reflexos.", teste("telas", "Treinado nas Telas", 1, { soma: "INT" }, { pericias: ["Iniciativa", "Reflexos"] }, "próximo teste de Iniciativa ou Reflexos")),
  "identificacao macabra": antes("1 PE: +1d10 para identificar itens amaldiçoados ou rituais.", teste("ident-macabra", "Identificação Macabra", 1, { dado: "1d10" }, { pericias: ["Ocultismo"] }, "próximo teste de Ocultismo", { requisito: "Identificando item amaldiçoado ou ritual" })),
  "drone protetor": antes("+5 na Defesa (já entra na Defesa). Alerta de Ameaça: 2 PE para +5 num teste de resistência.", teste("drone-alerta", "Alerta de Ameaça (Drone Protetor)", 2, { bonus: 5 }, RES, "próximo teste de resistência")),
  "teimosia obstinada": antes("2 PE: +5 em Vontade contra condições mentais ou mudança de atitude. O treino em Vontade vai na ficha.", teste("teimosia", "Teimosia Obstinada", 2, { bonus: 5 }, { pericias: ["Vontade"] }, "próximo teste de Vontade")),
  "papinho sedutor": antes("1 PE: +5 num teste de Presença para seduzir.", teste("papinho", "Papinho Sedutor", 1, { bonus: 5 }, { atributos: ["PRE"] }, "próximo teste de Presença")),
  "valer-se do caos": antes("+1d20 num teste; perde 1d4 SAN se falhar ou se o dado extra der 5 ou menos.", teste("caos", "Valer-se do Caos", 0, { d20: 1 }, { qualquer: true }, "próximo teste", { requisito: "Perde 1d4 SAN se falhar ou se o dado extra der 5 ou menos" })),
  "as sombras dentro de mim": antes("2 PE: +1d20 em Acrobacia, Atletismo e Furtividade por uma rodada.", teste("sombras", "As Sombras Dentro de Mim", 2, { d20: 1 }, { pericias: ["Acrobacia", "Atletismo", "Furtividade"] }, "próximo teste")),
  "sensitivo rebelde": antes("Perde 2 SAN: +5 em Diplomacia, Enganação, Intimidação ou Intuição.", teste("sensitivo-rebelde", "Sensitivo Rebelde", 2, { bonus: 5 }, { pericias: PERICIAS_SOCIAIS }, "próximo teste social", { recurso: "SAN" })),
  "nos olhos do monstro": antes("3 PE: +5 em testes contra a criatura (menos ataques) até o fim da cena.", teste("olhos-monstro", "Nos Olhos do Monstro", 3, { bonus: 5 }, { qualquer: true }, "testes contra a criatura", { duracao: "cena", requisito: "Só contra a criatura encarada" })),
  "resistir a pressao": antes("Uma vez por investigação, 5 PE: +2 em perícias na investigação.", teste("resistir-pressao", "Resistir à Pressão", 5, { bonus: 2 }, { qualquer: true }, "testes nesta investigação", { duracao: "cena" })),
  "deixe os sussurros guiarem": antes("Uma vez por cena, 2 PE: +2 em perícias de investigação (cada falha custa 1 SAN).", teste("sussurros-guiam", "Deixe os Sussurros Guiarem", 2, { bonus: 2 }, { pericias: ["Investigação", "Percepção", "Ocultismo", "Intuição"] }, "testes de investigação", { duracao: "cena", requisito: "Cada falha custa 1 SAN" })),
  "discurso motivador": antes("4 PE: você e aliados ganham +1 dado nas perícias (8 PE: +2 dados em NEX 65%).", {
    id: "discurso", nome: "Discurso Motivador", tipo: "teste", custo: 4, custoMais: 4, maxVezes: (c) => (c.nex >= 65 ? 2 : 1), efeito: (v) => ({ d20: v }),
    teste: { qualquer: true }, textoVale: "testes de perícia nesta cena", duracao: "cena",
  }),
  "tracado conjuratorio": antes("1 PE: dentro do símbolo, +2 em Ocultismo e resistências até o fim da cena (DT +2 é lembrete).", teste("tracado", "Traçado Conjuratório", 1, { bonus: 2 }, { pericias: ["Ocultismo"], resistencias: true }, "testes dentro do símbolo", { duracao: "cena" })),
  "primeira impressao": antes("+2 dados no primeiro teste social da cena.", situacao("primeira-impressao", "Primeira Impressão", { d20: 2 }, { pericias: PERICIAS_SOCIAIS }, "Primeiro teste social da cena")),
  "entrada triunfal": antes("Uma vez por sessão: +1d20 no primeiro teste no ambiente.", situacao("entrada-triunfal", "Entrada Triunfal", { d20: 1 }, { qualquer: true }, "Uma vez por sessão, ao anunciar a chegada")),
  "influencer paranormal": antes("+2 contra condições mentais e de medo; depois de falhar, +1d20 no próximo teste da cena.",
    situacao("influencer-res", "Influencer: contra medo", { bonus: 2 }, RES, "Contra condição mental ou de medo"),
    situacao("influencer-falha", "Influencer: depois de falhar", { d20: 1 }, { qualquer: true }, "Depois de falhar contra medo, nesta cena")),
  "mente sa": antes("+5 nas resistências contra efeitos paranormais.", situacao("mente-sa", "Mente Sã", { bonus: 5 }, RES, "Contra efeito paranormal")),
  "adepto do escuro": antes("+5 em Investigação e Percepção na penumbra.", situacao("adepto-escuro", "Adepto do Escuro", { bonus: 5 }, { pericias: ["Investigação", "Percepção"] }, "Na penumbra")),
  "envolto em misterio": antes("+5 em Enganação e Intimidação contra quem não é treinado em Ocultismo.", situacao("envolto", "Envolto em Mistério", { bonus: 5 }, { pericias: ["Enganação", "Intimidação"] }, "Alvo sem treino em Ocultismo")),
  atraente: antes("+5 em Artes, Diplomacia, Enganação e Intimidação com quem se sente atraído.", situacao("atraente", "Atraente", { bonus: 5 }, { pericias: ["Artes", "Diplomacia", "Enganação", "Intimidação"] }, "Alvo atraído por você")),
  artista: antes("Uma vez por missão: +5 em Presença contra quem o reconheceu.", situacao("artista", "Artista", { bonus: 5 }, { atributos: ["PRE"] }, "Contra quem o reconheceu")),
  cosplayer: antes("+2 em testes ligados ao cosplay.", situacao("cosplayer", "Cosplayer", { bonus: 2 }, { qualquer: true }, "Teste ligado ao cosplay")),
  colegial: antes("+2 em perícias com o melhor amigo por perto.", situacao("colegial", "Colegial", { bonus: 2 }, { qualquer: true }, "Melhor amigo em alcance médio e à vista")),
  "analise combativa": antes("+2 contra ameaças já analisadas (o +5 em Ciente das Cicatrizes vai na rolagem dela).", situacao("analise-combativa", "Análise Combativa", { bonus: 2 }, { qualquer: true }, "Contra ameaça já analisada")),
  "conhecimento de direcao precognitiva": antes("+5 em Percepção ou Sobrevivência para se orientar.", situacao("direcao", "Direção Precognitiva", { bonus: 5 }, { pericias: ["Percepção", "Sobrevivência"] }, "Para se orientar")),
  hacker: antes("+5 em Tecnologia para invadir sistemas.", situacao("hacker", "Hacker", { bonus: 5 }, { pericias: ["Tecnologia"] }, "Invadindo sistemas")),
  "identificacao paranormal": antes("+10 em Ocultismo para identificar.", situacao("ident-paranormal", "Identificação Paranormal", { bonus: 10 }, { pericias: ["Ocultismo"] }, "Identificando criatura, objeto ou ritual")),
  "instinto de fuga": antes("+2 em todas as perícias numa perseguição.", situacao("instinto-fuga", "Instinto de Fuga", { bonus: 2 }, { qualquer: true }, "Em perseguição")),
  "correria desesperada": antes("+3m de deslocamento (já entra) e +1d20 para fugir numa perseguição.", situacao("correria", "Correria Desesperada", { d20: 1 }, { qualquer: true }, "Fugindo numa perseguição")),
  "fuga obstinada": antes("+1d20 para fugir de inimigos.", situacao("fuga-obstinada", "Fuga Obstinada", { d20: 1 }, { qualquer: true }, "Fugindo de inimigos")),
  "saudosista hi-tech": antes("+5 em Tecnologia com aparelhos antigos e para consertar eletrônicos.", situacao("saudosista", "Saudosista Hi-Tech", { bonus: 5 }, { pericias: ["Tecnologia"] }, "Aparelho antigo ou conserto")),
  religioso: antes("+5 em Religião para acalmar; a Sanidade recuperada rola pelo botão.", situacao("religioso", "Religioso", { bonus: 5 }, { pericias: ["Religião"] }, "Para acalmar")),
  "fanatico por criaturas": antes("+2 contra criaturas já identificadas.", situacao("fanatico", "Fanático por Criaturas", { bonus: 2 }, { qualquer: true }, "Contra criatura identificada")),
  "muito sorrateiro": antes("+3 em Furtividade (a visibilidade é lembrete).", situacao("sorrateiro3", "Muito Sorrateiro", { bonus: 3 }, { pericias: ["Furtividade"] }, "Em cena de furtividade")),
  "ruido branco": antes("+1d6 em Investigação e Percepção em ambientes movimentados.", situacao("ruido-branco", "Ruído Branco", { dado: "1d6" }, { pericias: ["Investigação", "Percepção"] }, "Ambiente movimentado")),
  "espreitar da besta": ficha("+5 em Furtividade: some na perícia da ficha."),
  gatuno: ficha("+5 em Atletismo e Crime: some nas perícias da ficha."),
  sensitivo: ficha("+5 em Diplomacia, Intimidação e Intuição: some nas perícias da ficha."),
  "visao do oculto": ficha("+5 em Percepção: some na perícia da ficha. Visão no escuro é lembrete."),

  // ---------- testes: aliados (+1d20 não cabe no número da perícia, então entra na rolagem)
  "lena viegas": auto("+1d20 em Ocultismo e Vontade (já entra na rolagem). Versatilidade Mística: 3 PE (use pelo botão).", sempre("lena", "Lena Viegas", { d20: 1 }, { pericias: ["Ocultismo", "Vontade"] }, "Ocultismo e Vontade")),
  juan: auto("+1d20 em Intimidação e Ocultismo (já entra na rolagem).", sempre("juan", "Juan", { d20: 1 }, { pericias: ["Intimidação", "Ocultismo"] }, "Intimidação e Ocultismo")),
  remi: auto("+1d20 em Artes e Ocultismo (já entra na rolagem).", sempre("remi", "Remi", { d20: 1 }, { pericias: ["Artes", "Ocultismo"] }, "Artes e Ocultismo")),
  maria: auto("+1d20 em Medicina (já entra na rolagem).", sempre("maria", "Maria", { d20: 1 }, { pericias: ["Medicina"] }, "Medicina")),
  "drone espiao": auto("+1d20 em Investigação e Percepção com o drone (já entra na rolagem). Captação: 2 PE (use pelo botão).", sempre("drone-espiao", "Drone Espião", { d20: 1 }, { pericias: ["Investigação", "Percepção"] }, "Investigação e Percepção")),
  "drone hacker": auto("+1d20 em Tecnologia com o drone (já entra na rolagem). Acelerar e Ocultar: 2 PE (use pelo botão).", sempre("drone-hacker", "Drone Hacker", { d20: 1 }, { pericias: ["Tecnologia"] }, "Tecnologia")),
  "drone utilitario": auto("+1d20 na perícia escrita na anotação do item (já entra na rolagem). Meu Amigo Drone: 3 PE (use pelo botão).", sempre("drone-util", "Drone Utilitário", { d20: 1 }, { daNota: true }, "perícia escolhida")),
  "drone medico": auto("Treinado em Medicina (ou +1d20 se já for). Robô ao Resgate: 2 PE cura 2d8+2 (use pelo botão).", sempre("drone-medico", "Drone Médico", { d20: 1 }, { pericias: ["Medicina"] }, "Medicina")),
  "foco em pericia": auto("+1d20 na perícia escrita na anotação do item (já entra na rolagem).", sempre("foco-pericia", "Foco em Perícia", { d20: 1 }, { daNota: true, exceto: ["Luta", "Pontaria"] }, "perícia escolhida")),
  gato: ficha("+2 em Percepção e Reflexos: some nas perícias da ficha. Visão Noturna: 1 PE (use pelo botão)."),
  corvo: ficha("+2 em Percepção e Sobrevivência: some nas perícias da ficha. Ataque os Olhos: 1 PE (use pelo botão)."),

  // ---------- Defesa e deslocamento (estatisticas.ts)
  policial: auto("+2 na Defesa (já entra na Defesa)."),
  precognicao: auto("+2 na Defesa (já entra). +2 nas resistências: some nas perícias da ficha."),
  "reflexos defensivos": auto("+2 na Defesa (já entra). +2 nas resistências: some nas perícias da ficha."),
  chispa: auto("+9m de deslocamento (já entra). Traquitana Explosiva: 1 PE (use pelo botão)."),
  atletico: auto("+3m de deslocamento (já entra). O treino em Atletismo vai na ficha."),
  "tanque de guerra": auto("Com proteção pesada, +2 na Defesa (já entra)."),
  "especialista em protecao leve": auto("Com proteção leve, +2 na Defesa (já entra). +2 em Reflexos: some na perícia."),

  // ---------- usos com dados
  paramedico: uso("variavel", "Cura 2d10 (+1d10 por PE extra a partir de NEX 40%). Escolha o total de PE.", { dados: "2d10", custoMin: 2, cura: true }),
  "tratamento de emergencia": uso(2, "2d10+10 PV temporários num ser adjacente.", { dados: "2d10+10", limite: "Uma vez por cena por alvo", cura: true }),
  "folego de emergencia": uso(0, "Recupera 2d8+Vigor PV (ou 1d8+Vigor PE).", { dados: "2d8", limite: "Uma vez por cena" }),
  "engolir sangue": uso(0, "Recupera 2d8+2 PV e perde 1d4 SAN.", { dados: "2d8+2" }),
  "acelerar ritual": uso(4, "+4 PE no custo do ritual para conjurá-lo como ação livre.", { limite: "Uma vez por rodada" }),
  "ampliar ritual": uso(2, "+2 PE no custo do ritual: alcance um passo maior ou área dobrada."),
  parareligiosidade: uso(2, "+2 PE no custo do ritual: efeito de um catalisador à escolha."),
  "camuflar ocultismo": uso(2, "+2 PE no custo do ritual para conjurar sem gestos nem componentes."),
  "poder nao desejado": uso(0, "Gaste pontos de possessão: cada um recupera 10 PV ou 2 PE (o controle dos PP é manual)."),
  "preparado para tudo": uso("variavel", "3 PE por categoria do item lembrado.", { custoMin: 3 }),
  "escapar da morte": uso(0, "Fica com 1 PV em vez de cair a 0 (exceto dano massivo).", { limite: "Uma vez por cena" }),
  "combate defensivo": antes("Ao agredir: –1 dado nos ataques e +5 na Defesa até seu próximo turno (a Defesa o mestre aplica).",
    ataque("combate-defensivo", "Combate Defensivo", 0, { d20: -1 }, "todos", "ataques deste turno", { duracao: "cena", requisito: "Desfaça no seu próximo turno; +5 na Defesa até lá" })),
  "combater com duas armas": antes("Atacando com as duas armas: –1 dado nos ataques até seu próximo turno.",
    ataque("duas-armas", "Combater com Duas Armas", 0, { d20: -1 }, "todos", "ataques deste turno", { duracao: "cena", requisito: "Desfaça no seu próximo turno" })),
  ambidestria: antes("Atacando com duas armas: –1d20 nos ataques (sem penalidade com Combater com Duas Armas).",
    ataque("ambidestria", "Ambidestria", 0, { d20: -1 }, "todos", "ataques deste turno", { duracao: "cena", requisito: "Sem penalidade se tiver Combater com Duas Armas; desfaça no próximo turno" })),
  "ritual potente": auto("Soma Intelecto no dano e na cura dos rituais (já entra nas rolagens de rituais)."),
  "ritual intenso": auto("Soma Presença no dano e na cura dos rituais (já entra nas rolagens de rituais)."),
  "agente de saude": auto("Soma Intelecto nas curas que você rola pelo botão Usar (Paramédico, Tratamento de Emergência)."),
  "artista marcial": auto("Ataque desarmado aparece nas armas com o dano do seu NEX (1d6, 1d8 em 35%, 1d10 em 70%)."),
  inquebravel: auto("Machucado: +5 na Defesa (já entra quando estiver machucado). Resistência 5 e agir morrendo são lembretes."),
  "parede de carne": passiva("Aliados adjacentes ganham cobertura leve (+5 na Defesa deles); o mestre aplica."),
  "direcao defensiva": ficha("Treino em Pilotagem vai na ficha. Dirigindo, +2 na Defesa e resistências de todos no veículo: o mestre aplica."),
  "sangue fervente": passiva("Machucado: +1 em Agilidade ou Força. Ajuste o atributo enquanto durar."),
  "grilhoes de lodo": uso(2, "Área de 9m: 3d6 de Morte e lento.", { dados: "3d6" }),
  "sangue corrosivo": uso(1, "Até o fim da cena, quem o fere adjacente sofre 1d10 de Sangue.", { dados: "1d10" }),
  escarlata: uso(0, "A Dor do Amor: perde 1d8+1 PV e recebe 10 PE temporários.", { dados: "1d8+1" }),
  "jovem mistico": uso(1, "No início da cena, rola 1d6 contra os números da sorte.", { dados: "1d6" }),
  amnesico: uso(0, "Intelecto DT 10: 1d4 PE temporários e talvez uma pista.", { dados: "1d4", limite: "Uma vez por sessão" }),
  ufologo: uso(0, "Teoria no interlúdio: 1d4+1 PE temporários.", { dados: "1d4+1", limite: "Uma vez por interlúdio" }),
  "analise conturbada": uso(0, "Quem ouve rola 1d6: bônus em Int e Pre, perde o mesmo em SAN.", { dados: "1d6" }),
  "terrores noturnos": uso(0, "Ao dormir, 1d100: acima de 50, +2 PE.", { dados: "1d100" }),
  "instrumento eletrico de combate": uso(0, "Ataque com Artes em alcance curto: 2d8 + Presença de Energia.", { dados: "2d8" }),
  "segurar o gatilho": uso("variavel", "Ataca de novo o mesmo alvo pagando 2, 4… PE."),

  // ---------- valores da ficha
  "casca grossa": ficha("+1 PV a cada 5% de NEX: confira o PV máximo. Vigor no bloqueio é lembrete."),
  desgarrado: ficha("+1 PV a cada 5% de NEX: confira o PV máximo."),
  mergulhador: ficha("+5 PV: confira o PV máximo."),
  durao: ficha("+4 PV (+2 no 3º estágio): confira o PV máximo."),
  "combatente esforcado": ficha("+1 PE por NEX: confira o PE máximo."),
  "potencial aprimorado": ficha("+1 PE por NEX: confira o PE máximo."),
  "sangue de ferro": ficha("+2 PV por NEX: confira o PV máximo."),
  "vitalidade sofrida": ficha("PV da classe 24+Vig e 6+Vig por NEX: confira o PV máximo."),
  universitario: ficha("+1 PE e mais 1 a cada NEX ímpar: confira o PE máximo."),
  "treinado pela hell hunters": ficha("+PV ou +PE conforme as perícias: confira os máximos."),
  vitima: ficha("+1 SAN a cada 5% de NEX: confira a SAN máxima."),
  "aumento de atributo": ficha("+1 num atributo: confira os atributos."),
  "grau de treinamento": ficha("Sobe o grau de perícias: confira as perícias."),
  "treinamento em pericia": ficha("Treina perícias: confira as perícias."),
  "adaptacao climatica": ficha("+2 em Fortitude: some na perícia da ficha."),
  profetizado: ficha("+2 em Vontade: some na perícia. Os PE temporários pela premonição o mestre concede."),
  experimento: ficha("RD 2, +2 numa perícia física e –1d20 em Diplomacia: confira a ficha."),
  "o sorriso": ficha("+2 em Diplomacia e Enganação: some nas perícias. Repetir uma falha: 2 PE (use pelo botão)."),
  diplomata: ficha("+2 em Diplomacia: some na perícia. Trocar um teste por Diplomacia: 2 PE (use pelo botão)."),
  esperto: ficha("Treinado em mais uma perícia: confira a ficha."),
  "personalidade esoterica": ficha("+3 PE e treino em Ocultismo: confira PE e perícia."),
  "racionalidade inflexivel": ficha("Usa Intelecto em Vontade e para os PE: confira a perícia e o PE máximo."),
};

/** Lê a tabela pelo nome completo ou sem o "(…)" do fim. */
function daTabela(nome: string): Regra | undefined {
  const n = normalizar(nome).trim();
  return TABELA[n] ?? TABELA[chaveHabilidade(nome)];
}

/* ------------------------------------------------------------------ leitura do texto */

const RE_LIMITE = /uma vez por (rodada|turno|cena|sess[aã]o|miss[aã]o|interl[uú]dio|dia|combate|persegui[cç][aã]o|investiga[cç][aã]o|noite)/i;
const RE_ACAO = /rea[cç][aã]o|a[cç][aã]o (padr[aã]o|completa|livre|de movimento|de interl[uú]dio)|^(movimento|padr[aã]o|completa)\b|uma vez por|interl[uú]dio|\bao (acertar|atacar|causar|conjurar|bloquear|esquivar)/i;

/** Custo lido do texto: "2 PE", "Movimento e 2 PV", "5 SAN". Ganhos ("+2 PE temporários") não contam. */
export function custoDoTexto(texto: string): { custo: number | "variavel"; recurso: Recurso } | null {
  for (const m of texto.matchAll(/(\d+)\s*(PE|PV|SAN)\b/g)) {
    const i = m.index ?? 0;
    const antes = texto.slice(Math.max(0, i - 14), i);
    const depois = texto.slice(i + m[0].length, i + m[0].length + 22);
    if (/[+–-]\s*$/.test(antes) && !/(conjurar|conjura)/i.test(depois)) continue;
    if (/\dd$/.test(antes)) continue; // "1d6 SAN" é efeito, não custo
    if (/(ganha|recebe|recupera|devolve|d[aá]|perde|cura|cada|limite|igual)\s*(\w+\s)?$/i.test(antes)) continue;
    if (/^\s*(tempor|m[aá]xim|por (NEX|PE|categoria)|a cada|permanente|atuais|a menos)/i.test(depois)) continue;
    if (/\bs[oó]\s*$/i.test(antes)) continue; // "custa só 1 PE" é desconto
    return { custo: Number(m[1]), recurso: m[2] as Recurso };
  }
  if (/\be PE\b|paga(ndo)? PE|PE crescente|cada PE gasto/i.test(texto)) return { custo: "variavel", recurso: "PE" };
  return null;
}

function textoUso(resumo: string) {
  return resumo.length > 140 ? `${resumo.slice(0, 137)}…` : resumo;
}

/** Regra de uma habilidade da ficha (tabela, regras de efeitos.ts ou leitura do texto). */
export function regraDaHabilidade(nome: string, resumo: string): Regra {
  const t = daTabela(nome);
  if (t) {
    // completa custo e limite pelo texto quando a tabela não diz
    if (t.modo === "uso" && t.limite == null) {
      const lim = resumo.match(RE_LIMITE);
      if (lim) return { ...t, limite: lim[0][0].toUpperCase() + lim[0].slice(1) };
    }
    return t;
  }
  const r = regraDe(nome);
  if (r?.automatico) return { modo: "auto", texto: [r.automatico, r.lembrete].filter(Boolean).join(" ") };
  if (r?.lembrete && /confira/i.test(r.lembrete)) return { modo: "ficha", texto: r.lembrete };

  const custo = custoDoTexto(resumo);
  const lim = resumo.match(RE_LIMITE);
  const limite = lim ? lim[0][0].toUpperCase() + lim[0].slice(1) : undefined;
  if (custo) return { modo: "uso", texto: textoUso(resumo), custo: custo.custo, recurso: custo.recurso, limite };
  if (RE_ACAO.test(resumo)) return { modo: "uso", texto: textoUso(resumo), custo: 0, limite };
  if (r?.lembrete) return { modo: "passiva", texto: r.lembrete };
  if (/^(\+\d+ em |treinado n|treino em )/i.test(resumo) || /\+\d+ (em|na|no) (Defesa|Fortitude|Reflexos|Vontade|PV|PE)/i.test(resumo))
    return { modo: "ficha", texto: `${textoUso(resumo)} Confira se a ficha já soma.` };
  return { modo: "passiva", texto: textoUso(resumo) };
}

/* ------------------------------------------------------------------ ativáveis da ficha */

const MIRAR: Ativavel = {
  id: "mirar",
  habilidade: "Mirar",
  nome: "Mirar",
  tipo: "ataque",
  custo: 0,
  efeito: () => ({ margem: 5 }),
  ataque: "mira",
  requisito: "Ação de movimento; só vale sendo veterano em Pontaria",
  textoVale: "próximo ataque com fuzil de precisão",
};

/** Armas com a regra do fuzil de precisão: mirando, veterano em Pontaria ganha +5 na margem. */
export function temMiraDePrecisao(nome: string) {
  return /fuzil de precis|\bdmr\b|marksman|sniper fantasma/.test(normalizar(nome));
}

export function contextoDaFicha(itens: ItemPersonagem[], nex: number, atributos: Partial<Record<Atributo, number>> = {}): Contexto {
  const chaves = new Set(itens.filter((i) => i.secao === "habilidades").map((i) => chaveHabilidade(i.nome)));
  return { nex, atributos, tem: (k) => chaves.has(k) };
}

/** Tudo que a ficha pode ativar antes de atacar ou testar (e os bônus que entram sozinhos). */
export function ativaveisDaFicha(itens: ItemPersonagem[], resumos: Map<string, string> = new Map()): Ativavel[] {
  const out: Ativavel[] = [];
  if (itens.some((i) => i.secao === "inventario" && temMiraDePrecisao(i.nome))) out.push(MIRAR);
  const vistos = new Set<string>();
  for (const i of itens) {
    if (i.secao !== "habilidades") continue;
    const regra = regraDaHabilidade(i.nome, resumos.get(i.id) ?? i.resumo ?? "");
    for (const a of regra.ativaveis ?? []) {
      if (vistos.has(a.id)) continue;
      vistos.add(a.id);
      out.push({ ...a, habilidade: i.nome, nota: i.nota });
    }
  }
  return out;
}

/** Uma ativação paga, esperando a rolagem (ou ativa na cena). */
export interface Preparado {
  id: string;
  vezes: number;
  /** Quanto foi pago, para devolver se cancelar. */
  pago: number;
  campo: "pe_atual" | "pd_atual" | "pv_atual" | "san_atual";
}

export function campoDoRecurso(r: Recurso | undefined, usaDeterminacao: boolean): Preparado["campo"] {
  if (r === "PV") return "pv_atual";
  if (r === "SAN") return "san_atual";
  return usaDeterminacao ? "pd_atual" : "pe_atual";
}

/** Custo da próxima ativação (o primeiro uso do grupo custa o valor cheio; os outros, custoMais). */
export function custoDaProxima(a: Ativavel, todos: Ativavel[], prep: Preparado[]) {
  const doGrupo = a.grupo ? todos.filter((x) => x.grupo === a.grupo).map((x) => x.id) : [a.id];
  const usados = prep.filter((p) => doGrupo.includes(p.id)).reduce((n, p) => n + p.vezes, 0);
  return usados ? a.custoMais ?? a.custo : a.custo;
}

export function podeMais(a: Ativavel, todos: Ativavel[], prep: Preparado[], ctx: Contexto) {
  const max = a.maxVezes ? a.maxVezes(ctx) : 1;
  if (a.grupo) {
    const doGrupo = todos.filter((x) => x.grupo === a.grupo).map((x) => x.id);
    return prep.filter((p) => doGrupo.includes(p.id)).reduce((n, p) => n + p.vezes, 0) < max;
  }
  return (prep.find((p) => p.id === a.id)?.vezes ?? 0) < max;
}

function valeAtaque(f: FiltroAtaque | undefined, a: TipoAtaque) {
  switch (f) {
    case "corpo":
      return a.corpo;
    case "distancia":
      return !a.corpo;
    case "fogo":
      return a.fogo;
    case "fogo_disparo":
      return a.fogo || a.disparo;
    case "favorita":
      return a.favorita;
    case "mira":
      return !!a.miraPrecisa;
    default:
      return true;
  }
}

const RESISTENCIAS = ["fortitude", "reflexos", "vontade"];

/** Perícias escritas na anotação (ex.: "Furtividade e Crime"). */
function periciasDaNota(nota: string | undefined, nomes: string[]) {
  const n = normalizar(nota ?? "");
  return nomes.filter((p) => n.includes(normalizar(p)));
}

/** O teste rolado: perícia (se houver) e atributo. */
export interface AlvoTeste {
  pericia: string | null;
  atributo: Atributo;
}

export function valeTeste(a: Ativavel, t: AlvoTeste, todasPericias: string[]) {
  const f = a.teste;
  if (!f) return false;
  const per = t.pericia ? normalizar(t.pericia) : null;
  if (per && f.exceto?.some((x) => normalizar(x) === per)) return false;
  if (f.qualquer) return true;
  if (f.resistencias && per && RESISTENCIAS.includes(per)) return true;
  if (f.atributos?.includes(t.atributo)) return true;
  if (per && f.pericias?.some((x) => normalizar(x) === per)) return true;
  if (per && f.daNota) return periciasDaNota(a.nota, todasPericias).some((x) => normalizar(x) === per);
  return false;
}

export interface Somado {
  margem: number;
  mult: number;
  bonus: number;
  d20: number;
  dano: string[];
  danoFixo: number;
  dadoArma: number;
  dados: string[];
  soma: Atributo[];
  usados: string[];
  nomes: string[];
}

function vazio(): Somado {
  return { margem: 0, mult: 0, bonus: 0, d20: 0, dano: [], danoFixo: 0, dadoArma: 0, dados: [], soma: [], usados: [], nomes: [] };
}

function somar(s: Somado, a: Ativavel, vezes: number, ctx: Contexto) {
  const e = a.efeito(vezes, ctx);
  s.margem += e.margem ?? 0;
  s.mult += e.mult ?? 0;
  s.bonus += e.bonus ?? 0;
  s.d20 += e.d20 ?? 0;
  s.dano.push(...(e.dano ?? []));
  s.danoFixo += e.danoFixo ?? 0;
  s.dadoArma += e.dadoArma ?? 0;
  if (e.dado) s.dados.push(e.dado);
  if (e.soma) s.soma.push(e.soma);
}

/** O que entra num ataque. Os de cena não são gastos. */
export function somarAtaque(prep: Preparado[], defs: Ativavel[], ataqueFeito: TipoAtaque, ctx: Contexto): Somado {
  const s = vazio();
  for (const p of prep) {
    const d = defs.find((x) => x.id === p.id);
    if (!d || d.tipo !== "ataque" || !valeAtaque(d.ataque, ataqueFeito)) continue;
    somar(s, d, p.vezes, ctx);
    if (d.duracao !== "cena") s.usados.push(p.id);
    s.nomes.push(p.vezes > 1 ? `${d.nome} ×${p.vezes}` : d.nome);
  }
  return s;
}

/** O que entra num teste: ativados e os que valem sempre. */
export function somarTeste(prep: Preparado[], defs: Ativavel[], t: AlvoTeste, ctx: Contexto, todasPericias: string[]): Somado {
  const s = vazio();
  for (const d of defs) {
    if (d.tipo !== "teste" || !valeTeste(d, t, todasPericias)) continue;
    const p = d.duracao === "sempre" ? { id: d.id, vezes: 1 } : prep.find((x) => x.id === d.id);
    if (!p) continue;
    somar(s, d, p.vezes, ctx);
    if (d.duracao !== "cena" && d.duracao !== "sempre") s.usados.push(d.id);
    s.nomes.push(p.vezes > 1 ? `${d.nome} ×${p.vezes}` : d.nome);
  }
  return s;
}

/** Texto curto do efeito ("+2 na margem, +1d6 de dano"). */
export function descreverEfeito(e: EfeitoAtaque & EfeitoTeste, tipo: "ataque" | "teste" = "teste") {
  return [
    e.bonus ? `+${e.bonus} no ${tipo === "ataque" ? "ataque" : "teste"}` : null,
    e.d20 ? `${e.d20 > 0 ? "+" : "–"}${Math.abs(e.d20)}d20` : null,
    e.dado ? `+${e.dado}` : null,
    e.soma ? `soma ${e.soma}` : null,
    e.margem ? `+${e.margem} na margem` : null,
    e.mult ? `+${e.mult} no multiplicador` : null,
    e.dadoArma ? `+${e.dadoArma} dado${e.dadoArma > 1 ? "s" : ""} da arma` : null,
    e.dano?.length ? `+${e.dano.join("+")} de dano` : null,
    e.danoFixo ? `+${e.danoFixo} de dano` : null,
  ]
    .filter(Boolean)
    .join(", ");
}
