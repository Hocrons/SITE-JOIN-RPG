"use client";

import { useEffect, useState } from "react";
import { CartaoRolagem } from "./CartaoRolagem";
import { useAoVivo } from "@/lib/aoVivo";
import { useCatalogo, useItensPersonagem } from "@/lib/catalogo";
import { rolagensDaFicha } from "@/lib/rolagensFicha";
import { descreverPreset, expressaoDoTeste, expressaoValida, rolar, type Preset, type TipoPreset } from "@/lib/dados";
import { textoPenalidade, type EstadoCondicoes } from "@/lib/condicoes";
import { normalizar } from "@/lib/catalogo";
import { ATRIBUTOS, NOME_ATRIBUTO, expressaoTeste } from "@/lib/regras";
import { supabase } from "@/lib/supabase";
import type { Atributo, CampoStatus, Pericia, Personagem, Rolagem } from "@/lib/tipos";
import { aplicarPreparados, preparaveisDaFicha, type Preparado, type Preparavel, type TipoAtaque } from "@/lib/efeitos";
import { useNomeMecanica, useTextoMestre } from "@/lib/mecanicas";
import { itensEmUso } from "@/lib/fichaAlternativa";

type L<T> = T & Record<string, unknown>;

interface Props {
  mesaId: string;
  /** null = mestre rolando por si */
  personagemId: string | null;
  atributos?: Partial<Record<Atributo, number>>;
  pericias?: Pericia[];
  eMestre: boolean;
  escuro?: boolean;
  /** Condições do personagem: tiram dados dos testes e ataques. */
  condicoes?: EstadoCondicoes;
  /** Ficha alternativa em uso: poderes bloqueados e itens adormecidos não rolam. */
  fichaAlternativa?: boolean;
  /** Para gastar PE nas habilidades que se ativam antes do ataque. */
  personagem?: Personagem;
  ajustar?: (p: Personagem, campo: CampoStatus, delta: number) => Promise<void>;
}


export function Rolador({ mesaId, personagemId, atributos, pericias = [], eMestre, escuro, condicoes, fichaAlternativa, personagem, ajustar }: Props) {
  /** Penalidade das condições num teste (perícia achada pelo título do preset). */
  function penalidade(p: { atributo: Atributo | null; titulo?: string; tipo?: string }, atributoFixo?: Atributo) {
    if (!condicoes) return { n: 0, de: [] as string[] };
    const atributo = atributoFixo ?? p.atributo;
    const pericia = p.tipo === "arma" ? null : pericias.find((x) => p.titulo && normalizar(p.titulo).includes(normalizar(x.nome)))?.nome ?? null;
    return condicoes.dados({ atributo, pericia, ataque: p.tipo === "arma", corpoACorpo: p.tipo === "arma" && atributo === "FOR" });
  }
  function exprComPenalidade(a: Atributo, bonus: number, n: number) {
    return n ? expressaoTeste((atributos?.[a] ?? 0) - n, bonus) : expressaoDoTeste(atributos, a, bonus);
  }
  const [expr, setExpr] = useState("");
  const [secreta, setSecreta] = useState(false);
  const [ultimos, setUltimos] = useState<Rolagem[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [rolando, setRolando] = useState(false);
  const [organizando, setOrganizando] = useState(false);
  const [editando, setEditando] = useState<Partial<Preset> | null>(null);

  const feed = useAoVivo<L<Rolagem>>("rolagens", mesaId, {
    chave: (r) => String(r.id),
    ordenar: (a, b) => b.id - a.id,
    limite: { coluna: "id", n: 40 },
  });
  const todosPresets = useAoVivo<L<Preset>>("presets_dados", mesaId, {
    chave: (p) => String(p.id),
    ordenar: (a, b) => a.ordem - b.ordem || a.titulo.localeCompare(b.titulo),
  });
  const presets = todosPresets.linhas.filter((p) => (p.personagem_id ?? null) === personagemId);

  // rolagens que saem sozinhas da ficha (armas com modificações, rituais, itens e poderes com dados)
  const itensFicha = useItensPersonagem(personagemId ? mesaId : null, personagemId);
  const { todos: catalogo } = useCatalogo(personagemId ? mesaId : null);
  const porIdCat = new Map(catalogo.map((c) => [c.id, c]));
  const emUso = personagemId ? itensEmUso(itensFicha.linhas, porIdCat, !!fichaAlternativa) : [];
  const daFicha = personagemId ? rolagensDaFicha(emUso, porIdCat, pericias, atributos) : [];
  const preparaveis = personagemId ? preparaveisDaFicha(emUso) : [];

  // habilidades pagas antes do ataque (ficam guardadas neste aparelho até o ataque sair)
  const chavePrep = personagemId ? `paratus:preparados:${personagemId}` : null;
  const [preparados, setPreparadosEstado] = useState<Preparado[]>([]);
  useEffect(() => {
    if (!chavePrep) return;
    try {
      const salvo = JSON.parse(localStorage.getItem(chavePrep) ?? "[]");
      if (Array.isArray(salvo)) setPreparadosEstado(salvo);
    } catch {
      /* sem armazenamento: fica só na memória */
    }
  }, [chavePrep]);
  function setPreparados(f: (l: Preparado[]) => Preparado[]) {
    setPreparadosEstado((l) => {
      const n = f(l);
      try {
        if (chavePrep) localStorage.setItem(chavePrep, JSON.stringify(n));
      } catch {
        /* ignora */
      }
      return n;
    });
  }
  // se a habilidade saiu da ficha, o preparado some (sem devolver: o PE já foi gasto na mesa)
  const prepValidos = preparados.filter((p) => preparaveis.some((d) => d.id === p.id));
  const [pagando, setPagando] = useState<string | null>(null);

  async function preparar(d: Preparavel) {
    if (!personagem) return;
    const campo: Preparado["campo"] = personagem.usa_determinacao ? "pd_atual" : "pe_atual";
    // ações sem custo (Mirar) não passam pelo PE
    if (!d.custo) {
      setPreparados((l) => (l.some((x) => x.id === d.id) ? l : [...l, { id: d.id, vezes: 1, pago: 0, campo: "pe_atual" }]));
      return;
    }
    if (!ajustar) return;
    const custo = d.custo + (condicoes?.custoPE ?? 0);
    const saldo = (personagem[campo] as number | null) ?? 0;
    const sigla = campo === "pd_atual" ? "PD" : "PE";
    if (saldo < custo) return setErro(`Você tem ${saldo} ${sigla}; ${d.nome} custa ${custo}.`);
    setErro(null);
    setPagando(d.id);
    try {
      await ajustar(personagem, campo, -custo);
      setPreparados((l) => {
        const ja = l.find((x) => x.id === d.id);
        return ja
          ? l.map((x) => (x.id === d.id ? { ...x, vezes: x.vezes + 1, pago: x.pago + custo } : x))
          : [...l, { id: d.id, vezes: 1, pago: custo, campo }];
      });
    } finally {
      setPagando(null);
    }
  }

  async function desfazer(p: Preparado) {
    setPreparados((l) => l.filter((x) => x.id !== p.id));
    if (personagem && ajustar && p.pago) await ajustar(personagem, p.campo, p.pago);
  }

  /** Preset da arma com o que está preparado para ela. */
  function comPreparados(p: Preset, ataque: TipoAtaque | undefined) {
    if (!ataque || !prepValidos.length) return { p, usados: [] as string[], nomes: [] as string[] };
    const a = aplicarPreparados(prepValidos, preparaveis, ataque);
    if (!a.usados.length) return { p, usados: [], nomes: [] };
    return {
      p: { ...p, margem: Math.max(2, p.margem - a.margem), multiplicador: p.multiplicador + a.multiplicador },
      usados: a.usados,
      nomes: a.nomes,
    };
  }
  const totalFicha = daFicha.reduce((n, g) => n + g.itens.length, 0);
  const [abaPresets, setAbaPresets] = useState<"ficha" | "meus">("ficha");
  const mostrarFicha = !!personagemId && abaPresets === "ficha";

  async function chamar(pedido: Parameters<typeof rolar>[0]): Promise<Rolagem> {
    const r = await rolar({ ...pedido, secreta });
    feed.setLinhas((l) => (l.some((x) => x.id === r.id) ? l : [r as L<Rolagem>, ...l]));
    return r;
  }

  /** Rola uma ou mais coisas em sequência e mostra todas no topo. */
  async function executar(...passos: ((anteriores: Rolagem[]) => Parameters<typeof rolar>[0])[]): Promise<Rolagem[]> {
    setErro(null);
    setRolando(true);
    const feitos: Rolagem[] = [];
    try {
      for (const passo of passos) feitos.push(await chamar(passo(feitos)));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível rolar.");
    } finally {
      setUltimos(feitos);
      setRolando(false);
    }
    return feitos;
  }

  const base = { mesaId, personagemId };

  async function rolarPreset(p: Preset, usados: string[] = []) {
    const pen = penalidade(p);
    const teste = () => ({
      ...base,
      expressao: exprComPenalidade((p.atributo ?? "AGI") as Atributo, p.bonus, pen.n),
      titulo: `${p.tipo === "arma" ? `${p.titulo}: ataque` : p.titulo}${pen.n ? ` ${textoPenalidade(pen)}` : ""}`,
      margem: p.margem,
    });
    if (p.tipo === "teste") return executar(teste);
    if (p.tipo === "arma") {
      // ataque + dano num toque só; se o ataque critar, o dano já sai crítico
      const feitos = await executar(teste, ([ataque]) => {
        const maximo = !!p.critMaximo && ataque.critico;
        return {
          ...base,
          expressao: p.expressao,
          titulo: `${p.titulo}: dano${maximo ? " máximo" : ataque.critico ? " crítico" : ""}`,
          multiplicador: p.multiplicador,
          critico: ataque.critico,
          dadosCrit: p.dadosCrit,
          maximo,
        };
      });
      // o ataque saiu: o que estava preparado foi usado
      if (feitos.length && usados.length) setPreparados((l) => l.filter((x) => !usados.includes(x.id)));
      return feitos;
    }
    if (p.tipo === "dano") return executar(() => ({ ...base, expressao: p.expressao, titulo: p.titulo, multiplicador: p.multiplicador }));
    return executar(() => ({ ...base, expressao: p.expressao, titulo: p.titulo }));
  }

  function rolarDanoCritico(p: Preset) {
    return executar(() => ({
      ...base,
      expressao: p.expressao,
      titulo: `${p.titulo}: ${p.critMaximo ? "dano máximo" : "dano crítico"}`,
      multiplicador: p.multiplicador,
      critico: true,
      dadosCrit: p.dadosCrit,
      maximo: !!p.critMaximo,
    }));
  }

  async function mover(p: Preset, dir: -1 | 1) {
    const i = presets.findIndex((x) => x.id === p.id);
    const j = i + dir;
    if (j < 0 || j >= presets.length) return;
    const nova = [...presets];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    todosPresets.setLinhas((l) => l.map((x) => {
      const k = nova.findIndex((n) => n.id === x.id);
      return k >= 0 ? { ...x, ordem: k } : x;
    }));
    await Promise.all(nova.map((n, k) => supabase().from("presets_dados").update({ ordem: k }).eq("id", n.id)));
  }

  async function apagar(p: Preset) {
    if (!confirm(`Apagar o preset "${p.titulo}"?`)) return;
    const { error } = await supabase().from("presets_dados").delete().eq("id", p.id);
    if (error) alert(error.message);
  }

  // estilos dos dois temas
  const t = escuro
    ? {
        painel: "painel",
        titulo: "text-ouro-claro",
        sutil: "text-nevoa/55",
        borda: "border-ouro/25",
        chip: "border border-ouro/30 text-ouro-claro hover:bg-ouro/10",
        input: "rounded-sm border border-ouro/30 bg-noite px-3 py-2 text-nevoa placeholder:text-nevoa/35",
      }
    : {
        painel: "folha",
        titulo: "text-marinho",
        sutil: "text-tinta-suave",
        borda: "border-ouro-escuro/25",
        chip: "border border-ouro-escuro/40 text-marinho hover:bg-ouro-claro/30",
        input: "campo",
      };

  return (
    <div className="grid min-w-0 gap-4 [&>*]:min-w-0">
      {/* Resultado mais recente (ataque e dano aparecem juntos) */}
      {ultimos.length > 0 && (
        <section aria-live="polite" aria-label="Último resultado" className="grid gap-2">
          {ultimos.map((r) => (
            <CartaoRolagem key={r.id} r={r} escuro={escuro} destaque />
          ))}
        </section>
      )}
      {erro && <p className="rounded-sm border border-pv/40 bg-pv/10 p-2 text-sm text-pv-vivo">{erro}</p>}

      {condicoes && <AvisoCondicoes c={condicoes} escuro={escuro} />}

      {/* Rolagem livre + testes */}
      <section className={`${t.painel} grid gap-3 p-4`}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!expressaoValida(expr)) return setErro("Use a notação de dados, por exemplo 2d6+3 ou 1d20+5.");
            executar(() => ({ ...base, expressao: expr }));
          }}
        >
          <input
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="2d6+1d8+3"
            aria-label="Dados para rolar"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            className={`numeros min-w-0 flex-1 text-lg ${t.input}`}
          />
          <button className="botao-ouro px-5" disabled={!expr || rolando}>
            Rolar
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {["1d20", "1d6", "2d6", "1d8", "1d10", "1d12", "1d100"].map((d) => (
            <button key={d} type="button" onClick={() => executar(() => ({ ...base, expressao: d }))} className={`numeros rounded-sm px-2.5 py-1 ${t.chip}`} disabled={rolando}>
              {d}
            </button>
          ))}
        </div>

        {atributos && (
          <div>
            <p className={`mb-1.5 text-sm italic ${t.sutil}`}>
              Teste de atributo: d20 iguais ao atributo, fica o maior. Com 0, rola 2d20 e fica o menor.
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {ATRIBUTOS.map((a) => (
                <button
                  key={a}
                  type="button"
                  title={NOME_ATRIBUTO[a]}
                  onClick={() => {
                    const pen = penalidade({ atributo: a });
                    executar(() => ({
                      ...base,
                      expressao: exprComPenalidade(a, 0, pen.n),
                      titulo: `Teste de ${NOME_ATRIBUTO[a]}${pen.n ? ` ${textoPenalidade(pen)}` : ""}`,
                    }));
                  }}
                  className={`flex flex-col items-center rounded-sm py-1.5 ${t.chip}`}
                  disabled={rolando}
                >
                  <span className="titulo text-sm">{a}</span>
                  <span className="numeros text-lg leading-none">{atributos[a] ?? 0}d20</span>
                  {penalidade({ atributo: a }).n > 0 && (
                    <span className="numeros text-xs text-pv-vivo">–{penalidade({ atributo: a }).n}d</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        <label className={`flex items-center gap-2 ${t.sutil}`}>
          <input type="checkbox" checked={secreta} onChange={(e) => setSecreta(e.target.checked)} className="h-4 w-4 accent-[#b8912f]" />
          {eMestre ? "Rolagem secreta (só você vê)" : "Rolar só para o mestre"}
        </label>
      </section>

      {/* Presets */}
      <section className={`${t.painel} p-4`}>
        {personagemId && (
          <div className={`mb-3 grid grid-cols-2 overflow-hidden rounded-sm border ${t.borda}`} role="tablist" aria-label="Presets">
            {(["ficha", "meus"] as const).map((a) => (
              <button
                key={a}
                role="tab"
                aria-selected={abaPresets === a}
                onClick={() => setAbaPresets(a)}
                className={`titulo py-1.5 ${
                  abaPresets === a ? (escuro ? "bg-ouro/90 text-marinho" : "bg-marinho text-pergaminho-claro") : t.titulo
                }`}
              >
                {a === "ficha" ? "Da ficha" : "Meus presets"}{" "}
                <span className="numeros text-sm opacity-75">{a === "ficha" ? totalFicha : presets.length}</span>
              </button>
            ))}
          </div>
        )}
        {mostrarFicha ? (
          <div className="grid min-w-0 gap-3">
            {preparaveis.length > 0 && (
              <AntesDoAtaque
                defs={preparaveis}
                preparados={prepValidos}
                custoExtra={condicoes?.custoPE ?? 0}
                sigla={personagem?.usa_determinacao ? "PD" : "PE"}
                saldo={personagem ? ((personagem.usa_determinacao ? personagem.pd_atual : personagem.pe_atual) ?? 0) : null}
                podePagar={!!personagem && !!ajustar}
                pagando={pagando}
                onUsar={preparar}
                onDesfazer={desfazer}
                escuro={escuro}
              />
            )}
            {daFicha.map((g) => (
              <div key={g.titulo} className="min-w-0">
                <h3 className={`titulo mb-0.5 text-sm ${t.sutil}`}>{g.titulo}</h3>
                <ul className={`divide-y ${escuro ? "divide-ouro/10" : "divide-ouro-escuro/15"}`}>
                  {g.itens.map(({ preset: original, nota, ataque, municao, aviso }) => {
                    const { p, usados, nomes } = comPreparados(original, ataque);
                    return (
                    <li key={p.id} className="flex items-center gap-2 py-1.5">
                      <button onClick={() => rolarPreset(p, usados)} disabled={rolando} className="min-w-0 flex-1 text-left">
                        <span className={`titulo block truncate ${t.titulo}`}>{p.titulo}</span>
                        <span className={`line-clamp-2 text-sm italic ${t.sutil}`}>
                          {descreverPreset(p)}
                          {nota ? ` (${nota})` : ""}
                        </span>
                        {municao && (
                          <span className={`block text-sm ${municao.falta ? "font-semibold text-pv-vivo" : escuro ? "text-nevoa/75" : "text-tinta"}`}>
                            {municao.falta ? "⚠ " : ""}
                            {municao.texto}
                          </span>
                        )}
                        {aviso && <span className={`block text-sm italic ${t.sutil}`}>{aviso}</span>}
                        {nomes.length > 0 && (
                          <span className={`block text-sm font-semibold ${escuro ? "text-ouro-claro" : "text-marinho"}`}>
                            Entra neste ataque: {nomes.join(", ")}
                          </span>
                        )}
                        {(p.tipo === "arma" || p.tipo === "teste") && penalidade(p).n > 0 && (
                          <span className="block text-sm text-pv-vivo">{textoPenalidade(penalidade(p))} no ataque</span>
                        )}
                        {g.titulo === "Rituais" && !!condicoes?.custoPE && (
                          <span className="block text-sm text-pv-vivo">+{condicoes.custoPE} PE (alquebrado)</span>
                        )}
                      </button>
                      {p.tipo === "arma" && (
                        <button
                          onClick={() => rolarDanoCritico(p)}
                          disabled={rolando}
                          className={`shrink-0 rounded-sm px-2 py-1 text-sm ${t.chip}`}
                          title="Rolar só o dano, já como crítico"
                        >
                          crítico
                        </button>
                      )}
                      <button
                        onClick={() => {
                          const { id: _id, ...resto } = p;
                          void _id;
                          setEditando({ ...resto });
                          setAbaPresets("meus");
                        }}
                        className={`shrink-0 rounded-sm px-2 py-1 text-sm ${t.chip}`}
                        title="Copiar para Meus presets e ajustar"
                        aria-label={`Copiar ${p.titulo} para meus presets`}
                      >
                        ✎
                      </button>
                    </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {totalFicha === 0 && (
              <p className={`py-1 italic ${t.sutil}`}>
                Armas, rituais e itens com dados que você adicionar na aba Itens aparecem aqui prontos para rolar, já com as
                modificações e maldições.
              </p>
            )}
          </div>
        ) : (
        <>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 className={`titulo text-lg ${t.titulo}`}>{eMestre ? "Presets do mestre" : "Seus presets"}</h2>
          {presets.length > 0 && (
            <button onClick={() => setOrganizando((x) => !x)} className={`text-sm underline underline-offset-2 ${t.sutil}`}>
              {organizando ? "Pronto" : "Organizar"}
            </button>
          )}
        </div>
        <ul className={`divide-y ${escuro ? "divide-ouro/10" : "divide-ouro-escuro/15"}`}>
          {presets.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 py-1.5">
              <button
                onClick={() => !organizando && rolarPreset(p)}
                disabled={rolando || organizando}
                className="min-w-0 flex-1 text-left disabled:cursor-default"
              >
                <span className={`titulo block truncate ${t.titulo}`}>{p.titulo}</span>
                <span className={`block truncate text-sm italic ${t.sutil}`}>{descreverPreset(p)}</span>
              </button>
              {organizando ? (
                <span className="flex shrink-0 gap-1">
                  <button onClick={() => mover(p, -1)} disabled={i === 0} className={`rounded-sm px-2 py-1 disabled:opacity-30 ${t.chip}`} aria-label={`Subir ${p.titulo}`}>
                    ↑
                  </button>
                  <button onClick={() => mover(p, 1)} disabled={i === presets.length - 1} className={`rounded-sm px-2 py-1 disabled:opacity-30 ${t.chip}`} aria-label={`Descer ${p.titulo}`}>
                    ↓
                  </button>
                  <button onClick={() => setEditando(p)} className={`rounded-sm px-2 py-1 ${t.chip}`} aria-label={`Editar ${p.titulo}`}>
                    ✎
                  </button>
                  <button onClick={() => apagar(p)} className="rounded-sm px-2 py-1 text-pv-vivo" aria-label={`Apagar ${p.titulo}`}>
                    ×
                  </button>
                </span>
              ) : p.tipo === "dano" || p.tipo === "arma" ? (
                <button
                  onClick={() => rolarDanoCritico(p)}
                  disabled={rolando}
                  className={`shrink-0 rounded-sm px-2 py-1 text-sm ${t.chip}`}
                  title="Rolar só o dano, já como crítico"
                >
                  crítico
                </button>
              ) : (
                <span className={`shrink-0 text-xl ${t.sutil}`} aria-hidden>
                  ⚀
                </span>
              )}
            </li>
          ))}
          {presets.length === 0 && (
            <li className={`py-2 italic ${t.sutil}`}>
              Salve as rolagens que você usa sempre, como “Katana” ou “Furtividade”, e role com um toque.
            </li>
          )}
        </ul>
        <button
          onClick={() =>
            setEditando({ titulo: "", tipo: atributos ? "teste" : "livre", atributo: "AGI", bonus: 0, margem: 20, multiplicador: 2, expressao: "" })
          }
          className={`mt-2 w-full rounded-sm border border-dashed py-2 ${escuro ? "border-ouro/40 text-ouro-claro" : "border-ouro-escuro/60 text-marinho"}`}
        >
          + Novo preset
        </button>
        </>
        )}
      </section>

      {/* Perícias da ficha */}
      {pericias.length > 0 && atributos && (
        <section className={`${t.painel} p-4`}>
          <h2 className={`titulo mb-2 text-lg ${t.titulo}`}>Perícias</h2>
          <div className="flex flex-wrap gap-1.5">
            {[...pericias]
              .sort((a, b) => a.nome.localeCompare(b.nome))
              .map((per) => (
                <button
                  key={per.nome}
                  onClick={() => {
                    const pen = condicoes ? condicoes.dados({ atributo: per.atributo, pericia: per.nome }) : { n: 0, de: [] };
                    executar(() => ({
                      ...base,
                      expressao: exprComPenalidade(per.atributo, per.bonus, pen.n),
                      titulo: `${per.nome}${pen.n ? ` ${textoPenalidade(pen)}` : ""}`,
                    }));
                  }}
                  className={`rounded-sm px-2.5 py-1 ${t.chip}`}
                  disabled={rolando}
                >
                  {per.nome} <span className="numeros opacity-70">{per.bonus >= 0 ? `+${per.bonus}` : per.bonus}</span>
                </button>
              ))}
          </div>
        </section>
      )}

      {/* Feed da mesa */}
      <section aria-label="Rolagens da mesa">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className={`titulo text-lg ${t.titulo}`}>Rolagens da mesa</h2>
          {eMestre && feed.linhas.length > 0 && (
            <button
              onClick={async () => {
                if (!confirm("Apagar todo o histórico de rolagens da mesa?")) return;
                const { error } = await supabase().from("rolagens").delete().eq("mesa_id", mesaId);
                if (error) alert(error.message);
                else feed.setLinhas([]);
              }}
              className={`text-sm underline underline-offset-2 ${t.sutil}`}
            >
              Limpar histórico
            </button>
          )}
        </div>
        <div className="grid gap-2">
          {feed.linhas.map((r) => (
            <CartaoRolagem key={r.id} r={r} escuro={escuro} />
          ))}
          {feed.linhas.length === 0 && <p className={`italic ${t.sutil}`}>Ninguém rolou nada ainda.</p>}
        </div>
      </section>

      {editando && (
        <EditorPreset
          inicial={editando}
          mesaId={mesaId}
          personagemId={personagemId}
          ordem={presets.length}
          temAtributos={!!atributos}
          onFechar={() => setEditando(null)}
        />
      )}
    </div>
  );
}

const TIPOS: { id: TipoPreset; nome: string; ajuda: string }[] = [
  { id: "teste", nome: "Teste", ajuda: "Atributo + bônus de perícia (ex.: Furtividade)." },
  { id: "arma", nome: "Arma", ajuda: "Um toque rola o ataque e o dano. Se o ataque critar, o dano já sai crítico." },
  { id: "dano", nome: "Dano", ajuda: "Só os dados de dano." },
  { id: "livre", nome: "Livre", ajuda: "Qualquer combinação de dados." },
];

function EditorPreset({
  inicial, mesaId, personagemId, ordem, temAtributos, onFechar,
}: {
  inicial: Partial<Preset>;
  mesaId: string;
  personagemId: string | null;
  ordem: number;
  temAtributos: boolean;
  onFechar: () => void;
}) {
  const [p, setP] = useState<Partial<Preset>>(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const mecanica = useNomeMecanica("ficha_alternativa");
  const mestreMec = useTextoMestre("ficha_alternativa");
  const tipos = temAtributos ? TIPOS : TIPOS.filter((x) => x.id === "dano" || x.id === "livre");
  const usaAtributo = p.tipo === "teste" || p.tipo === "arma";
  const usaExpressao = p.tipo !== "teste";
  const usaMult = p.tipo === "arma" || p.tipo === "dano";

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!p.titulo?.trim()) return setErro("Dê um título ao preset.");
    if (usaExpressao && !expressaoValida(p.expressao ?? "")) return setErro("Dados inválidos. Exemplo: 1d10+2.");
    const linha = {
      mesa_id: mesaId,
      personagem_id: personagemId,
      titulo: p.titulo.trim(),
      tipo: p.tipo,
      expressao: usaExpressao ? (p.expressao ?? "").replace(/\s/g, "") : "",
      atributo: usaAtributo ? p.atributo : null,
      bonus: usaAtributo ? p.bonus ?? 0 : 0,
      margem: p.margem ?? 20,
      multiplicador: p.multiplicador ?? 2,
    };
    const q = p.id
      ? supabase().from("presets_dados").update(linha).eq("id", p.id)
      : supabase().from("presets_dados").insert({ ...linha, ordem });
    const { error } = await q;
    if (error) return setErro(error.message);
    onFechar();
  }

  const n = (v: string) => {
    const x = parseInt(v, 10);
    return Number.isNaN(x) ? 0 : x;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-tinta/50 sm:items-center" role="dialog" aria-modal aria-label="Preset de dados">
      <form onSubmit={salvar} className="folha folha-solida w-full max-w-md p-4 text-tinta">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="titulo text-xl text-marinho">{p.id ? "Editar preset" : "Novo preset"}</h2>
          <button type="button" onClick={onFechar} className="px-2 text-2xl leading-none text-tinta-suave" aria-label="Fechar">
            ×
          </button>
        </div>
        <label className="grid gap-0.5 text-sm">
          <span className="text-tinta-suave">Título</span>
          <input className="campo text-lg" value={p.titulo ?? ""} onChange={(e) => setP({ ...p, titulo: e.target.value })} placeholder="Katana" />
        </label>

        <div className={`segmentos mt-3 ${tipos.length === 4 ? "" : "!grid-cols-2"}`} role="radiogroup" aria-label="Tipo">
          {tipos.map((x) => (
            <button
              type="button"
              key={x.id}
              role="radio"
              aria-checked={p.tipo === x.id}
              onClick={() => setP({ ...p, tipo: x.id })}
              className={p.tipo === x.id ? "!bg-marinho !text-ouro-claro" : ""}
            >
              {x.nome}
            </button>
          ))}
        </div>
        <p className="mt-1 text-sm italic text-tinta-suave">{TIPOS.find((x) => x.id === p.tipo)?.ajuda}</p>

        {usaAtributo && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <label className="grid gap-0.5 text-sm">
              <span className="text-tinta-suave">Atributo</span>
              <select className="campo" value={p.atributo ?? "AGI"} onChange={(e) => setP({ ...p, atributo: e.target.value as Atributo })}>
                {ATRIBUTOS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="grid gap-0.5 text-sm">
              <span className="text-tinta-suave">Bônus</span>
              <input className="campo numeros" inputMode="numeric" value={p.bonus ?? 0} onChange={(e) => setP({ ...p, bonus: n(e.target.value) })} />
            </label>
            <label className="grid gap-0.5 text-sm">
              <span className="text-tinta-suave">Crítico em</span>
              <input className="campo numeros" inputMode="numeric" value={p.margem ?? 20} onChange={(e) => setP({ ...p, margem: n(e.target.value) || 20 })} />
            </label>
          </div>
        )}

        {usaExpressao && (
          <div className={`mt-3 grid gap-2 ${usaMult ? "grid-cols-[1fr_6rem]" : ""}`}>
            <label className="grid gap-0.5 text-sm">
              <span className="text-tinta-suave">{p.tipo === "livre" ? "Dados" : "Dados de dano"}</span>
              <input
                className="campo numeros"
                value={p.expressao ?? ""}
                placeholder={p.tipo === "livre" ? "3d20+5" : "1d10+2"}
                autoCapitalize="none"
                onChange={(e) => setP({ ...p, expressao: e.target.value })}
              />
            </label>
            {usaMult && (
              <label className="grid gap-0.5 text-sm">
                <span className="text-tinta-suave">Multiplicador</span>
                <input className="campo numeros" inputMode="numeric" value={p.multiplicador ?? 2} onChange={(e) => setP({ ...p, multiplicador: n(e.target.value) || 2 })} />
              </label>
            )}
          </div>
        )}
        {usaAtributo && (
          <p className="mt-2 text-sm italic text-tinta-suave">{mestreMec?.textos.atributoRolador ?? mecanica.texto("atributoRolador")}</p>
        )}

        {erro && <p className="mt-2 text-sm text-pv">{erro}</p>}
        <div className="mt-4 flex justify-end gap-3">
          <button type="button" onClick={onFechar} className="px-3 py-2 text-tinta-suave underline">
            Cancelar
          </button>
          <button className="botao-ouro px-5 py-2">Salvar preset</button>
        </div>
      </form>
    </div>
  );
}

/** Habilidades pagas antes de atacar (margem de ameaça, multiplicador). */
function AntesDoAtaque({
  defs, preparados, custoExtra, sigla, saldo, podePagar, pagando, onUsar, onDesfazer, escuro,
}: {
  defs: Preparavel[];
  preparados: Preparado[];
  custoExtra: number;
  sigla: string;
  saldo: number | null;
  podePagar: boolean;
  pagando: string | null;
  onUsar: (d: Preparavel) => void;
  onDesfazer: (p: Preparado) => void;
  escuro?: boolean;
}) {
  const sutil = escuro ? "text-nevoa/60" : "text-tinta-suave";
  const forte = escuro ? "text-ouro-claro" : "text-marinho";
  return (
    <div className={`rounded-sm border p-3 ${escuro ? "border-ouro/30 bg-ouro/5" : "border-ouro-escuro/30 bg-ouro-claro/15"}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className={`titulo ${forte}`}>Antes de atacar</h3>
        {saldo != null && (
          <span className={`numeros text-sm ${sutil}`}>
            {sigla} {saldo}
          </span>
        )}
      </div>
      <p className={`text-sm italic ${sutil}`}>Toque para usar. O efeito entra no próximo ataque que valer e some depois dele.</p>
      <ul className="mt-2 grid gap-2">
        {defs.map((d) => {
          const p = preparados.find((x) => x.id === d.id);
          const custo = d.custo ? d.custo + custoExtra : 0;
          const efeito = [
            d.margem ? `+${d.margem[Math.min(p ? p.vezes : 1, d.margem.length) - 1]} na margem` : null,
            d.multiplicador ? `+${d.multiplicador} no multiplicador` : null,
          ]
            .filter(Boolean)
            .join(", ");
          const podeMais = !p || p.vezes < d.maxVezes;
          return (
            <li key={d.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <span className={`titulo block ${forte}`}>
                  {d.nome}
                  {p && <span className="ml-1.5 text-sm font-normal">{p.vezes > 1 ? `pronto ×${p.vezes}` : "pronto"}</span>}
                </span>
                <span className={`block text-sm ${sutil}`}>
                  {efeito} no {d.textoVale}
                  {d.requisito ? `. ${d.requisito}.` : "."}
                </span>
              </div>
              {p && (
                <button
                  onClick={() => onDesfazer(p)}
                  className={`shrink-0 px-1 text-sm underline underline-offset-2 ${sutil}`}
                  title={p.pago ? `Devolve ${p.pago} ${sigla}` : "Cancela"}
                >
                  Desfazer
                </button>
              )}
              {podeMais && (
                <button
                  onClick={() => onUsar(d)}
                  disabled={(!!custo && !podePagar) || pagando === d.id || (saldo != null && saldo < custo)}
                  className={`numeros shrink-0 rounded-sm px-2.5 py-1 text-sm disabled:opacity-40 ${
                    p ? (escuro ? "border border-ouro/40 text-ouro-claro" : "border border-marinho/40 text-marinho") : "botao-ouro"
                  }`}
                >
                  {pagando === d.id ? "…" : !custo ? d.nome : p ? `+1 vez (${custo} ${sigla})` : `Usar (${custo} ${sigla})`}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Lembrete do que as condições estão mudando nas rolagens. */
function AvisoCondicoes({ c, escuro }: { c: EstadoCondicoes; escuro?: boolean }) {
  const linhas: string[] = [];
  const geral = c.dados({ atributo: null });
  if (geral.n) linhas.push(`Todos os testes: –${geral.n}d (${geral.de.join(", ")}).`);
  const porAtr = new Map<string, Atributo[]>();
  for (const a of ATRIBUTOS) {
    const p = c.dados({ atributo: a });
    if (p.n > geral.n) {
      const k = `–${p.n}d (${p.de.join(", ")})`;
      porAtr.set(k, [...(porAtr.get(k) ?? []), a]);
    }
  }
  for (const [k, as] of porAtr) linhas.push(`Testes de ${as.join(", ")}: ${k}.`);
  const ataque = c.dados({ atributo: null, ataque: true });
  if (ataque.n > geral.n) linhas.push(`Ataques: –${ataque.n}d (${ataque.de.join(", ")}).`);
  const cac = c.dados({ atributo: null, ataque: true, corpoACorpo: true });
  if (cac.n > ataque.n) linhas.push(`Ataques corpo a corpo: –${cac.n}d (${cac.de.join(", ")}).`);
  if (c.custoPE) linhas.push(`Rituais e habilidades custam +${c.custoPE} PE.`);
  if (c.acoes) linhas.push(c.acoes.tipo === "nenhuma" ? `Sem ações (${c.acoes.de}).` : c.acoes.tipo === "uma" ? `Só uma ação padrão ou de movimento (${c.acoes.de}).` : `Só ações mentais (${c.acoes.de}).`);
  if (!linhas.length) return null;
  return (
    <section
      className={`rounded-sm border px-3 py-2 text-sm ${escuro ? "border-sangue-vivo/50 bg-sangue/20 text-nevoa" : "border-sangue-vivo/50 bg-sangue/10 text-tinta"}`}
      aria-label="Condições nas rolagens"
    >
      <p className="titulo">As condições já entram nas rolagens</p>
      <ul className="mt-0.5 list-disc pl-5">
        {linhas.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </section>
  );
}
