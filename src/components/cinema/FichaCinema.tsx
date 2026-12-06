"use client";

import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel-decorative/700.css";
import "@fontsource/cormorant-garamond/700.css";
import "./cinema.css";

import { useEffect, useMemo, useRef, useState } from "react";
import { useCatalogo, useItensPersonagem, type ItemPersonagem } from "@/lib/catalogo";
import { condicoesDoPersonagem, textoPenalidade } from "@/lib/condicoes";
import { rolar } from "@/lib/dados";
import { efeitosDaFicha, espacosDoItem } from "@/lib/efeitos";
import { useEstatisticas } from "@/lib/estatisticas";
import { itensEmUso } from "@/lib/fichaAlternativa";
import { ativaveisDaFicha, campoDoRecurso, contextoDaFicha, regraDaHabilidade, type Regra } from "@/lib/habilidades";
import { usePatenteMesa } from "@/lib/patentes";
import { enviarRetrato, nomeDoTraje, useRetratos } from "@/lib/retratos";
import { useUrlArquivo } from "@/lib/quadro";
import { ATRIBUTOS, NOME_ATRIBUTO, varianteAtiva } from "@/lib/regras";
import { armaComAtivos, gastarPreparados, grauDoBonus, lerPreparados, montarTeste } from "@/lib/rolagemFicha";
import { rolagensDaFicha } from "@/lib/rolagensFicha";
import { supabase } from "@/lib/supabase";
import { TEMAS_FICHA, temaPorId, variaveisTema, type TemaFicha } from "@/lib/temasFicha";
import type { Atributo, CampoStatus, Personagem, Rolagem } from "@/lib/tipos";
import type { DadosMesa } from "@/lib/useMesa";
import { Aguia, Coroa, Divisor, Meandro, meandroCss, Moldura, Selo } from "./temas/paratus";

interface Props {
  personagem: Personagem;
  dados: DadosMesa;
  onSair: () => void;
}

const RECURSOS: { campo: CampoStatus; rotulo: string; nome: string; max: "pv_max" | "san_max" | "pe_max" | "pd_max"; cor: string; textura: string }[] = [
  { campo: "pv_atual", rotulo: "PV", nome: "Pontos de Vida", max: "pv_max", cor: "var(--c-pv)", textura: "pv" },
  { campo: "san_atual", rotulo: "SAN", nome: "Sanidade", max: "san_max", cor: "var(--c-san)", textura: "san" },
  { campo: "pe_atual", rotulo: "PE", nome: "Pontos de Esforço", max: "pe_max", cor: "var(--c-pe)", textura: "pe" },
  { campo: "pd_atual", rotulo: "PD", nome: "Pontos de Determinação", max: "pd_max", cor: "var(--c-pd)", textura: "pd" },
];

/**
 * Modo Cinema: a ficha como tela de mesa, com o tema escolhido pelo jogador.
 * Mostra sempre os valores da ficha em uso, sem nenhuma marca visual de qual ficha é.
 */
export function FichaCinema({ personagem: p, dados, onSair }: Props) {
  const tema = temaPorId(p.tema_ficha);
  const v = varianteAtiva(p);
  const f = dados.fichas.linhas.find((x) => x.personagem_id === p.id && x.variante === v);
  const d = dados.detalhes.linhas.find((x) => x.personagem_id === p.id && x.variante === v);
  const privado = dados.privados.linhas.find((x) => x.personagem_id === p.id);
  const atributos = useMemo(() => d?.atributos ?? { AGI: 0, FOR: 0, INT: 0, PRE: 0, VIG: 0 }, [d?.atributos]);
  const pericias = useMemo(() => [...(d?.pericias ?? [])].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [d?.pericias]);
  const cond = condicoesDoPersonagem(p, f);
  const est = useEstatisticas(p.mesa_id, dados.fichas.linhas, dados.detalhes.linhas).de(p);
  const { patente } = usePatenteMesa(p.mesa_id);
  const itens = useItensPersonagem(p.mesa_id, p.id);
  const { todos: catalogo } = useCatalogo(p.mesa_id);
  const porId = useMemo(() => new Map(catalogo.map((c) => [c.id, c])), [catalogo]);
  const emUso = useMemo(() => itensEmUso(itens.linhas, porId, p.ancora_ativa), [itens.linhas, porId, p.ancora_ativa]);
  const resumoDe = (i: ItemPersonagem) => (i.catalogo_id ? porId.get(i.catalogo_id)?.resumo : null) ?? i.resumo ?? "";
  const resumos = new Map(emUso.map((i) => [i.id, resumoDe(i)]));
  const ativaveis = ativaveisDaFicha(emUso, resumos);
  const ctx = contextoDaFicha(emUso, f?.nex ?? 0, atributos);
  const armas = rolagensDaFicha(emUso, porId, pericias, atributos, f?.nex ?? 0).find((g) => g.titulo === "Armas")?.itens ?? [];
  const efeitos = efeitosDaFicha(emUso, porId, atributos);

  const [ultima, setUltima] = useState<Rolagem[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pressionado, setPressionado] = useState<string | null>(null);
  const [onda, setOnda] = useState<{ id: string; k: number } | null>(null);

  // trava a rolagem da página de trás enquanto o Cinema está aberto
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onSair();
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = antes;
      window.removeEventListener("keydown", esc);
    };
  }, [onSair]);

  function marcar(id: string) {
    setPressionado(id);
    setOnda({ id, k: Date.now() });
    setTimeout(() => setPressionado((x) => (x === id ? null : x)), 300);
  }

  async function rolarTeste(id: string, titulo: string, atributo: Atributo, pericia: string | null, bonus: number) {
    marcar(id);
    setErro(null);
    const pen = cond.dados({ atributo, pericia, ataque: false, corpoACorpo: false });
    const t = montarTeste({
      atributos, atributo, pericia, bonus, penalidade: pen.n, ativaveis, preparados: lerPreparados(p.id), ctx,
      nomesPericias: pericias.map((x) => x.nome),
    });
    try {
      const r = await rolar({
        mesaId: p.mesa_id, personagemId: p.id, expressao: t.expressao,
        titulo: `${titulo}${pen.n ? ` ${textoPenalidade(pen)}` : ""}${t.nomes.length ? ` (${t.nomes.join(", ")})` : ""}`,
      });
      gastarPreparados(p.id, t.usados);
      setUltima([r]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível rolar.");
    }
  }

  async function rolarArma(k: number) {
    const a = armas[k];
    if (!a) return;
    marcar(`arma-${k}`);
    setErro(null);
    const { p: preset, usados, nomes } = armaComAtivos(a.preset, a.ataque, ativaveis, lerPreparados(p.id), ctx);
    const atributo = (preset.atributo ?? "AGI") as Atributo;
    const pen = cond.dados({ atributo, pericia: null, ataque: true, corpoACorpo: atributo === "FOR" });
    try {
      const ataque = await rolar({
        mesaId: p.mesa_id, personagemId: p.id,
        expressao: montarTeste({ atributos, atributo, pericia: null, bonus: preset.bonus, penalidade: pen.n - (preset.dadosAtaque ?? 0), ativaveis: [], preparados: [], ctx, nomesPericias: [] }).expressao,
        titulo: `${preset.titulo}: ataque${pen.n ? ` ${textoPenalidade(pen)}` : ""}${nomes.length ? ` (${nomes.join(", ")})` : ""}`,
        margem: preset.margem,
      });
      const maximo = !!preset.critMaximo && ataque.critico;
      const dano = await rolar({
        mesaId: p.mesa_id, personagemId: p.id, expressao: preset.expressao,
        titulo: `${preset.titulo}: dano${maximo ? " máximo" : ataque.critico ? " crítico" : ""}`,
        multiplicador: preset.multiplicador, critico: ataque.critico, dadosCrit: preset.dadosCrit, maximo,
      });
      gastarPreparados(p.id, usados);
      setUltima([ataque, dano]);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível rolar.");
    }
  }

  async function usarHabilidade(nome: string, regra: Regra, dadosHab: string | null) {
    setErro(null);
    const recurso = regra.recurso ?? "PE";
    const base = typeof regra.custo === "number" ? regra.custo : regra.custoMin ?? 0;
    const custo = base ? base + (recurso === "PE" ? cond.custoPE ?? 0 : 0) : 0;
    const campo = campoDoRecurso(recurso, p.usa_determinacao);
    const saldo = (p[campo] as number | null) ?? 0;
    if (custo > saldo) return setErro(`Você tem ${saldo} ${campo === "pd_atual" ? "PD" : recurso}; ${nome} custa ${custo}.`);
    const { error } = await supabase().rpc("usar_habilidade", {
      p_mesa: p.mesa_id, p_personagem: p.id, p_nome: nome, p_custo: custo,
      p_recurso: campo === "pd_atual" ? "pd" : recurso.toLowerCase(), p_detalhe: regra.limite ?? null, p_secreta: false,
    });
    if (error) return setErro(error.message);
    if (custo) await dados.ajustar(p, campo, 0);
    if (dadosHab) {
      try {
        setUltima([await rolar({ mesaId: p.mesa_id, personagemId: p.id, expressao: dadosHab, titulo: nome })]);
      } catch {
        /* a habilidade foi usada; os dados são extra */
      }
    }
  }

  const recursos = RECURSOS.filter(({ campo, max }) => {
    if (campo === "pd_atual") return f?.pd_max != null || p.usa_determinacao;
    if (p.usa_determinacao && (campo === "san_atual" || campo === "pe_atual")) return false;
    return f?.[max] != null;
  });

  const habilidades = emUso.filter((i) => i.secao === "habilidades");
  const rituais = emUso.filter((i) => i.secao === "rituais");
  const inventario = emUso.filter((i) => i.secao === "inventario");
  const carga = inventario.reduce((n, i) => n + espacosDoItem(i, efeitos.carga.espacoMeio), 0);

  return (
    <div className="cinema-raiz" style={
        {
          ...variaveisTema(tema),
          ["--meandro-painel" as string]: meandroCss(tema.cores.borda, 0.3),
          ["--meandro-h" as string]: meandroCss(tema.cores.destaque, 0.85),
          ["--meandro-v" as string]: meandroCss(tema.cores.destaque, 0.85, true),
        } as React.CSSProperties
      } role="dialog" aria-modal aria-label={`Ficha de ${p.nome} em modo Cinema`}>
      <Fundo tema={tema} />
      <Moldura />

      <div className="cinema-rolagem">
      <div className="cinema-barra-topo">
        <label className="cinema-controle">
          <span className="sr-only">Tema da ficha</span>
          <select value={tema.id} onChange={(e) => dados.atualizarPersonagem(p.id, { tema_ficha: e.target.value })} aria-label="Tema da ficha">
            {TEMAS_FICHA.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome}
              </option>
            ))}
          </select>
        </label>
        <TrocarRetrato p={p} onTrocar={(c) => dados.atualizarPersonagem(p.id, { retrato_caminho: c })} />
        <button onClick={onSair} className="cinema-controle cinema-controle-sair">
          Sair do modo Cinema
        </button>
      </div>

      <main className="cinema-grade">
        {/* ------------------------------------------------ identidade (no celular vem primeiro) */}
        <header className="cinema-identidade">
          <Coroa largura={22} className="cinema-coroa-nome" />
          <h1 className="cinema-nome">{p.nome}</h1>
          <p className="cinema-linha-classe">{[p.classe, p.trilha, p.origem].filter(Boolean).join(" · ") || "Agente"}</p>
          <Meandro altura={8} opacidade={0.7} className="cinema-meandro-classe" />
          <div className="cinema-insignias">
            <span className="cinema-nex" title="Nível de Exposição Paranormal">
              <Coroa largura={16} />
              <span className="cinema-num">{f?.nex ?? "–"}%</span>
              <span className="cinema-rot">NEX</span>
            </span>
            {patente && (
              <span className="cinema-patente">
                <span className="cinema-rot">Patente</span> {patente.nome}
              </span>
            )}
          </div>
        </header>

        {/* ------------------------------------------------ retrato */}
        <div className="cinema-centro">
          <Retrato p={p} />
        </div>

        {/* ------------------------------------------------ esquerda: atributos e perícias */}
        <section className="cinema-esquerda" aria-label="Atributos e perícias">
          <div className="cinema-painel">
            <div className="cinema-atributos" role="group" aria-label="Atributos (toque para testar)">
              {ATRIBUTOS.map((a) => (
                <span key={a} className="relative">
                  <Selo
                    valor={atributos[a] ?? 0}
                    sigla={a}
                    rotulo={`Teste de ${NOME_ATRIBUTO[a]}: ${atributos[a] ?? 0}`}
                    pressionado={pressionado === `atr-${a}`}
                    onClick={() => rolarTeste(`atr-${a}`, `Teste de ${NOME_ATRIBUTO[a]}`, a, null, 0)}
                  />
                  {onda?.id === `atr-${a}` && <span key={onda.k} className="cinema-onda" aria-hidden />}
                </span>
              ))}
            </div>
            <Divisor className="my-3" />
            <Rotulo>Perícias</Rotulo>
            <ul className="cinema-pericias">
              {pericias.map((per) => {
                const id = `per-${per.nome}`;
                const pen = cond.dados({ atributo: per.atributo, pericia: per.nome, ataque: false, corpoACorpo: false });
                const dadosN = Math.max(0, (atributos[per.atributo] ?? 0) - pen.n);
                return (
                  <li key={per.nome}>
                    <button
                      onClick={() => rolarTeste(id, per.nome, per.atributo, per.nome, per.bonus)}
                      className={`cinema-pericia ${pressionado === id ? "cinema-pressionado" : ""}`}
                      title={`${grauDoBonus(per.bonus)}${pen.n ? `; ${textoPenalidade(pen)}` : ""}`}
                    >
                      <span className="cinema-pericia-dados cinema-num" aria-label={`${dadosN || 2} dados`}>
                        {dadosN || "0"}d
                      </span>
                      <span className="cinema-pericia-nome">{per.nome}</span>
                      <span className="cinema-pericia-attr">{per.atributo}</span>
                      <span className="cinema-pericia-bonus cinema-num">{per.bonus >= 0 ? `+${per.bonus}` : per.bonus}</span>
                      {onda?.id === id && <span key={onda.k} className="cinema-onda" aria-hidden />}
                    </button>
                  </li>
                );
              })}
              {!pericias.length && <li className="cinema-vazio">Nenhuma perícia na ficha ainda.</li>}
            </ul>
          </div>
        </section>

        {/* ------------------------------------------------ direita: recursos e combate */}
        <section className="cinema-recursos" aria-label="Recursos">
          <div className="cinema-painel">
            <div className="grid gap-4">
              {recursos.map((r) => (
                <BarraRecurso
                  key={r.campo}
                  rotulo={r.rotulo}
                  nome={r.nome}
                  cor={r.cor}
                  textura={r.textura}
                  atual={(p[r.campo] as number) ?? 0}
                  max={(f?.[r.max] as number) ?? 0}
                  onDelta={(n) => dados.ajustar(p, r.campo, n)}
                />
              ))}
            </div>
            <Divisor className="my-3" />
            <dl className="cinema-combate">
              <div>
                <dt>Defesa</dt>
                <dd className="cinema-num">{est?.defesa.total ?? "–"}</dd>
              </div>
              <div>
                <dt>Deslocamento</dt>
                <dd className="cinema-num">{est?.deslocamento.texto ?? "9m"}</dd>
              </div>
              {cond.rd > 0 && (
                <div>
                  <dt>Resistência</dt>
                  <dd className="cinema-num">{cond.rd}</dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* ------------------------------------------------ direita: seções */}
        <section className="cinema-secoes" aria-label="Ataques, habilidades, rituais, inventário e anotações">
          {armas.length > 0 && (
            <Secao titulo="Ataques" aberta>
              <ul className="cinema-lista">
                {armas.map((a, k) => (
                  <li key={a.preset.id}>
                    <button onClick={() => rolarArma(k)} className={`cinema-item-rolavel ${pressionado === `arma-${k}` ? "cinema-pressionado" : ""}`}>
                      <span className="cinema-item-nome">{a.preset.titulo}</span>
                      <span className="cinema-botao-mini cinema-item-acao" aria-hidden>
                        Rolar
                      </span>
                      <span className="cinema-item-info">
                        dano {a.preset.expressao} · crítico {a.preset.margem < 20 ? `${a.preset.margem}/` : ""}×{a.preset.multiplicador}
                      </span>
                      {onda?.id === `arma-${k}` && <span key={onda.k} className="cinema-onda" aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          <Secao titulo="Habilidades" quantidade={habilidades.length}>
            <ul className="cinema-lista">
              {habilidades.map((i) => {
                const regra = regraDaHabilidade(i.nome, resumoDe(i));
                const dadosHab = regra.modo === "uso" ? regra.dados ?? resumoDe(i).match(/\d+d\d+(?:\s*\+\s*\d+(?!d))?/i)?.[0].replace(/\s/g, "") ?? null : null;
                const custo = typeof regra.custo === "number" && regra.custo ? `${regra.custo} ${regra.recurso ?? "PE"}` : regra.custo === "variavel" ? "custo variável" : null;
                return (
                  <li key={i.id} className="cinema-habilidade">
                    <p className="flex items-baseline gap-2">
                      <span className="cinema-item-nome">{i.nome}</span>
                      {custo && <span className="cinema-custo">{custo}</span>}
                      {regra.modo === "uso" && (
                        <button onClick={() => usarHabilidade(i.nome, regra, dadosHab)} className="cinema-botao-mini ml-auto">
                          Usar
                        </button>
                      )}
                    </p>
                    {resumoDe(i) && <p className="cinema-texto">{resumoDe(i)}</p>}
                  </li>
                );
              })}
              {!habilidades.length && <li className="cinema-vazio">Nenhuma habilidade ainda.</li>}
            </ul>
          </Secao>

          {rituais.length > 0 && (
            <Secao titulo="Rituais" quantidade={rituais.length}>
              <ul className="cinema-lista">
                {rituais.map((i) => {
                  const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
                  const info = [c?.dados.elemento, c?.dados.circulo ? `${c.dados.circulo}º círculo` : null, c?.dados.custo_pe ? `${c.dados.custo_pe} PE` : null]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <li key={i.id} className="cinema-habilidade">
                      <p className="flex items-baseline gap-2">
                        <span className="cinema-item-nome">{i.nome}</span>
                        {info && <span className="cinema-custo">{info}</span>}
                      </p>
                      {resumoDe(i) && <p className="cinema-texto">{resumoDe(i)}</p>}
                    </li>
                  );
                })}
              </ul>
            </Secao>
          )}

          <Secao titulo="Inventário" quantidade={inventario.length} extra={`carga ${carga}/${efeitos.carga.capacidade}`}>
            <ul className="cinema-lista cinema-lista-compacta">
              {inventario.map((i) => (
                <li key={i.id} className="flex items-baseline gap-2">
                  <span className="cinema-item-nome">{i.nome}</span>
                  {i.quantidade > 1 && <span className="cinema-custo">×{i.quantidade}</span>}
                  {i.categoria != null && <span className="cinema-custo">cat. {i.categoria}</span>}
                  <span className="cinema-custo ml-auto">{espacosDoItem(i, efeitos.carga.espacoMeio)} esp.</span>
                </li>
              ))}
              {!inventario.length && <li className="cinema-vazio">Mochila vazia.</li>}
            </ul>
          </Secao>

          <Secao titulo="Condições" quantidade={p.condicoes.length} aberta={p.condicoes.length > 0}>
            {p.condicoes.length ? (
              <ul className="cinema-tags">
                {p.condicoes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : (
              <p className="cinema-vazio">Nenhuma condição ativa.</p>
            )}
          </Secao>

          <Secao titulo="História e anotações">
            {privado?.anotacoes ? <p className="cinema-texto whitespace-pre-line">{privado.anotacoes}</p> : <p className="cinema-vazio">Nada escrito ainda (edite na ficha clássica).</p>}
          </Secao>
        </section>
      </main>
      </div>

      {(ultima || erro) && <CartaoRolagem rolagens={ultima} erro={erro} onFechar={() => { setUltima(null); setErro(null); }} />}
    </div>
  );
}

/* ------------------------------------------------------------------ peças */

function Fundo({ tema }: { tema: TemaFicha }) {
  const [semImagem, setSemImagem] = useState(false);
  const pontos = useMemo(() => {
    const pt = tema.particulas;
    if (!pt) return [];
    // posições fixas por tema (mesmas a cada visita): servem de versão parada
    let s = 7;
    const aleatorio = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: pt.quantidade }, () => ({
      esquerda: aleatorio() * 100,
      topo: aleatorio() * 100,
      tamanho: pt.tamanho[0] + aleatorio() * (pt.tamanho[1] - pt.tamanho[0]),
      opacidade: pt.opacidade[0] + aleatorio() * (pt.opacidade[1] - pt.opacidade[0]),
      duracao: pt.duracao[0] + aleatorio() * (pt.duracao[1] - pt.duracao[0]),
      atraso: -aleatorio() * pt.duracao[1],
      deriva: (aleatorio() - 0.5) * 60,
    }));
  }, [tema]);
  return (
    <div className="cinema-fundo" aria-hidden style={{ background: tema.fundo.fallback }}>
      {tema.fundo.largo && !semImagem && (
        <picture>
          {tema.fundo.alto && <source media="(max-aspect-ratio: 4/5)" srcSet={tema.fundo.alto} />}
          { }
          <img src={tema.fundo.largo} alt="" className="cinema-fundo-img" onError={() => setSemImagem(true)} />
        </picture>
      )}
      <div className="absolute inset-0" style={{ background: tema.fundo.veu }} />
      <div className="absolute inset-0" style={{ background: tema.fundo.reforco }} />
      <div className="cinema-granulado" />
      {tema.particulas && (
        <div className="absolute inset-0 overflow-hidden">
          {pontos.map((q, k) => (
            <span
              key={k}
              className="cinema-particula"
              style={{
                left: `${q.esquerda}%`,
                top: `${q.topo}%`,
                width: q.tamanho,
                height: q.tamanho,
                background: tema.particulas!.cor,
                opacity: q.opacidade,
                animationDuration: `${q.duracao}s`,
                animationDelay: `${q.atraso}s`,
                ["--deriva" as string]: `${q.deriva}px`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Retrato({ p }: { p: Personagem }) {
  const retrato = useUrlArquivo(p.retrato_caminho);
  const foto = useUrlArquivo(p.retrato_caminho ? null : p.foto_caminho);
  if (retrato)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={retrato} alt={`Retrato de ${p.nome}`} className="cinema-retrato" />
    );
  const iniciais = p.nome.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  return (
    <div className="cinema-token">
      {foto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={foto} alt={`Foto de ${p.nome}`} />
      ) : (
        <span>{iniciais}</span>
      )}
    </div>
  );
}

function TrocarRetrato({ p, onTrocar }: { p: Personagem; onTrocar: (caminho: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const { retratos, recarregar } = useRetratos(p.mesa_id, p.id);
  // o mestre pode ter importado retratos novos enquanto a ficha estava aberta
  useEffect(() => {
    if (p.retrato_caminho && !retratos.some((r) => r.caminho === p.retrato_caminho)) recarregar();
  }, [p.retrato_caminho, retratos, recarregar]);
  async function enviar(arquivo: File) {
    setEnviando(true);
    try {
      const traje = prompt("Nome do traje deste retrato (ex.: padrão, missão, disfarce):", retratos.length ? "" : "padrão");
      if (traje === null) return;
      const r = await enviarRetrato(p.mesa_id, p.id, arquivo, traje, retratos);
      onTrocar(r.caminho);
      if (r.antigos.length) await supabase().storage.from("midia").remove(r.antigos);
      await recarregar();
    } catch (e) {
      alert(`Não foi possível enviar o retrato: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setEnviando(false);
    }
  }
  const ativo = retratos.some((r) => r.caminho === p.retrato_caminho) ? p.retrato_caminho! : "";
  return (
    <>
      <label className="cinema-controle">
        <span className="sr-only">Retrato</span>
        <select
          aria-label="Retrato"
          value={enviando ? "enviando" : ativo}
          disabled={enviando}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "novo") ref.current?.click();
            else onTrocar(v);
          }}
        >
          {enviando && <option value="enviando">Enviando…</option>}
          {!ativo && !enviando && <option value="">{retratos.length ? "Escolher retrato" : "Sem retrato"}</option>}
          {retratos.map((r) => (
            <option key={r.caminho} value={r.caminho}>
              Retrato: {nomeDoTraje(r.traje)}
            </option>
          ))}
          <option value="novo">Enviar novo retrato…</option>
        </select>
      </label>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) enviar(f);
        }}
      />
    </>
  );
}

function Rotulo({ children, onClick, aberta, extra }: { children: React.ReactNode; onClick?: () => void; aberta?: boolean; extra?: React.ReactNode }) {
  const corpo = (
    <span className="cinema-rotulo-dentro">
      <span>{children}</span>
      {extra}
      {onClick && <span className={`cinema-seta ${aberta ? "cinema-seta-aberta" : ""}`} aria-hidden>›</span>}
    </span>
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-expanded={aberta} className="cinema-rotulo">
      {corpo}
    </button>
  ) : (
    <h2 className="cinema-rotulo">{corpo}</h2>
  );
}

function Secao({ titulo, quantidade, extra, aberta: inicial = false, children }: {
  titulo: string;
  quantidade?: number;
  extra?: string;
  aberta?: boolean;
  children: React.ReactNode;
}) {
  const [aberta, setAberta] = useState(inicial);
  return (
    <div className="cinema-painel cinema-secao">
      <Rotulo
        onClick={() => setAberta(!aberta)}
        aberta={aberta}
        extra={
          <span className="cinema-rotulo-extra">
            {quantidade != null && quantidade > 0 ? quantidade : ""}
            {extra ? `${quantidade ? " · " : ""}${extra}` : ""}
          </span>
        }
      >
        {titulo}
      </Rotulo>
      {aberta && <div className="mt-3">{children}</div>}
    </div>
  );
}

/** Barra em blocos chanfrados; acima de 40, cada bloco vale mais de 1 ponto. */
function BarraRecurso({ rotulo, nome, cor, textura, atual, max, onDelta }: {
  rotulo: string;
  nome: string;
  cor: string;
  textura: string;
  atual: number;
  max: number;
  onDelta: (n: number) => void;
}) {
  const blocos = Math.min(Math.max(max, 1), 40);
  const porBloco = max > 40 ? max / 40 : 1;
  const cheios = Math.max(0, Math.min(blocos, Math.ceil(atual / porBloco - 1e-9)));
  const anterior = useRef(cheios);
  const [anim, setAnim] = useState<{ tipo: "perde" | "ganha"; de: number; ate: number; k: number } | null>(null);
  useEffect(() => {
    if (anterior.current !== cheios) {
      setAnim({ tipo: cheios < anterior.current ? "perde" : "ganha", de: anterior.current, ate: cheios, k: Date.now() });
      anterior.current = cheios;
      const t = setTimeout(() => setAnim(null), 700);
      return () => clearTimeout(t);
    }
  }, [cheios]);
  return (
    <div className={`cinema-recurso ${anim?.tipo === "perde" ? "cinema-tremer" : ""}`} key={anim?.k}>
      <div className="flex items-baseline gap-2">
        <span className="cinema-recurso-rot" title={nome}>
          {rotulo}
        </span>
        <span className="cinema-num cinema-recurso-valor">
          {atual}
          <span className="cinema-recurso-max">/{max}</span>
        </span>
        <span className="ml-auto flex gap-1">
          {[-5, -1, 1, 5].map((n) => (
            <button key={n} onClick={() => onDelta(n)} className="cinema-botao-mini cinema-num" aria-label={`${n > 0 ? "Somar" : "Tirar"} ${Math.abs(n)} de ${rotulo}`}>
              {n > 0 ? `+${n}` : `−${-n}`}
            </button>
          ))}
        </span>
      </div>
      <div className="cinema-blocos" role="meter" aria-label={nome} aria-valuenow={atual} aria-valuemin={0} aria-valuemax={max}>
        {Array.from({ length: blocos }, (_, i) => {
          const cheio = i < cheios;
          let classe = "";
          let atraso = 0;
          if (anim?.tipo === "perde" && i >= anim.ate && i < anim.de) {
            classe = "cinema-bloco-perde";
            atraso = (anim.de - 1 - i) * 40; // da direita para a esquerda
          } else if (anim?.tipo === "ganha" && i >= anim.de && i < anim.ate) {
            classe = "cinema-bloco-ganha";
            atraso = (i - anim.de) * 40; // da esquerda para a direita
          }
          return (
            <span
              key={i}
              className={`cinema-bloco ${cheio ? `cinema-bloco-cheio cinema-textura-${textura}` : ""} ${classe}`}
              style={{ ["--cor" as string]: cor, animationDelay: atraso ? `${atraso}ms` : undefined }}
            />
          );
        })}
      </div>
    </div>
  );
}

function CartaoRolagem({ rolagens, erro, onFechar }: { rolagens: Rolagem[] | null; erro: string | null; onFechar: () => void }) {
  const critico = rolagens?.some((r) => r.critico || r.detalhes?.critico_aplicado);
  const fechar = useRef(onFechar);
  useEffect(() => {
    fechar.current = onFechar;
  });
  useEffect(() => {
    const t = setTimeout(() => fechar.current(), 15000);
    return () => clearTimeout(t);
  }, [rolagens]);
  return (
    <aside className={`cinema-cartao ${critico ? "cinema-cartao-critico" : ""}`} role="status" aria-live="polite" key={rolagens?.[0]?.id ?? "erro"}>
      <button onClick={onFechar} className="cinema-cartao-fechar" aria-label="Fechar resultado">
        ×
      </button>
      {critico && <Coroa largura={56} className="cinema-coroa-critico" />}
      {erro && <p className="cinema-cartao-erro">{erro}</p>}
      {rolagens?.map((r) => (
        <div key={r.id} className="cinema-cartao-linha">
          <p className="cinema-cartao-titulo">{r.titulo}</p>
          <div className="flex items-end gap-3">
            <p className="cinema-cartao-dados">
              {r.detalhes?.termos
                ?.filter((t) => t.tipo === "dados")
                .flatMap((t) => t.dados ?? [])
                .slice(0, 16)
                .map((n, i) => (
                  <span key={i} className="cinema-dado cinema-num">
                    {n}
                  </span>
                ))}
            </p>
            <p className="cinema-cartao-total cinema-num">{r.total}</p>
          </div>
          {r.critico && <p className="cinema-cartao-critico-txt">Crítico!</p>}
        </div>
      ))}
      <div className="cinema-cartao-rodape">
        <Aguia largura={40} />
      </div>
    </aside>
  );
}

/** Para a ficha clássica: lembra se o jogador deixou o Cinema aberto neste aparelho. */
export function useModoCinema(personagemId: string | null | undefined) {
  const chave = personagemId ? `paratus:cinema:${personagemId}` : null;
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    if (!chave) return;
    try {
      setLigado(localStorage.getItem(chave) === "1");
    } catch {
      /* ignora */
    }
  }, [chave]);
  function mudar(v: boolean) {
    setLigado(v);
    try {
      if (chave) localStorage.setItem(chave, v ? "1" : "0");
    } catch {
      /* ignora */
    }
  }
  return [ligado, mudar] as const;
}

