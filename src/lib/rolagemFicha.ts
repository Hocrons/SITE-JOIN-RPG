import { expressaoTeste } from "./regras";
import type { TipoAtaque } from "./efeitos";
import { somarAtaque, somarTeste, type Ativavel, type Contexto, type Preparado } from "./habilidades";
import type { Atributo } from "./tipos";

/**
 * Regras de rolagem da ficha fora do Rolador (modo Cinema). Mesmas contas do Rolador:
 * penalidade das condições em dados, ativações preparadas e bônus que valem sempre.
 */

const chave = (personagemId: string) => `paratus:preparados:${personagemId}`;

/** Ativações pagas na aba Dados ("Antes de atacar / do teste"), guardadas neste aparelho. */
export function lerPreparados(personagemId: string): Preparado[] {
  try {
    const v = JSON.parse(localStorage.getItem(chave(personagemId)) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Gasta as ativações usadas numa rolagem (as de cena continuam). */
export function gastarPreparados(personagemId: string, usados: string[]) {
  if (!usados.length) return;
  try {
    const n = lerPreparados(personagemId).filter((p) => !usados.includes(p.id));
    localStorage.setItem(chave(personagemId), JSON.stringify(n));
  } catch {
    /* sem armazenamento */
  }
}

/** Expressão do teste com penalidade em dados (com 0 ou menos dados, rola 2 e fica com o pior). */
export function expressaoComDados(atributos: Partial<Record<Atributo, number>>, a: Atributo, bonus: number, menosDados: number) {
  return expressaoTeste((atributos[a] ?? 0) - menosDados, bonus);
}

/** Teste de perícia ou atributo com o que estiver ativado. */
export function montarTeste(args: {
  atributos: Partial<Record<Atributo, number>>;
  atributo: Atributo;
  pericia: string | null;
  bonus: number;
  penalidade: number;
  ativaveis: Ativavel[];
  preparados: Preparado[];
  ctx: Contexto;
  nomesPericias: string[];
}) {
  const s = somarTeste(args.preparados, args.ativaveis, { pericia: args.pericia, atributo: args.atributo }, args.ctx, args.nomesPericias);
  const soma = s.soma.reduce((n, a) => n + (args.atributos[a] ?? 0), 0);
  let expressao = expressaoComDados(args.atributos, args.atributo, args.bonus + s.bonus + soma, args.penalidade - s.d20);
  if (s.dados.length) expressao += `+${s.dados.join("+")}`;
  return { expressao, nomes: s.nomes, usados: s.usados };
}

export interface PresetArma {
  titulo: string;
  atributo: Atributo | null;
  bonus: number;
  margem: number;
  multiplicador: number;
  expressao: string;
  dadosCrit?: number | null;
  dadosAtaque?: number;
  critMaximo?: boolean;
}

/** Arma com as ativações de "Antes de atacar" aplicadas. */
export function armaComAtivos<P extends PresetArma>(p: P, ataque: TipoAtaque | undefined, ativaveis: Ativavel[], preparados: Preparado[], ctx: Contexto) {
  if (!ataque || !preparados.length) return { p, usados: [] as string[], nomes: [] as string[] };
  const a = somarAtaque(preparados, ativaveis, ataque, ctx);
  if (!a.nomes.length) return { p, usados: [], nomes: [] };
  let expressao = p.expressao;
  if (a.dadoArma) expressao = expressao.replace(/^(\d*)d(\d+)/, (_, q, f) => `${(Number(q) || 1) + a.dadoArma}d${f}`);
  if (a.dano.length) expressao += `+${a.dano.join("+")}`;
  if (a.danoFixo) expressao += `+${a.danoFixo}`;
  return {
    p: {
      ...p,
      margem: Math.max(2, p.margem - a.margem),
      multiplicador: p.multiplicador + a.mult,
      bonus: p.bonus + a.bonus,
      dadosAtaque: (p.dadosAtaque ?? 0) + a.d20 || undefined,
      expressao,
    },
    usados: a.usados,
    nomes: a.nomes,
  };
}

/** Grau de treino a partir do bônus da perícia (0, 5, 10, 15). */
export function grauDoBonus(bonus: number) {
  if (bonus >= 15) return "Expert";
  if (bonus >= 10) return "Veterano";
  if (bonus >= 5) return "Treinado";
  return "Destreinado";
}
