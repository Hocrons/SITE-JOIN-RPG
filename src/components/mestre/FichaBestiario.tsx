"use client";

import { useState } from "react";
import { CartaoRolagem } from "@/components/CartaoRolagem";
import {
  FACCOES_BESTIARIO, TIPOS_ACAO, expressaoDoLivro, lerCritico, mostrarTeste,
  type AcaoAmeaca, type EntradaBestiario,
} from "@/lib/bestiario";
import { expressaoValida, rolar } from "@/lib/dados";
import type { Rolagem } from "@/lib/tipos";

const ATRS = ["AGI", "FOR", "INT", "PRE", "VIG"] as const;
const RE_DADOS = /(\d+d\d+(?:\s*[+-]\s*\d+(?!d))?)/gi;

/** Ficha de ameaça no formato do livro, com rolagem rápida de cada teste e ataque. */
export function FichaBestiario({
  e, mesaId, onEditar, onDuplicar, onApagar, onColocar, onEncontro, nomeToken,
}: {
  e: EntradaBestiario;
  mesaId: string;
  onEditar: () => void;
  onDuplicar: () => void;
  onApagar: () => void;
  onColocar: (qtd: number) => Promise<string | null>;
  onEncontro: () => void;
  nomeToken: string | null;
}) {
  const f = e.ficha ?? {};
  const [secreta, setSecreta] = useState(true);
  const [ultimos, setUltimos] = useState<Rolagem[]>([]);
  const [rolando, setRolando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [qtd, setQtd] = useState(1);
  const [aviso, setAviso] = useState<string | null>(null);

  async function executar(...passos: ((ant: Rolagem[]) => Parameters<typeof rolar>[0] | null)[]) {
    setErro(null);
    setRolando(true);
    const feitos: Rolagem[] = [];
    try {
      for (const p of passos) {
        const pedido = p(feitos);
        if (pedido) feitos.push(await rolar(pedido));
      }
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Não foi possível rolar.");
    } finally {
      setUltimos(feitos);
      setRolando(false);
    }
  }

  const base = { mesaId, secreta };
  function rolarTeste(titulo: string, teste: string | undefined, margem = 20) {
    const expr = teste ? expressaoDoLivro(teste) : null;
    if (!expr) return setErro(`Não entendi o teste “${teste ?? ""}”. Use o formato 2O+10 ou 2d20+10.`);
    executar(() => ({ ...base, expressao: expr, titulo: `${e.nome}: ${titulo}`, margem }));
  }
  function rolarDano(titulo: string, dano: string) {
    const expr = dano.replace(/\s/g, "");
    if (!expressaoValida(expr)) return setErro(`Não entendi o dano “${dano}”.`);
    executar(() => ({ ...base, expressao: expr, titulo: `${e.nome}: ${titulo}` }));
  }
  function rolarAcao(a: AcaoAmeaca) {
    const crit = lerCritico(a.critico);
    const ataque = a.teste ? expressaoDoLivro(a.teste) : null;
    const dano = a.dano?.replace(/\s/g, "");
    if (a.teste && !ataque) return setErro(`Não entendi o teste “${a.teste}” de ${a.nome}.`);
    if (dano && !expressaoValida(dano)) return setErro(`Não entendi o dano “${a.dano}” de ${a.nome}.`);
    executar(
      () => (ataque ? { ...base, expressao: ataque, titulo: `${e.nome}: ${a.nome} (ataque)`, margem: crit.margem } : null),
      ([at]) =>
        dano
          ? {
              ...base,
              expressao: dano,
              titulo: `${e.nome}: ${a.nome} (dano${at?.critico ? " crítico" : ""}${a.tipo_dano ? `, ${a.tipo_dano}` : ""})`,
              multiplicador: crit.multiplicador,
              critico: !!at?.critico,
            }
          : null,
    );
  }

  const Botao = ({ rotulo, onClick, titulo }: { rotulo: React.ReactNode; onClick: () => void; titulo?: string }) => (
    <button
      onClick={onClick}
      disabled={rolando}
      title={titulo}
      className="numeros rounded-sm border border-ouro/30 px-1.5 py-0.5 text-ouro-claro hover:bg-ouro/15 disabled:opacity-50"
    >
      {rotulo}
    </button>
  );

  const faccao = FACCOES_BESTIARIO.find((x) => x.id === e.faccao)?.nome;
  const acoesPorTipo = TIPOS_ACAO.map((t) => ({ ...t, lista: (f.acoes ?? []).filter((a) => a.tipo === t.id) })).filter((t) => t.lista.length);

  return (
    <article className="painel p-4 text-nevoa" aria-label={`Ficha de ${e.nome}`}>
      <header className="flex flex-wrap items-start gap-x-3 gap-y-1 border-b border-ouro/25 pb-2">
        <div className="mr-auto">
          <h2 className="titulo text-2xl text-ouro-claro">{e.nome}</h2>
          <p className="text-sm uppercase tracking-wide text-nevoa/70">
            {[f.descritores, f.tamanho, e.tipo === "npc" ? "NPC" : null].filter(Boolean).join(" · ")}
          </p>
          <p className="text-sm text-nevoa/55">
            {faccao}
            {nomeToken ? ` · token: ${nomeToken}` : " · sem token ligado"}
          </p>
        </div>
        <p className="titulo text-right text-3xl leading-none text-ouro">
          <span className="block text-xs tracking-widest text-nevoa/60">VD</span>
          {e.vd}
        </p>
      </header>

      {f.presenca?.dt ? (
        <Faixa rotulo="Presença perturbadora">
          DT {f.presenca.dt}
          {f.presenca.dano && (
            <>
              {" · "}
              <Botao rotulo={f.presenca.dano} onClick={() => rolarDano("presença perturbadora", f.presenca!.dano!)} titulo="Rolar dano mental" />
            </>
          )}
          {f.presenca.imunidade && <span className="text-nevoa/70"> · {f.presenca.imunidade}</span>}
        </Faixa>
      ) : null}

      <Faixa rotulo="Sentidos">
        Percepção <Botao rotulo={mostrarTeste(f.sentidos?.percepcao) || "—"} onClick={() => rolarTeste("Percepção", f.sentidos?.percepcao)} />
        {"  "}Iniciativa <Botao rotulo={mostrarTeste(f.sentidos?.iniciativa) || "—"} onClick={() => rolarTeste("Iniciativa", f.sentidos?.iniciativa)} />
        {f.sentidos?.especiais && <span className="text-nevoa/70"> · {f.sentidos.especiais}</span>}
      </Faixa>

      <Faixa rotulo="Defesa">
        <b className="numeros text-lg text-ouro-claro">{f.defesa ?? "—"}</b>
        {"  "}Fortitude <Botao rotulo={mostrarTeste(f.testes?.fortitude) || "—"} onClick={() => rolarTeste("Fortitude", f.testes?.fortitude)} />
        {"  "}Reflexos <Botao rotulo={mostrarTeste(f.testes?.reflexos) || "—"} onClick={() => rolarTeste("Reflexos", f.testes?.reflexos)} />
        {"  "}Vontade <Botao rotulo={mostrarTeste(f.testes?.vontade) || "—"} onClick={() => rolarTeste("Vontade", f.testes?.vontade)} />
      </Faixa>

      <Faixa rotulo="Pontos de vida">
        <b className="numeros text-lg text-ouro-claro">{f.pv ?? "—"}</b>
        <span className="text-nevoa/70"> | {f.machucado ?? Math.floor((f.pv ?? 0) / 2)} machucado</span>
      </Faixa>
      {f.resistencias && <Faixa rotulo="Resistências">{f.resistencias}</Faixa>}
      {f.vulnerabilidades && <Faixa rotulo="Vulnerabilidades">{f.vulnerabilidades}</Faixa>}
      {f.imunidades && <Faixa rotulo="Imunidades">{f.imunidades}</Faixa>}

      <Faixa rotulo="Atributos">
        <span className="numeros">
          {ATRS.map((a) => (
            <span key={a} className="mr-3">
              {a} <b className="text-ouro-claro">{f.atributos?.[a] ?? 0}</b>
            </span>
          ))}
        </span>
      </Faixa>
      {(f.pericias ?? []).length > 0 && (
        <Faixa rotulo="Perícias">
          {(f.pericias ?? []).map((p, i) => (
            <span key={i} className="mr-2 inline-block">
              {p.nome} <Botao rotulo={mostrarTeste(p.teste)} onClick={() => rolarTeste(p.nome, p.teste)} />
            </span>
          ))}
        </Faixa>
      )}
      <Faixa rotulo="Deslocamento">{f.deslocamento || "—"}</Faixa>

      {acoesPorTipo.length > 0 && (
        <section className="mt-3">
          <h3 className="titulo text-lg text-ouro-claro">Ações</h3>
          {acoesPorTipo.map((t) => (
            <div key={t.id} className="mt-1.5">
              <p className="text-xs uppercase tracking-widest text-nevoa/55">{t.nome}</p>
              <ul className="grid gap-1.5">
                {t.lista.map((a, i) => (
                  <li key={i} className="rounded-sm border border-ouro/15 px-2.5 py-1.5">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <button
                        onClick={() => rolarAcao(a)}
                        disabled={rolando || (!a.teste && !a.dano)}
                        className="titulo text-ouro-claro underline decoration-ouro/40 underline-offset-2 hover:decoration-ouro disabled:no-underline"
                        title={a.teste || a.dano ? "Rolar ataque e dano" : undefined}
                      >
                        {a.nome}
                      </button>
                      {a.alcance && <span className="text-sm text-nevoa/70">{a.alcance}</span>}
                    </div>
                    {(a.teste || a.dano) && (
                      <p className="numeros text-sm">
                        {a.teste && <>Teste {mostrarTeste(a.teste)}</>}
                        {a.critico && <> · crítico {a.critico}</>}
                        {a.dano && (
                          <>
                            {a.teste ? " · " : ""}Dano {a.dano}
                            {a.tipo_dano ? ` ${a.tipo_dano}` : ""}
                          </>
                        )}
                      </p>
                    )}
                    {a.descricao && <p className="text-sm text-nevoa/80">{a.descricao}</p>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {(f.habilidades ?? []).length > 0 && (
        <section className="mt-3">
          <h3 className="titulo text-lg text-ouro-claro">Habilidades</h3>
          <ul className="grid gap-1.5">
            {(f.habilidades ?? []).map((h, i) => {
              const dados = [...new Set([...(h.descricao ?? "").matchAll(RE_DADOS)].map((m) => m[1].replace(/\s/g, "")))];
              return (
                <li key={i}>
                  <b className="text-ouro-claro">{h.nome}.</b> <span className="text-nevoa/85">{h.descricao}</span>{" "}
                  {dados.map((d) => (
                    <Botao key={d} rotulo={d} onClick={() => rolarDano(h.nome, d)} />
                  ))}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {e.nota && (
        <section className="mt-3 rounded-sm border border-dashed border-ouro/30 px-3 py-2">
          <p className="text-xs uppercase tracking-widest text-nevoa/55">Nota do mestre</p>
          <p className="whitespace-pre-wrap text-sm">{e.nota}</p>
        </section>
      )}

      <section className="mt-3 border-t border-ouro/20 pt-2" aria-live="polite">
        <label className="flex items-center gap-2 text-sm text-nevoa/70">
          <input type="checkbox" className="!w-4" checked={secreta} onChange={(x) => setSecreta(x.target.checked)} />
          Rolar em segredo (só você vê)
        </label>
        {erro && <p className="mt-1 text-sm text-sangue-vivo">{erro}</p>}
        {rolando && <p className="mt-1 text-sm italic text-nevoa/60">Rolando…</p>}
        <div className="mt-1.5 grid gap-1.5">
          {ultimos.map((r) => (
            <CartaoRolagem key={r.id} r={r} escuro destaque />
          ))}
        </div>
      </section>

      <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-ouro/20 pt-3 text-sm">
        <button onClick={onEditar} className="botao-ouro px-3 py-1.5">
          Editar
        </button>
        <button onClick={onDuplicar} className="rounded-sm border border-ouro/35 px-3 py-1.5 text-ouro-claro hover:bg-ouro/10">
          Duplicar
        </button>
        <button onClick={onEncontro} className="rounded-sm border border-ouro/35 px-3 py-1.5 text-ouro-claro hover:bg-ouro/10">
          + Encontro
        </button>
        <span className="ml-auto flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={12}
            value={qtd}
            onChange={(x) => setQtd(Math.max(1, Math.min(12, Number(x.target.value) || 1)))}
            className="numeros w-14 rounded-sm border border-ouro/30 bg-noite px-2 py-1.5 text-nevoa"
            aria-label="Quantas cópias"
          />
          <button
            onClick={async () => {
              setAviso("Colocando…");
              setAviso(await onColocar(qtd));
            }}
            className="rounded-sm border border-ouro/35 px-3 py-1.5 text-ouro-claro hover:bg-ouro/10"
          >
            Pôr no mapa
          </button>
        </span>
        <button onClick={onApagar} className="w-full text-right text-nevoa/50 underline underline-offset-2 hover:text-sangue-vivo">
          Apagar ficha
        </button>
        {aviso && <p className="w-full text-sm text-nevoa/75">{aviso}</p>}
      </footer>
    </article>
  );
}

function Faixa({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <p className="mt-1.5 text-[0.95rem] leading-relaxed">
      <span className="mr-2 text-xs uppercase tracking-widest text-ouro/80">{rotulo}</span>
      {children}
    </p>
  );
}
