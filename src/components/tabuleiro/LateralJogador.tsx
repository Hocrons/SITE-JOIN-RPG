"use client";

import { IconeAlternativa } from "@/components/IconeAlternativa";
import { Condicoes } from "@/components/Condicoes";
import { camposVisiveis } from "@/components/FichaCompleta";
import { IconeArma } from "@/components/IconeArma";
import { Rolador } from "@/components/Rolador";
import { categoriaDaArma, useCatalogo, useItensPersonagem } from "@/lib/catalogo";
import { condicoesDoPersonagem } from "@/lib/condicoes";
import { calcularEstatisticas } from "@/lib/estatisticas";
import { itensEmUso } from "@/lib/fichaAlternativa";
import { fichaAtiva, pct } from "@/lib/regras";
import type { Ficha, Personagem } from "@/lib/tipos";
import type { DadosMesa } from "@/lib/useMesa";
import { useNomeMecanica } from "@/lib/mecanicas";

export interface AlcanceEscolhido {
  id: string;
  metros: number;
  rotulo: string;
}

const METROS: Record<string, number> = { curto: 9, medio: 18, longo: 36, extremo: 90, toque: 1.5, adjacente: 1.5 };
const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Alcance em metros a partir do texto do livro ("Curto", "Médio"…); corpo a corpo sem alcance = adjacente. */
export function metrosDoAlcance(alcance: unknown, corpoACorpo: boolean): number | null {
  const a = sem(String(alcance ?? ""));
  for (const [k, m] of Object.entries(METROS)) if (a.startsWith(k)) return m;
  const n = Number(a.replace(",", ".").match(/[\d.]+/)?.[0]);
  if (a.includes("m") && Number.isFinite(n) && n > 0) return n;
  if (!a && corpoACorpo) return 1.5;
  return null;
}

/**
 * Painel do jogador ao lado do mapa: status, defesa, condições, o alcance das
 * armas e rituais (mostra a área no mapa) e as rolagens da ficha.
 */
export function LateralJogador({
  mesaId, eu, dados, alcance, onAlcance,
}: {
  mesaId: string;
  eu: Personagem;
  dados: DadosMesa;
  alcance: AlcanceEscolhido | null;
  onAlcance: (a: AlcanceEscolhido | null) => void;
}) {
  const f = fichaAtiva(eu, dados.fichas.linhas as Ficha[]);
  const detalhes = dados.detalhes.linhas.find((d) => d.personagem_id === eu.id && d.variante === (eu.ancora_ativa ? "50" : "99"));
  const cond = condicoesDoPersonagem(eu, f);
  const mecanica = useNomeMecanica("ficha_alternativa");
  const { todos: catalogo } = useCatalogo(mesaId);
  const itens = useItensPersonagem(mesaId, eu.id);
  const porId = new Map(catalogo.map((c) => [c.id, c]));

  const acoes = itensEmUso(itens.linhas, porId, !!eu.ancora_ativa)
    .map((i) => {
      const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
      const cat = categoriaDaArma(c, i);
      const ehRitual = i.secao === "rituais";
      if (!cat && !ehRitual) return null;
      const m = metrosDoAlcance(c?.dados.alcance, cat === "cac" || cat === "improvisada");
      return { id: i.id, nome: i.nome, cat, ehRitual, metros: m, texto: String(c?.dados.alcance ?? (m === 1.5 ? "Adjacente" : "")) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  const est = detalhes
    ? calcularEstatisticas({
        personagem: eu,
        variante: eu.ancora_ativa ? "50" : "99",
        detalhes,
        ficha: f,
        itens: itens.linhas,
        porId,
        comCondicoes: true,
      })
    : null;
  const defesa = est?.defesa.total ?? null;
  const desl = est ? `${est.deslocamento.texto} (${est.deslocamento.quadrados} q)` : null;

  return (
    <div className="grid gap-3">
      <section className="folha px-3 py-2.5" aria-label="Status">
        <div className="mb-1.5 flex items-baseline justify-between">
          <h2 className="titulo text-lg text-marinho">{eu.nome.split(" ")[0]}</h2>
          {eu.ancora_ativa && (
            <span className="carimbo !text-xs" title={mecanica.texto("avisoFicha")}>
              <IconeAlternativa /> {mecanica.nome}
            </span>
          )}
        </div>
        <div className="grid gap-1.5">
          {camposVisiveis(eu, f).map(({ campo, rotulo, corViva, max }) => {
            const atual = (eu[campo] as number) ?? 0;
            const teto = (f?.[max] as number) ?? 0;
            return (
              <div key={campo}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-tinta-suave">{rotulo}</span>
                  <span className="numeros">
                    {atual}
                    {campo === "pv_atual" && (eu.pv_temp ?? 0) > 0 && <span className="text-ouro-escuro">+{eu.pv_temp}</span>}
                    <span className="text-tinta-suave">/{teto}</span>
                  </span>
                </div>
                <span className="trilho block" style={{ height: 5 }}>
                  <span className={`preenchimento block ${corViva}`} style={{ width: `${pct(atual, teto)}%` }} />
                </span>
              </div>
            );
          })}
        </div>
        <dl className="mt-2 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-sm border border-ouro-escuro/30 py-1">
            <dt className="text-xs italic text-tinta-suave">Defesa</dt>
            <dd className={`numeros text-xl ${cond.defesa ? "text-sangue" : "text-marinho"}`}>{defesa ?? "–"}</dd>
          </div>
          <div className="rounded-sm border border-ouro-escuro/30 py-1">
            <dt className="text-xs italic text-tinta-suave">Deslocamento</dt>
            <dd className={`numeros text-xl ${cond.deslocamento ? "text-sangue" : "text-marinho"}`}>{desl || "–"}</dd>
          </div>
        </dl>
        <div className="mt-2">
          <Condicoes lista={eu.condicoes} estado={cond} editavel={false} onChange={() => {}} />
        </div>
      </section>

      {acoes.length > 0 && (
        <section className="folha px-3 py-2.5" aria-label="Alcance das armas e rituais">
          <h2 className="titulo text-lg text-marinho">Alcance</h2>
          <p className="text-xs italic text-tinta-suave">Toque para ver a área no mapa, a partir do seu agente.</p>
          <ul className="mt-1 grid gap-1">
            {acoes.map((a) => {
              const ativo = alcance?.id === a.id;
              return (
                <li key={a.id}>
                  <button
                    disabled={a.metros == null}
                    onClick={() => onAlcance(ativo ? null : { id: a.id, metros: a.metros!, rotulo: `${a.nome}: ${a.texto || `${a.metros} m`}` })}
                    aria-pressed={ativo}
                    className={`flex w-full items-center gap-2 rounded-sm border px-2 py-1 text-left ${
                      ativo ? "border-marinho bg-marinho text-pergaminho" : "border-ouro-escuro/25 hover:bg-ouro-claro/25 disabled:opacity-50"
                    }`}
                  >
                    {a.cat ? <IconeArma categoria={a.cat} className="shrink-0" /> : <span className="losango shrink-0 bg-ouro-escuro" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                    <span className="shrink-0 text-sm italic opacity-80">{a.metros == null ? "pessoal" : a.texto || `${a.metros} m`}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Rolador mesaId={mesaId} personagemId={eu.id} atributos={detalhes?.atributos} pericias={detalhes?.pericias ?? []} eMestre={false} condicoes={cond} fichaAlternativa={eu.ancora_ativa} personagem={eu} ajustar={dados.ajustar} nex={f?.nex ?? 0} />
    </div>
  );
}
