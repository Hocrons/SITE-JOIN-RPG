"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Brasao } from "@/components/Brasao";
import { Conexao } from "@/components/Conexao";
import { SeletorTema } from "@/components/SeletorTema";
import { CodiceJogador } from "@/components/codice/CodiceJogador";
import { CadernoLore } from "@/components/caderno/CadernoLore";
import { Quadro } from "@/components/quadro/Quadro";
import { MesaJogador } from "@/components/tabuleiro/MesaJogador";
import { LinhaDoTempo } from "@/components/linha/LinhaDoTempo";
import { FichaCompleta } from "@/components/FichaCompleta";
import { FichaCinema, useModoCinema } from "@/components/cinema/FichaCinema";
import { CartaoApp } from "@/components/CartaoApp";
import { FaixaInstalar } from "@/components/FaixaInstalar";
import { Inventario } from "@/components/Inventario";
import { Notas } from "@/components/Notas";
import { OrdemTurnos } from "@/components/OrdemTurnos";
import { useCombateAtivo } from "@/lib/combate";
import { Rolador } from "@/components/Rolador";
import { camposVisiveis } from "@/components/FichaCompleta";
import { condicoesDoPersonagem } from "@/lib/condicoes";
import { fichaAtiva, pct, varianteAtiva } from "@/lib/regras";
import type { Ficha, Personagem } from "@/lib/tipos";
import { useSessao } from "@/lib/sessao";
import { useExibicao } from "@/lib/ilustracoes";
import { useMesa } from "@/lib/useMesa";

type Aba = "ficha" | "mesa" | "itens" | "dados" | "combate" | "codice" | "notas";

const ABAS: { id: Aba; rotulo: string; icone: string }[] = [
  { id: "ficha", rotulo: "Ficha", icone: "M4 3h12l4 4v14H4z M8 9h8 M8 13h8 M8 17h5" },
  { id: "mesa", rotulo: "Mesa", icone: "M3 5h18v14H3z M9 5v14 M15 5v14 M3 12h18" },
  { id: "itens", rotulo: "Itens", icone: "M4 8h16v12H4z M9 8V5h6v3 M4 13h16" },
  { id: "dados", rotulo: "Dados", icone: "M12 2l8.66 5v10L12 22l-8.66-5V7z M12 2v20 M3.34 7L20.66 17 M20.66 7L3.34 17" },
  { id: "combate", rotulo: "Combate", icone: "M5 19L19 5 M15 5h4v4 M9 19H5v-4 M5 5l5 5 M19 19l-5-5" },
  { id: "codice", rotulo: "Códice", icone: "M5 4h9a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z M5 16a4 4 0 0 1 4-4h9 M9 8h5" },
  { id: "notas", rotulo: "Notas", icone: "M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h4" },
];

export default function PaginaFicha() {
  const router = useRouter();
  const { carregando, membro, mesa, eMestre, sair, userId } = useSessao();
  const [aba, setAba] = useState<Aba>("ficha");
  const exibicao = useExibicao(mesa?.id);
  const [qualQuadro, setQualQuadro] = useState<"mesa" | "meu">("mesa");
  const [investigacao, setInvestigacao] = useState<"codice" | "linha" | "quadro">("codice");
  const [notasModo, setNotasModo] = useState<"lore" | "bloco">("lore");
  const dados = useMesa(mesa?.id, false);
  const { ativo: combateAtivo } = useCombateAtivo(mesa?.id);
  const [cinema, setCinema] = useModoCinema(membro?.personagem_id);

  useEffect(() => {
    if (carregando) return;
    if (!membro) router.replace("/");
    else if (eMestre) router.replace("/mestre");
  }, [carregando, membro, eMestre, router]);

  if (!mesa || !membro || eMestre) {
    return <p className="p-10 text-center text-lg italic text-tinta-suave">Abrindo sua ficha…</p>;
  }

  const eu = dados.personagens.linhas.find((p) => p.id === membro.personagem_id);
  const privado = dados.privados.linhas.find((p) => p.personagem_id === membro.personagem_id);
  const meusDetalhes = eu
    ? dados.detalhes.linhas.find((d) => d.personagem_id === eu.id && d.variante === varianteAtiva(eu))
    : undefined;
  const companheiros = dados.publico.linhas.filter((p) => p.id !== membro.personagem_id && !p.arquivado);

  return (
    <div className="pb-24">
      <main className={`mx-auto px-4 pt-4 ${aba === "mesa" ? "max-w-6xl" : "max-w-xl"}`}>
        <header className="mb-4 flex items-center gap-3">
          <Brasao tamanho={30} />
          <p className="titulo mr-auto text-lg text-marinho">{mesa.nome}</p>
          <Conexao status={dados.personagens.status} escuro={false} />
          <SeletorTema />
          <button onClick={sair} className="text-sm text-tinta-suave underline underline-offset-2">
            Sair
          </button>
        </header>

        {/* fora da aba Ficha, os status ficam sempre à vista; tocar leva à ficha */}
        <FaixaInstalar
          onVer={() => {
            setAba("ficha");
            setTimeout(() => document.getElementById("no-celular")?.scrollIntoView({ behavior: "smooth" }), 150);
          }}
        />
        {exibicao.atual && aba !== "mesa" && (
          <button
            onClick={() => setAba("mesa")}
            className="mb-3 flex w-full items-center gap-2 rounded-sm border border-ouro-escuro/50 bg-marinho px-3 py-2 text-left text-pergaminho shadow"
          >
            <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-ouro-claro" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              O mestre está mostrando {exibicao.atual.nome ? <b className="titulo">{exibicao.atual.nome}</b> : "uma cena"}
            </span>
            <span className="shrink-0 text-ouro-claro underline underline-offset-2">Ver na Mesa</span>
          </button>
        )}
        {eu && aba !== "ficha" && <TiraStatus p={eu} fichas={dados.fichas.linhas} onAbrir={() => setAba("ficha")} />}

        {aba === "ficha" &&
          (eu ? (
            <>
              <button
                onClick={() => setCinema(true)}
                className="mb-3 flex w-full items-center justify-center gap-2 rounded-sm border border-ouro-escuro/60 bg-marinho px-3 py-2.5 text-pergaminho shadow"
              >
                <span className="titulo">Abrir modo Cinema</span>
                <span className="text-sm text-pergaminho/70">ficha em tela cheia, com tema</span>
              </button>
              {cinema && <FichaCinema personagem={eu} dados={dados} onSair={() => setCinema(false)} />}
              <FichaCompleta personagem={eu} dados={dados} eMestre={false} />
              <div id="no-celular" className="mt-7">
                <CartaoApp mesaId={mesa.id} personagemId={membro.personagem_id} />
              </div>
              {companheiros.length > 0 && (
                <section className="mt-7" aria-label="Seus companheiros">
                  <h2 className="titulo mb-2 text-lg text-marinho">Seus companheiros</h2>
                  <ul className="folha divide-y divide-ouro-escuro/20 px-4">
                    {companheiros.map((c) => (
                      <li key={c.id} className="flex items-baseline justify-between gap-3 py-2.5">
                        <span className="titulo truncate text-marinho">{c.nome}</span>
                        <span className="numeros shrink-0 text-tinta-suave">NEX {c.nex ?? "–"}%</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          ) : (
            <p className="folha p-4 italic">Carregando sua ficha…</p>
          ))}

        {aba === "itens" && eu && (
          <Inventario personagem={eu} forca={meusDetalhes?.atributos?.FOR ?? 0} dados={dados} userId={userId} />
        )}

        {aba === "dados" && eu && (
          <Rolador
            mesaId={mesa.id}
            personagemId={eu.id}
            atributos={meusDetalhes?.atributos}
            pericias={meusDetalhes?.pericias ?? []}
            eMestre={false}
            condicoes={condicoesDoPersonagem(eu, fichaAtiva(eu, dados.fichas.linhas))}
            fichaAlternativa={eu.ancora_ativa}
            personagem={eu}
            ajustar={dados.ajustar}
            nex={fichaAtiva(eu, dados.fichas.linhas)?.nex ?? 0}
          />
        )}

        {aba === "combate" && <OrdemTurnos mesaId={mesa.id} meuPersonagem={membro.personagem_id} />}

        {aba === "mesa" && (
          <MesaJogador
            mesaId={mesa.id}
            meuPersonagem={membro.personagem_id}
            personagens={dados.personagens.linhas}
            fichas={dados.fichas.linhas}
            eu={eu ?? undefined}
            dados={dados}
          />
        )}

        {aba === "codice" && (
          <div className="grid gap-3">
            <div className="segmentos" style={{ gridTemplateColumns: "1fr 1fr 1fr" }} role="tablist" aria-label="Investigação">
              {(["codice", "linha", "quadro"] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={investigacao === m}
                  onClick={() => setInvestigacao(m)}
                  className="titulo"
                  style={investigacao === m ? { background: "var(--color-marinho)", color: "var(--color-pergaminho-claro)" } : undefined}
                >
                  {{ codice: "Códice", linha: "Linha", quadro: "Quadro" }[m]}
                </button>
              ))}
            </div>
            {investigacao === "codice" && <CodiceJogador mesaId={mesa.id} />}
            {investigacao === "linha" && <LinhaDoTempo mesaId={mesa.id} eMestre={false} />}
            {investigacao === "quadro" && (
              <div className="grid gap-2">
                <div className="flex gap-1.5" role="tablist" aria-label="Qual quadro">
                  {(["mesa", "meu"] as const).map((q) => (
                    <button
                      key={q}
                      role="tab"
                      aria-selected={qualQuadro === q}
                      onClick={() => setQualQuadro(q)}
                      className={`rounded-sm border px-3 py-1 text-sm ${
                        qualQuadro === q ? "border-ouro bg-ouro/90 text-marinho" : "border-ouro/30 text-nevoa/80 hover:bg-ouro/10"
                      }`}
                    >
                      {q === "mesa" ? "Quadro da mesa" : "Meu quadro"}
                    </button>
                  ))}
                  {qualQuadro === "meu" && <span className="self-center text-sm italic text-nevoa/55">só você e o mestre veem</span>}
                </div>
                <Quadro
                  key={qualQuadro}
                  mesaId={mesa.id}
                  eMestre={false}
                  pessoal={qualQuadro === "meu" ? membro.personagem_id : null}
                  altura="calc(100dvh - 370px)"
                />
              </div>
            )}
          </div>
        )}

        {aba === "notas" && (
          <div className="grid gap-3">
            <div className="segmentos" style={{ gridTemplateColumns: "1fr 1fr" }} role="tablist" aria-label="Notas">
              {(["lore", "bloco"] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={notasModo === m}
                  onClick={() => setNotasModo(m)}
                  className="titulo"
                  style={notasModo === m ? { background: "var(--color-marinho)", color: "var(--color-pergaminho-claro)" } : undefined}
                >
                  {m === "lore" ? "Minha lore" : "Bloco de notas"}
                </button>
              ))}
            </div>
            {notasModo === "lore" && membro.personagem_id ? (
              <CadernoLore mesaId={mesa.id} personagemId={membro.personagem_id} />
            ) : (
              <Notas
                key={membro.personagem_id ?? ""}
                valor={privado?.anotacoes ?? ""}
                onSalvar={(t) => dados.salvarNotas(membro.personagem_id!, t)}
              />
            )}
          </div>
        )}
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-ouro-escuro/40 bg-pergaminho-claro/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
        aria-label="Seções"
      >
        <ul className="mx-auto flex max-w-xl">
          {ABAS.map((a) => (
            <li key={a.id} className="flex-1">
              <button
                onClick={() => setAba(a.id)}
                aria-current={aba === a.id ? "page" : undefined}
                className={`flex w-full flex-col items-center gap-0.5 py-2 ${
                  aba === a.id ? "text-marinho" : "text-tinta-suave/70"
                }`}
              >
                {a.id === "combate" && combateAtivo && aba !== "combate" && (
                  <span className="absolute ml-5 h-2.5 w-2.5 rounded-full bg-pv" aria-label="combate em andamento" />
                )}
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                  <path d={a.icone} />
                </svg>
                <span className={`titulo text-[0.74rem] min-[400px]:text-sm ${aba === a.id ? "border-b-2 border-ouro" : "border-b-2 border-transparent"}`}>
                  {a.rotulo}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function TiraStatus({ p, fichas, onAbrir }: { p: Personagem; fichas: Ficha[]; onAbrir: () => void }) {
  const f = fichaAtiva(p, fichas);
  const campos = camposVisiveis(p, f);
  return (
    <button
      onClick={onAbrir}
      className="sticky top-1 z-20 mb-3 grid w-full gap-2 rounded-sm border border-ouro/25 bg-pergaminho/90 px-3 py-2 text-left shadow-lg backdrop-blur"
      style={{ gridTemplateColumns: `repeat(${campos.length}, minmax(0,1fr))` }}
      aria-label="Ver a ficha"
    >
      {campos.map(({ campo, rotulo, corViva, max }) => {
        const atual = (p[campo] as number) ?? 0;
        const teto = (f?.[max] as number) ?? 0;
        return (
          <span key={campo} className="min-w-0">
            <span className="flex items-baseline justify-between gap-1 text-sm">
              <span className="text-tinta-suave">{rotulo}</span>
              <span className="numeros text-tinta">
                {atual}
                {campo === "pv_atual" && (p.pv_temp ?? 0) > 0 && <span className="text-ouro-claro">+{p.pv_temp}</span>}
                <span className="text-tinta-suave">/{teto}</span>
              </span>
            </span>
            <span className="trilho mt-1 block" style={{ height: 4 }}>
              <span className={`preenchimento block ${corViva}`} style={{ width: `${pct(atual, teto)}%` }} />
            </span>
          </span>
        );
      })}
    </button>
  );
}
