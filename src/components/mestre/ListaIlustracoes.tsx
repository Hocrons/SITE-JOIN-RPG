"use client";

import { useEffect, useMemo, useState } from "react";
import { TRANSICOES, type DadosExibicao, type DadosIlustracoes, type Exibicao, type Ilustracao, type Transicao } from "@/lib/ilustracoes";

/** Exibição só local, para o mestre ver como fica sem mandar nada aos jogadores. */
export function previaDe(i: Ilustracao, op: { mostrarNome: boolean; transicao: Transicao }): Exibicao | null {
  if (!i.imagem_caminho) return null;
  return {
    mesa_id: i.mesa_id,
    ilustracao_id: i.id,
    nome: op.mostrarNome ? i.nome : null,
    imagem_caminho: i.imagem_caminho,
    largura: i.largura,
    altura: i.altura,
    transicao: op.transicao,
    iniciada_em: `previa-${Date.now()}`,
  };
}

/** Opções de exibição guardadas neste aparelho (título e transição). */
export function useOpcoesExibicao() {
  const [mostrarNome, setMostrarNome] = useState(true);
  const [transicao, setTransicao] = useState<Transicao>("esmaecer");
  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem("paratus:exibicao") ?? "{}");
      if (typeof o.mostrarNome === "boolean") setMostrarNome(o.mostrarNome);
      if (TRANSICOES.some((t) => t.id === o.transicao)) setTransicao(o.transicao);
    } catch {
      /* sem armazenamento */
    }
  }, []);
  function guardar(n: { mostrarNome?: boolean; transicao?: Transicao }) {
    const novo = { mostrarNome: n.mostrarNome ?? mostrarNome, transicao: n.transicao ?? transicao };
    setMostrarNome(novo.mostrarNome);
    setTransicao(novo.transicao);
    try {
      localStorage.setItem("paratus:exibicao", JSON.stringify(novo));
    } catch {
      /* ignora */
    }
  }
  return { mostrarNome, transicao, guardar };
}
export type OpcoesExibicao = ReturnType<typeof useOpcoesExibicao>;

export function OpcoesDeExibicao({ op }: { op: OpcoesExibicao }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-nevoa/80">
      <label className="flex items-center gap-1.5">
        Transição
        <select
          value={op.transicao}
          onChange={(e) => op.guardar({ transicao: e.target.value as Transicao })}
          className="rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-nevoa"
        >
          {TRANSICOES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={op.mostrarNome} onChange={(e) => op.guardar({ mostrarNome: e.target.checked })} className="accent-ouro" />
        Mostrar o título aos jogadores
      </label>
    </div>
  );
}

/**
 * Ilustrações agrupadas por local, com miniatura e o botão de mostrar.
 * compacta: versão para o atalho da Mesa (sem editar).
 */
export function ListaIlustracoes({
  il, exib, op, compacta, onEditar, onPrevia, filtro = "",
}: {
  il: DadosIlustracoes;
  exib: DadosExibicao;
  op: OpcoesExibicao;
  compacta?: boolean;
  onEditar?: (i: Ilustracao) => void;
  /** Mostra só na tela do mestre (os jogadores não recebem nada). */
  onPrevia?: (i: Ilustracao) => void;
  filtro?: string;
}) {
  const grupos = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    const m = new Map<string, Ilustracao[]>();
    for (const i of il.itens) {
      if (f && !`${i.nome} ${i.local} ${i.nota}`.toLowerCase().includes(f)) continue;
      const g = i.local || "Sem local";
      m.set(g, [...(m.get(g) ?? []), i]);
    }
    return [...m.entries()];
  }, [il.itens, filtro]);
  const atual = exib.atual?.ilustracao_id ?? null;

  if (!il.itens.length)
    return <p className="italic text-nevoa/60">Nenhuma ilustração ainda. Importe o pacote (.zip) ou envie uma imagem.</p>;
  if (!grupos.length) return <p className="italic text-nevoa/60">Nada com esse nome.</p>;

  return (
    <div className="grid gap-4">
      {grupos.map(([local, lista]) => (
        <section key={local}>
          <h3 className="titulo mb-1.5 text-sm text-ouro-claro">{local}</h3>
          <ul className={`grid gap-2 ${compacta ? "grid-cols-2" : "grid-cols-[repeat(auto-fill,minmax(210px,1fr))]"}`}>
            {lista.map((i) => {
              const url = i.imagem_caminho ? il.urls[i.imagem_caminho] : null;
              const naTela = atual === i.id;
              return (
                <li key={i.id} className={`overflow-hidden rounded-sm border ${naTela ? "border-ouro" : "border-ouro/20"} bg-noite-2`}>
                  <button
                    onClick={() => (naTela ? exib.encerrar() : exib.exibir(i.id, op.mostrarNome, op.transicao))}
                    className="group relative block w-full"
                    title={naTela ? "Encerrar e voltar ao mapa" : "Mostrar aos jogadores"}
                  >
                    <div className="aspect-[16/10] w-full bg-black">
                      {url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="" loading="lazy" className="h-full w-full object-contain transition-opacity group-hover:opacity-80" />
                      )}
                    </div>
                    <span
                      className={`absolute bottom-1.5 right-1.5 rounded-sm px-2 py-0.5 text-sm shadow ${
                        naTela ? "bg-sangue-vivo text-white" : "bg-ouro/95 text-marinho opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                      }`}
                    >
                      {naTela ? "Na tela · encerrar" : "Mostrar"}
                    </span>
                  </button>
                  <div className="px-2 py-1.5">
                    <p className="flex items-baseline gap-1.5">
                      <span className="titulo min-w-0 flex-1 truncate text-nevoa">{i.nome}</span>
                      {i.tipo === "item" && <span className="shrink-0 rounded-sm border border-ouro/30 px-1 text-xs text-nevoa/70">item</span>}
                      {i.secreta && <span className="shrink-0 text-xs text-pv-vivo" title="Marcada no pacote como não visível para os jogadores">reservada</span>}
                    </p>
                    {!compacta && i.nota && <p className="line-clamp-3 text-sm text-nevoa/60">{i.nota}</p>}
                    <span className="mt-1 flex gap-3">
                      {onPrevia && (
                        <button
                          onClick={() => onPrevia(i)}
                          className="text-sm text-nevoa/55 underline underline-offset-2 hover:text-ouro-claro"
                          title="Toca a transição só na sua tela"
                        >
                          Prévia
                        </button>
                      )}
                      {!compacta && onEditar && (
                        <button onClick={() => onEditar(i)} className="text-sm text-nevoa/55 underline underline-offset-2 hover:text-ouro-claro">
                          Editar
                        </button>
                      )}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
