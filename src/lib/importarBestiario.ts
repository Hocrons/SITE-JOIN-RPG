import { basePersonagem, nomeBase, type ItemBiblioteca } from "./biblioteca";
import {
  expressaoDoLivro, fichaVazia, TIPOS_ACAO, type AcaoAmeaca, type EntradaBestiario, type FaccaoBestiario, type FichaAmeaca, type TipoAcao,
} from "./bestiario";
import type { Atributo } from "./tipos";

/**
 * Arquivo de fichas do bestiário ("paratus-bestiario", versão 1).
 * Aceita: { formato, versao, fichas: [...] }, uma lista de fichas ou uma ficha só.
 * Os campos da ficha podem vir soltos (como no modelo) ou dentro de "ficha".
 * "variante" (opcional) liga a ficha só àquela variante do token; sem ela, vale para todas.
 * Nome + token + variante identificam a ficha: importar de novo atualiza em vez de duplicar.
 */
export const FORMATO_BESTIARIO = "paratus-bestiario";

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const FACCAO: Record<string, FaccaoBestiario> = {
  imperio: "imperio", rebeliao: "rebeliao", cidade: "cidade", independentes: "independentes", independente: "independentes",
  criaturas: "criaturas", criatura: "criaturas",
};
const ACAO: Record<string, TipoAcao> = Object.fromEntries(
  TIPOS_ACAO.flatMap((t) => [[t.id, t.id], [sem(t.nome), t.id]]),
) as Record<string, TipoAcao>;
const ATRIBUTOS: Atributo[] = ["AGI", "FOR", "INT", "PRE", "VIG"];

export interface FichaPlano {
  nome: string;
  dados: Omit<EntradaBestiario, "id" | "mesa_id" | "criado_em" | "atualizado_em">;
  /** Ficha com o mesmo nome que será atualizada. */
  existente: EntradaBestiario | null;
  /** Imagem da biblioteca que vai ser usada nos tokens. */
  token: ItemBiblioteca | null;
  avisos: string[];
}

export interface PlanoBestiario {
  fichas: FichaPlano[];
  /** Entradas do arquivo que não deu para ler. */
  erros: string[];
}

type Bruta = Record<string, unknown>;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const numero = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && v.trim() && isFinite(Number(v)) ? Number(v) : undefined);

/** Lê o JSON do arquivo e devolve a lista de fichas cruas. */
export function lerArquivoBestiario(conteudo: string): Bruta[] {
  let j: unknown;
  try {
    j = JSON.parse(conteudo);
  } catch (e) {
    throw new Error(`O arquivo não é um JSON válido (${e instanceof Error ? e.message : "erro de leitura"}).`);
  }
  if (Array.isArray(j)) return j as Bruta[];
  if (j && typeof j === "object") {
    const o = j as Bruta;
    if (Array.isArray(o.fichas)) {
      if (o.formato && o.formato !== FORMATO_BESTIARIO) throw new Error(`Este arquivo é do formato "${o.formato}", não de fichas do bestiário.`);
      return o.fichas as Bruta[];
    }
    if (o.nome) return [o];
  }
  throw new Error('Não achei fichas no arquivo. Use o modelo: { "formato": "paratus-bestiario", "fichas": [ … ] }.');
}

/** Acha a imagem do token: pelo "token" do arquivo (id do manifest, e a variante se houver) ou pelo nome. */
function acharToken(chave: string, variante: string, nome: string, itens: ItemBiblioteca[]) {
  if (chave) {
    const k = sem(chave);
    const doId = itens.filter((i) => sem(basePersonagem(i)) === k || sem(i.chave) === k);
    if (variante) return doId.find((i) => sem(i.variante) === sem(variante)) ?? null;
    if (doId.length) return doId.find((i) => /^(padrao|normal|base)?$/i.test(i.variante)) ?? doId[0];
    return null;
  }
  const n = sem(nome);
  const doNome = itens.filter((i) => sem(nomeBase(i.nome)) === n);
  return doNome.find((i) => /^(padrao|normal|base)?$/i.test(i.variante)) ?? doNome[0] ?? null;
}

function faccaoDoGrupo(grupo: string): FaccaoBestiario {
  return FACCAO[sem(grupo).replace(/\s+/g, "_")] ?? "independentes";
}

function verificarTeste(rotulo: string, v: string | undefined, avisos: string[]) {
  if (v && !expressaoDoLivro(v)) avisos.push(`${rotulo} “${v}” não está num formato que dá para rolar (use 2O+5 ou 2d20+5).`);
}

/** Monta o plano: o que vai entrar, o que vai ser atualizado e os avisos de cada ficha. */
export function planejarBestiario(brutas: Bruta[], existentes: EntradaBestiario[], itens: ItemBiblioteca[]): PlanoBestiario {
  const erros: string[] = [];
  const fichas: FichaPlano[] = [];
  const vistos = new Set<string>();

  brutas.forEach((b, k) => {
    if (!b || typeof b !== "object") return erros.push(`Ficha ${k + 1}: não é um objeto.`);
    const nome = texto(b.nome).slice(0, 80);
    if (!nome) return erros.push(`Ficha ${k + 1}: falta o "nome".`);
    const avisos: string[] = [];
    // campos soltos ou dentro de "ficha"
    const f = (b.ficha && typeof b.ficha === "object" ? { ...b, ...(b.ficha as Bruta) } : b) as Bruta;

    // "token" pode vir como "id:variante"; "variante" separado também vale
    const tokenBruto = texto(b.token ?? b.token_chave);
    const [idToken, varDoToken] = tokenBruto.split(":");
    const variante = (texto(b.variante) || varDoToken || "").trim();
    const chaveToken = idToken ? (variante ? `${idToken}:${variante}` : idToken) : "";
    if (variante && !idToken) avisos.push(`Tem "variante" (${variante}) mas não tem "token": a variante foi ignorada.`);

    // a mesma ficha (nome + token + variante) só entra uma vez
    const identidade = `${sem(nome)}|${sem(chaveToken)}`;
    if (vistos.has(identidade)) return erros.push(`${nome}${variante ? ` (${variante})` : ""}: aparece duas vezes no arquivo (só a primeira entra).`);
    vistos.add(identidade);

    const token = acharToken(idToken ?? "", idToken ? variante : "", nome, itens);
    if (idToken && !token)
      avisos.push(
        variante && itens.some((i) => sem(basePersonagem(i)) === sem(idToken))
          ? `O token “${idToken}” não tem a variante “${variante}” na biblioteca: a ficha fica ligada a ela e vale quando essa variante existir.`
          : `Token “${chaveToken}” ainda não está na biblioteca: a ficha fica ligada a ele e a imagem aparece quando você importar os tokens.`,
      );

    const fac = texto(b.faccao);
    let faccao: FaccaoBestiario;
    if (fac) {
      faccao = FACCAO[sem(fac).replace(/\s+/g, "_")] ?? "independentes";
      if (!FACCAO[sem(fac).replace(/\s+/g, "_")]) avisos.push(`Facção “${fac}” não existe no bestiário; entrou em Independentes.`);
    } else faccao = token ? faccaoDoGrupo(token.grupo) : "independentes";

    const tipo = sem(texto(b.tipo)) === "npc" ? "npc" : "ameaca";
    const vd = Math.max(0, Math.round(numero(b.vd) ?? 0));
    if (b.vd != null && numero(b.vd) == null) avisos.push(`VD “${texto(b.vd)}” não é um número; ficou 0.`);

    const base = fichaVazia();
    const obj = (v: unknown) => (v && typeof v === "object" ? (v as Bruta) : {});
    const sentidos = obj(f.sentidos);
    const testes = obj(f.testes);
    const presenca = obj(f.presenca);
    const atributosBrutos = obj(f.atributos);
    const atributos: Partial<Record<Atributo, number>> = {};
    for (const a of ATRIBUTOS) {
      const v = numero(atributosBrutos[a] ?? atributosBrutos[a.toLowerCase()]);
      atributos[a] = v ?? 0;
    }

    const acoes: AcaoAmeaca[] = (Array.isArray(f.acoes) ? (f.acoes as Bruta[]) : []).flatMap((a, i) => {
      const n = texto(a?.nome);
      if (!n) {
        avisos.push(`Ação ${i + 1} sem nome: ficou de fora.`);
        return [];
      }
      const t = ACAO[sem(texto(a.tipo))];
      if (a.tipo && !t) avisos.push(`Ação “${n}”: tipo “${texto(a.tipo)}” desconhecido, entrou como padrão.`);
      const acao: AcaoAmeaca = {
        tipo: t ?? "padrao",
        nome: n,
        alcance: texto(a.alcance) || undefined,
        teste: texto(a.teste) || undefined,
        critico: texto(a.critico) || undefined,
        dano: texto(a.dano) || undefined,
        tipo_dano: texto(a.tipo_dano) || undefined,
        descricao: texto(a.descricao) || undefined,
      };
      verificarTeste(`Teste de “${n}”`, acao.teste, avisos);
      return [acao];
    });

    const ficha: FichaAmeaca = {
      ...base,
      descritores: texto(f.descritores),
      tamanho: texto(f.tamanho) || base.tamanho,
      presenca: presenca.dt != null || presenca.dano || presenca.imunidade
        ? { dt: numero(presenca.dt), dano: texto(presenca.dano) || undefined, imunidade: texto(presenca.imunidade) || undefined }
        : undefined,
      sentidos: {
        percepcao: texto(sentidos.percepcao) || base.sentidos?.percepcao,
        iniciativa: texto(sentidos.iniciativa) || base.sentidos?.iniciativa,
        especiais: texto(sentidos.especiais) || undefined,
      },
      defesa: numero(f.defesa) ?? base.defesa,
      testes: {
        fortitude: texto(testes.fortitude) || base.testes?.fortitude,
        reflexos: texto(testes.reflexos) || base.testes?.reflexos,
        vontade: texto(testes.vontade) || base.testes?.vontade,
      },
      pv: numero(f.pv) ?? base.pv,
      machucado: numero(f.machucado) ?? Math.floor((numero(f.pv) ?? base.pv ?? 0) / 2),
      resistencias: texto(f.resistencias) || undefined,
      vulnerabilidades: texto(f.vulnerabilidades) || undefined,
      imunidades: texto(f.imunidades) || undefined,
      atributos,
      pericias: (Array.isArray(f.pericias) ? (f.pericias as Bruta[]) : [])
        .map((p) => ({ nome: texto(p?.nome), teste: texto(p?.teste) }))
        .filter((p) => p.nome),
      deslocamento: texto(f.deslocamento) || base.deslocamento,
      acoes,
      habilidades: (Array.isArray(f.habilidades) ? (f.habilidades as Bruta[]) : [])
        .map((h) => ({ nome: texto(h?.nome), descricao: texto(h?.descricao) }))
        .filter((h) => h.nome),
    };
    if (f.pv == null) avisos.push(`Sem "pv": ficou ${ficha.pv}.`);
    if (f.defesa == null) avisos.push(`Sem "defesa": ficou ${ficha.defesa}.`);
    verificarTeste("Percepção", ficha.sentidos?.percepcao, avisos);
    verificarTeste("Iniciativa", ficha.sentidos?.iniciativa, avisos);
    verificarTeste("Fortitude", ficha.testes?.fortitude, avisos);
    verificarTeste("Reflexos", ficha.testes?.reflexos, avisos);
    verificarTeste("Vontade", ficha.testes?.vontade, avisos);
    for (const p of ficha.pericias ?? []) verificarTeste(p.nome, p.teste, avisos);

    fichas.push({
      nome,
      dados: { nome, tipo, faccao, vd, token_chave: chaveToken || (token ? basePersonagem(token) : null), ficha, nota: texto(b.nota) },
      // a mesma ficha já cadastrada: mesmo nome e mesma ligação de token (com variante, a variante conta)
      existente:
        existentes.find((e) => sem(e.nome) === sem(nome) && sem(e.token_chave ?? "") === sem(chaveToken || (token ? basePersonagem(token) : ""))) ??
        (variante ? null : existentes.find((e) => sem(e.nome) === sem(nome) && !(e.token_chave ?? "").includes(":"))) ??
        null,
      token,
      avisos,
    });
  });
  return { fichas, erros };
}

/** Exporta fichas no mesmo formato do modelo (serve de backup e de ponto de partida). */
export function exportarBestiario(entradas: EntradaBestiario[]) {
  return {
    formato: FORMATO_BESTIARIO,
    versao: 1,
    fichas: entradas.map((e) => ({
      nome: e.nome,
      tipo: e.tipo,
      faccao: e.faccao,
      vd: e.vd,
      token: e.token_chave?.split(":")[0] ?? null,
      ...(e.token_chave?.includes(":") ? { variante: e.token_chave.split(":")[1] } : {}),
      nota: e.nota || undefined,
      ...e.ficha,
    })),
  };
}
