"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CascaMestre } from "@/components/mestre/CascaMestre";
import { ListaIlustracoes, OpcoesDeExibicao, previaDe, useOpcoesExibicao } from "@/components/mestre/ListaIlustracoes";
import { CamadaIlustracao } from "@/components/tabuleiro/CamadaIlustracao";
import { useExibicao, useIlustracoes, type Exibicao, type Ilustracao } from "@/lib/ilustracoes";
import { useSessao } from "@/lib/sessao";

/** Ilustrações: imagens de cena e de itens que o mestre mostra por cima do mapa dos jogadores. */
export default function Ilustracoes() {
  const router = useRouter();
  const { carregando, membro, mesa, eMestre } = useSessao();
  const mesaId = eMestre ? mesa?.id : null;
  const il = useIlustracoes(mesaId);
  const exib = useExibicao(mesaId);
  const op = useOpcoesExibicao();
  const [busca, setBusca] = useState("");
  const [progresso, setProgresso] = useState("");
  const [resultado, setResultado] = useState<string | null>(null);
  const [editando, setEditando] = useState<Ilustracao | null>(null);
  const [previa, setPrevia] = useState<Exibicao | null>(null);
  const zip = useRef<HTMLInputElement>(null);
  const avulsa = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (carregando) return;
    if (!membro) router.replace("/");
    else if (!eMestre) router.replace("/ficha");
  }, [carregando, membro, eMestre, router]);

  async function importar(f: File) {
    setResultado(null);
    try {
      const r = await il.importarPacote(f, setProgresso);
      setResultado(
        `${r.feitos} ${r.feitos === 1 ? "ilustração importada" : "ilustrações importadas"}.` +
          (r.erros.length ? `\nNão entraram:\n• ${r.erros.slice(0, 8).join("\n• ")}` : ""),
      );
    } catch (e) {
      setProgresso("");
      setResultado(`Não consegui ler o pacote: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function enviarSoltas(lista: FileList) {
    setResultado(null);
    let feitos = 0;
    const erros: string[] = [];
    for (const [k, f] of [...lista].entries()) {
      setProgresso(`Enviando ${k + 1} de ${lista.length}: ${f.name}…`);
      try {
        const nome = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
        await il.guardar({ chave: null, nome, tipo: /^item[_ -]/i.test(f.name) ? "item" : "cena" }, f);
        feitos++;
      } catch (e) {
        erros.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setProgresso("");
    setResultado(`${feitos} enviada${feitos === 1 ? "" : "s"}.` + (erros.length ? `\nNão entraram:\n• ${erros.join("\n• ")}` : ""));
  }

  const naTela = exib.atual ? il.itens.find((i) => i.id === exib.atual!.ilustracao_id) : null;

  return (
    <CascaMestre subtitulo="Ilustrações: mostre uma cena ou um item por cima do mapa" status={il.status} largo>
      <div className="grid gap-4">
        {exib.atual && (
          <div className="painel flex flex-wrap items-center gap-3 border-ouro/60 p-3" role="status">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-sangue-vivo" aria-hidden />
            <p className="min-w-0 flex-1 text-nevoa">
              Na tela dos jogadores: <b className="titulo text-ouro-claro">{naTela?.nome ?? exib.atual.nome ?? "ilustração"}</b>
              {!exib.atual.nome && <span className="text-nevoa/60"> (sem título)</span>}
            </p>
            <button onClick={exib.encerrar} className="botao-ouro px-4 py-1.5">
              Encerrar e voltar ao mapa
            </button>
          </div>
        )}

        <div className="painel grid gap-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => zip.current?.click()} disabled={!!progresso} className="botao-ouro px-3 py-1.5 text-sm disabled:opacity-60">
              Importar pacote (.zip)
            </button>
            <button
              onClick={() => avulsa.current?.click()}
              disabled={!!progresso}
              className="rounded-sm border border-ouro/35 px-3 py-1.5 text-sm text-ouro-claro hover:bg-ouro/10 disabled:opacity-60"
            >
              + Imagens soltas
            </button>
            <input ref={zip} type="file" accept=".zip,application/zip" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importar(f); }} />
            <input
              ref={avulsa}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              multiple
              hidden
              onChange={(e) => {
                const l = e.target.files;
                if (l?.length) enviarSoltas(l);
                e.target.value = "";
              }}
            />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome, local ou nota"
              aria-label="Buscar ilustração"
              className="ml-auto min-w-[12rem] flex-1 rounded-sm border border-ouro/25 bg-noite px-3 py-1.5 text-nevoa sm:max-w-xs"
            />
          </div>
          <OpcoesDeExibicao op={op} />
          <p className="text-sm text-nevoa/55">
            Clique numa imagem para mostrar aos jogadores. O mapa fica parado por baixo; ao encerrar, a mesa volta exatamente como estava.
            O pacote pode ter um <code>cenas.json</code> com nome, local, tipo, sessão e nota (as notas só você vê).
          </p>
          {progresso && <p className="text-sm text-ouro-claro" role="status">{progresso}</p>}
          {resultado && <p className="whitespace-pre-line text-sm text-nevoa/80" role="status">{resultado}</p>}
        </div>

        <ListaIlustracoes il={il} exib={exib} op={op} filtro={busca} onEditar={setEditando} onPrevia={(i) => setPrevia(previaDe(i, op))} />
      </div>

      {/* prévia: só nesta tela, nada vai para o banco nem para os jogadores */}
      <div className={previa ? "fixed inset-0 z-50" : "hidden"}>
        <CamadaIlustracao
          exibicao={previa}
          rodape={
            <span className="flex items-center gap-3">
              <span className="text-sm italic text-nevoa/70">Prévia: só você está vendo</span>
              <button onClick={() => setPrevia(null)} className="botao-ouro px-3 py-1 text-sm">
                Fechar prévia
              </button>
            </span>
          }
        />
      </div>
      {editando && <EditarIlustracao i={editando} onFechar={() => setEditando(null)} il={il} />}
    </CascaMestre>
  );
}

function EditarIlustracao({ i, onFechar, il }: { i: Ilustracao; onFechar: () => void; il: ReturnType<typeof useIlustracoes> }) {
  const [r, setR] = useState({ nome: i.nome, local: i.local, tipo: i.tipo, sessao: i.sessao?.toString() ?? "", nota: i.nota });
  const campo = "w-full rounded-sm border border-ouro/25 bg-noite px-2.5 py-1.5 text-nevoa";
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal aria-label={`Editar ${i.nome}`} onClick={onFechar}>
      <form
        className="painel grid w-full max-w-md gap-3 p-4"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!r.nome.trim()) return;
          await il.salvar(i, { nome: r.nome.trim(), local: r.local.trim(), tipo: r.tipo, sessao: r.sessao ? Number(r.sessao) : null, nota: r.nota });
          onFechar();
        }}
      >
        <h2 className="titulo text-lg text-ouro-claro">Editar ilustração</h2>
        <label className="grid gap-1 text-sm text-nevoa/70">
          Nome (é o título que os jogadores veem)
          <input value={r.nome} onChange={(e) => setR({ ...r, nome: e.target.value })} maxLength={120} required className={campo} />
        </label>
        <div className="grid grid-cols-[1fr_7rem_5rem] gap-2">
          <label className="grid gap-1 text-sm text-nevoa/70">
            Local
            <input value={r.local} onChange={(e) => setR({ ...r, local: e.target.value })} maxLength={80} className={campo} />
          </label>
          <label className="grid gap-1 text-sm text-nevoa/70">
            Tipo
            <select value={r.tipo} onChange={(e) => setR({ ...r, tipo: e.target.value as "cena" | "item" })} className={campo}>
              <option value="cena">Cena</option>
              <option value="item">Item</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm text-nevoa/70">
            Sessão
            <input value={r.sessao} onChange={(e) => setR({ ...r, sessao: e.target.value.replace(/\D/g, "") })} inputMode="numeric" className={campo} />
          </label>
        </div>
        <label className="grid gap-1 text-sm text-nevoa/70">
          Nota (só você vê)
          <textarea value={r.nota} onChange={(e) => setR({ ...r, nota: e.target.value })} rows={4} className={campo} />
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              if (window.confirm(`Apagar “${i.nome}”? A imagem sai da biblioteca.`)) {
                await il.excluir(i);
                onFechar();
              }
            }}
            className="text-sm text-pv-vivo underline underline-offset-2"
          >
            Apagar
          </button>
          <button type="button" onClick={onFechar} className="ml-auto px-3 py-1.5 text-sm text-nevoa/70">
            Cancelar
          </button>
          <button className="botao-ouro px-4 py-1.5">Salvar</button>
        </div>
      </form>
    </div>
  );
}
