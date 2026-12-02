"use client";

import { municaoCarregada, melhoriasComMunicao, NOME_MUNICAO } from "@/lib/municao";
import { regraDaHabilidade } from "@/lib/habilidades";

import { AvisoLimite, type ResultadoAdicionar } from "@/components/AvisoLimite";
import { useSessao } from "@/lib/sessao";
import { IconeAlternativa } from "@/components/IconeAlternativa";
import { useState } from "react";
import { SeloFonte } from "@/components/SeloFonte";
import { IconeArma } from "./IconeArma";
import { FormItemMesa, NavegadorCatalogo } from "./NavegadorCatalogo";
import {
  CATEGORIAS_ARMA,
  categoriaDaArma,
  type CategoriaArma,
  TIPOS, armaComMelhorias, avisoEncaixe, deRomano, detalhes, romano, linhaCurta, useCatalogo, useItensPersonagem,
  type EntradaCatalogo, type ItemPersonagem, type Melhoria, type Secao,
} from "@/lib/catalogo";
import { supabase } from "@/lib/supabase";
import { efeitosDaFicha, espacosDoItem, regraDe } from "@/lib/efeitos";
import { contarCategorias, usePatenteMesa } from "@/lib/patentes";
import { estadoDoItem, itensEmUso } from "@/lib/fichaAlternativa";
import { useNomeMecanica, useTextoMestre } from "@/lib/mecanicas";
import { varianteAtiva } from "@/lib/regras";
import type { Personagem } from "@/lib/tipos";
import type { DadosMesa } from "@/lib/useMesa";

interface Props {
  personagem: Personagem;
  forca: number;
  dados: DadosMesa;
  userId: string | null;
}

const SECOES: { id: Secao; titulo: string; vazio: string; filtro: string | null }[] = [
  { id: "inventario", titulo: "Inventário", vazio: "Nenhum item ainda.", filtro: "armas" },
  { id: "habilidades", titulo: "Habilidades e poderes", vazio: "Origem, poderes de classe, trilha e poderes paranormais aparecem aqui.", filtro: "classe" },
  { id: "rituais", titulo: "Rituais", vazio: "Nenhum ritual conhecido.", filtro: "rituais" },
];

export function Inventario({ personagem: p, forca, dados, userId }: Props) {
  const itens = useItensPersonagem(p.mesa_id, p.id);
  const { todos: catalogo } = useCatalogo(p.mesa_id);
  const [catalogoAberto, setCatalogoAberto] = useState<string | null | false>(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [filtroArma, setFiltroArma] = useState<CategoriaArma | "armas" | null>(null);
  /** Item que vai receber a próxima modificação/maldição escolhida no catálogo. */
  const [alvo, setAlvo] = useState<string | null>(null);
  /** Modificação/maldição escolhida no catálogo geral, esperando o item. */
  const [semItem, setSemItem] = useState<EntradaCatalogo | null>(null);

  const porId = new Map(catalogo.map((c) => [c.id, c]));
  const atributos = {
    ...(dados.detalhes.linhas.find((d) => d.personagem_id === p.id && d.variante === varianteAtiva(p))?.atributos ?? {}),
    FOR: forca,
  };
  const alternativa = !!p.ancora_ativa;
  const mecanica = useNomeMecanica("ficha_alternativa");
  const mestreMec = useTextoMestre("ficha_alternativa");
  // na ficha alternativa, só o que vale nela entra nos efeitos e na carga
  const efeitos = efeitosDaFicha(itensEmUso(itens.linhas, porId, alternativa), porId, atributos);
  const capacidade = efeitos.carga.capacidade;
  const usados = itens.linhas.filter((i) => i.secao === "inventario").reduce((s, i) => s + espacosDoItem(i, efeitos.carga.espacoMeio), 0);

  const { patente } = usePatenteMesa(p.mesa_id);
  const doInventario = itens.linhas.filter((i) => i.secao === "inventario");
  const contagem = contarCategorias(
    doInventario.map((i) => ({ categoria: efeitos.categoria(i).final, quantidade: i.quantidade })),
    patente,
  );
  const estourou = (i: ItemPersonagem) => {
    const c = efeitos.categoria(i).final;
    return !!patente && c != null && c >= 1 && contagem.estouradas.includes(Math.min(4, c) - 1);
  };
  const { eMestre } = useSessao();
  const [editandoMesa, setEditandoMesa] = useState<EntradaCatalogo | null>(null);
  const [problemaItem, setProblemaItem] = useState<{ id: string; erro: string; forcar?: () => void } | null>(null);
  const [problemaMelhoria, setProblemaMelhoria] = useState<{ erro: string; forcar?: () => void } | null>(null);

  /**
   * O que impede acrescentar `quantidade` itens de categoria `cat` e `espacos` cada no inventário.
   * `forcavel`: o mestre pode passar por cima (limite da patente ou da carga).
   */
  function limites(cat: number | null, espacos: number, quantidade = 1): string[] {
    const motivos: string[] = [];
    if (patente && cat != null && cat >= 1) {
      const k = Math.min(4, cat) - 1;
      const lim = patente.limites[k];
      if (contagem.usados[k] + quantidade > lim) {
        motivos.push(
          lim === 0
            ? `${patente.nome} não pode carregar itens de categoria ${romano(cat)}.`
            : `Limite da categoria ${romano(cat)} atingido para ${patente.nome} (${contagem.usados[k]}/${lim}).`,
        );
      }
    }
    const esp = (espacos === 0.5 ? efeitos.carga.espacoMeio : espacos) * quantidade;
    if (esp > 0 && usados + esp > capacidade) {
      motivos.push(`Sem espaço na carga: ${fmtEsp(usados)}/${fmtEsp(capacidade)} espaços, e isto ocupa ${fmtEsp(esp)}.`);
    }
    return motivos;
  }

  const armasDaFicha = doInventario.filter((i) => (i.catalogo_id ? porId.get(i.catalogo_id)?.tipo : i.tipo) === "arma" || i.tipo === "arma");

  const aceitaMelhoria = (i: ItemPersonagem) =>
    i.secao === "inventario" && ["arma", "municao", "protecao", "item", "item_amaldicoado"].includes(i.tipo ?? "");

  async function aplicar(i: ItemPersonagem, e: EntradaCatalogo, opcoes: { forcar?: boolean; encaixe?: boolean } = {}): Promise<ResultadoAdicionar> {
    const atuais = i.melhorias ?? [];
    if (atuais.some((m) => m.nome === e.nome)) return { ok: false, erro: `${i.nome} já tem ${e.nome}. Iguais não se acumulam.` };
    const aviso = avisoEncaixe(e, i, i.catalogo_id ? porId.get(i.catalogo_id) : undefined);
    if (aviso && !opcoes.encaixe && !opcoes.forcar) return { ok: false, erro: aviso, podeForcar: true, rotuloForcar: "Aplicar mesmo assim", tipo: "encaixe" };
    const nova: Melhoria = {
      id: crypto.randomUUID(),
      catalogo_id: e.id,
      nome: e.nome,
      tipo: e.tipo === "maldicao" ? "maldicao" : "modificacao",
      efeito: e.resumo,
      elemento: (e.dados.elemento as string) ?? null,
    };
    // a melhoria sobe a categoria do item: confere a patente com a categoria nova
    if (i.secao === "inventario" && !opcoes.forcar) {
      const antes = efeitos.categoria(i).final;
      const depois = efeitos.categoria({ ...i, melhorias: [...atuais, nova] }).final;
      if (depois != null && depois >= 1 && (antes == null || Math.min(4, depois) !== Math.min(4, Math.max(antes, 0)) || antes < 1)) {
        const motivos = limites(depois, 0, Math.max(1, i.quantidade));
        if (motivos.length) return { ok: false, erro: `Com ${e.nome}, ${i.nome} vira categoria ${romano(depois)}. ${motivos.join(" ")}`, podeForcar: eMestre };
      }
    }
    const erro = await mudar(i, { melhorias: [...atuais, nova] });
    if (erro) return { ok: false, erro };
    setAberto(i.id);
    return { ok: true };
  }

  async function tirarMelhoria(i: ItemPersonagem, m: Melhoria) {
    if (!confirm(`Tirar ${m.nome} de ${i.nome}?`)) return;
    await mudar(i, { melhorias: (i.melhorias ?? []).filter((x) => x.id !== m.id) });
  }

  async function adicionar(e: EntradaCatalogo, secao: Secao, opcoes: { forcar?: boolean } = {}): Promise<ResultadoAdicionar> {
    if (e.tipo === "modificacao" || e.tipo === "maldicao") {
      const item = alvo ? itens.linhas.find((x) => x.id === alvo) : undefined;
      if (item) return aplicar(item, e, opcoes);
      setProblemaMelhoria(null);
      setSemItem(e);
      return { ok: "pendente" };
    }
    const d = e.dados as Record<string, unknown>;
    if (secao === "inventario" && !opcoes.forcar) {
      const motivos = limites(deRomano(d.categoria as string), Number(d.espacos) || 0);
      if (motivos.length) return { ok: false, erro: motivos.join(" "), podeForcar: eMestre };
    }
    const ordem = itens.linhas.filter((i) => i.secao === secao).length;
    const { data, error } = await supabase()
      .from("personagem_itens")
      .insert({
        personagem_id: p.id,
        catalogo_id: e.id,
        secao,
        tipo: e.tipo,
        nome: e.nome,
        resumo: e.resumo,
        categoria: d.categoria != null ? String(d.categoria) : null,
        espacos: d.espacos != null && Number.isFinite(Number(d.espacos)) ? Number(d.espacos) : null,
        ordem,
        // proteção nova já entra vestida (conta na Defesa)
        ...(e.tipo === "protecao" || (secao === "inventario" && d.defesa != null) ? { equipado: true } : {}),
      })
      .select()
      .single();
    if (error || !data) return { ok: false, erro: `Não foi possível salvar: ${error?.message ?? "o banco não devolveu o item."}` };
    itens.setLinhas((l) => (l.some((x) => x.id === data.id) ? l : [...l, data as ItemPersonagem & Record<string, unknown>]));
    return { ok: true };
  }

  /** Salva a mudança; devolve a mensagem de erro (ou null) e desfaz na tela se o banco recusar. */
  async function mudar(i: ItemPersonagem, patch: Partial<ItemPersonagem>): Promise<string | null> {
    itens.setLinhas((l) => l.map((x) => (x.id === i.id ? { ...x, ...patch } : x)));
    const { error } = await supabase().from("personagem_itens").update(patch).eq("id", i.id);
    if (error) {
      itens.recarregar();
      const msg = `Não foi possível salvar: ${error.message}`;
      setProblemaItem({ id: i.id, erro: msg });
      return msg;
    }
    return null;
  }

  async function maisUm(i: ItemPersonagem) {
    const tentar = async (forcar: boolean) => {
      if (!forcar) {
        const motivos = limites(efeitos.categoria(i).final, Number(i.espacos) || 0);
        if (motivos.length) {
          setProblemaItem({ id: i.id, erro: motivos.join(" "), forcar: eMestre ? () => tentar(true) : undefined });
          return;
        }
      }
      setProblemaItem(null);
      await mudar(i, { quantidade: i.quantidade + 1 });
    };
    await tentar(false);
  }

  async function remover(i: ItemPersonagem) {
    if (!confirm(`Tirar "${i.nome}" da ficha?`)) return;
    itens.setLinhas((l) => l.filter((x) => x.id !== i.id));
    const { error } = await supabase().from("personagem_itens").delete().eq("id", i.id);
    if (error) {
      alert(error.message);
      itens.recarregar();
    }
  }

  function conjurar(i: ItemPersonagem, c: EntradaCatalogo | undefined) {
    const custo = Number(c?.dados.custo_pe ?? 0);
    if (!custo) return;
    if (p.pe_atual < custo) return alert(`Você tem ${p.pe_atual} PE; ${i.nome} custa ${custo}.`);
    dados.ajustar(p, "pe_atual", -custo);
  }

  // todas as habilidades que mexem na ficha ou nas rolagens (não só as de efeitos.ts)
  const efeitosVisiveis = itens.linhas
    .filter((i) => i.secao === "habilidades")
    .map((i) => {
      const r = regraDaHabilidade(i.nome, (i.catalogo_id ? porId.get(i.catalogo_id)?.resumo : null) ?? i.resumo ?? "");
      const velho = efeitos.ativos.find((a) => a.nome === i.nome);
      if (r.modo === "auto") return { nome: i.nome, automatico: r.texto, lembrete: undefined, pendente: velho?.pendente };
      if (r.modo === "antes") return { nome: i.nome, automatico: `Na aba Dados: ${r.texto}`, lembrete: undefined, pendente: velho?.pendente };
      if (r.modo === "ficha") return { nome: i.nome, automatico: undefined, lembrete: r.texto, pendente: velho?.pendente };
      return velho ?? null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <div className="grid gap-5">
      {SECOES.map((s) => {
        const todosDaSecao = itens.linhas.filter((i) => i.secao === s.id);
        const catDe = (i: ItemPersonagem) => categoriaDaArma(i.catalogo_id ? porId.get(i.catalogo_id) : undefined, i);
        const catsPresentes = s.id === "inventario" ? CATEGORIAS_ARMA.filter((c) => todosDaSecao.some((i) => catDe(i) === c.id)) : [];
        const lista =
          s.id !== "inventario" || !filtroArma
            ? todosDaSecao
            : todosDaSecao.filter((i) => (filtroArma === "armas" ? !!catDe(i) : catDe(i) === filtroArma));
        return (
          <section key={s.id} className="folha px-4 pb-4 pt-3" aria-label={s.titulo}>
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="titulo text-xl text-marinho">{s.titulo}</h2>
              {s.id === "inventario" && (
                <span className={`numeros text-sm ${usados > capacidade ? "text-pv" : "text-tinta-suave"}`} title="Espaços usados / capacidade (5 por ponto de Força)">
                  {usados} / {capacidade} espaços
                </span>
              )}
              {s.id === "rituais" && <span className="numeros text-sm text-tinta-suave">PE {p.pe_atual}</span>}
            </div>
            {s.id === "inventario" && efeitos.carga.notas.length > 0 && (
              <p className="-mt-1 mb-1 text-xs italic text-tinta-suave">Carga: {efeitos.carga.notas.join(", ")}</p>
            )}
            {s.id === "inventario" && patente && (
              <div
                className={`mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-sm border px-2.5 py-1.5 text-sm ${
                  contagem.estouradas.length ? "border-pv/50 bg-pv/8" : "border-ouro-escuro/30 bg-pergaminho/50"
                }`}
                role="status"
                aria-label="Limite de itens da patente"
              >
                <span className="titulo text-marinho">{patente.nome}</span>
                {["I", "II", "III", "IV"].map((r, k) => {
                  const lim = patente.limites[k];
                  const u = contagem.usados[k];
                  const acima = u > lim;
                  if (!lim && !u) return null;
                  return (
                    <span key={r} className={`numeros ${acima ? "font-semibold text-pv" : "text-tinta-suave"}`} title={`Categoria ${r}: ${u} de ${lim}`}>
                      {r} {u}/{lim}
                    </span>
                  );
                })}
                {contagem.estouradas.length > 0 && (
                  <span className="basis-full text-sm font-semibold text-pv">
                    ⚠ Acima do limite da patente em {contagem.estouradas.map((k) => ["I", "II", "III", "IV"][k]).join(" e ")}. Fale com o mestre ou tire algo.
                  </span>
                )}
              </div>
            )}
            {s.id === "habilidades" && efeitosVisiveis.length > 0 && (
              <details className="mb-2 rounded-sm border border-ouro-escuro/30 bg-pergaminho/50 px-2.5 py-1.5 text-sm" open={efeitosVisiveis.some((a) => a.pendente)}>
                <summary className="cursor-pointer text-marinho">
                  Efeitos na ficha ({efeitosVisiveis.length})
                  {efeitosVisiveis.some((a) => a.pendente) && <span className="ml-1.5 font-semibold text-pv">· falta escolher</span>}
                </summary>
                <ul className="mt-1 grid gap-1">
                  {efeitosVisiveis.map((a) => (
                    <li key={a.nome}>
                      <b className="font-semibold text-marinho">{a.nome}</b>
                      {a.automatico && <span className="block">✓ {a.automatico}</span>}
                      {a.lembrete && <span className="block italic text-tinta-suave">Lembrete: {a.lembrete}</span>}
                      {a.pendente && <span className="block font-semibold text-pv">⚠ {a.pendente}</span>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {catsPresentes.length > 0 && (
              <div className="-mx-1 mb-1.5 flex flex-wrap gap-1" role="radiogroup" aria-label="Filtrar armas">
                {[{ id: null, nome: "Tudo" }, { id: "armas", nome: "Só armas" }, ...catsPresentes].map((c) => (
                  <button
                    key={c.id ?? "tudo"}
                    role="radio"
                    aria-checked={filtroArma === c.id}
                    onClick={() => setFiltroArma(c.id as typeof filtroArma)}
                    className={`flex items-center gap-1 rounded-sm border px-2 py-0.5 text-sm ${
                      filtroArma === c.id ? "border-marinho bg-marinho text-pergaminho" : "border-ouro-escuro/40 text-tinta hover:bg-ouro-claro/30"
                    }`}
                  >
                    {"icone" in c && <IconeArma categoria={c.id as CategoriaArma} tamanho={14} />}
                    {c.nome}
                  </button>
                ))}
              </div>
            )}
            {s.id === "inventario" && usados > capacidade && (
              <p className="mb-1 text-sm italic text-pv">Sobrecarregado: acima da capacidade de carga.</p>
            )}
            <ul className="divide-y divide-ouro-escuro/15">
              {lista.map((i) => {
                const c = i.catalogo_id ? porId.get(i.catalogo_id) : undefined;
                const exp = aberto === i.id;
                const mel = i.melhorias ?? [];
                const cat = efeitos.categoria(i);
                const favorita = efeitos.favoritaId === i.id;
                const curta =
                  mel.length || cat.reducao
                    ? [
                        cat.texto && `cat. ${cat.texto}${cat.reducao ? ` (−${romano(cat.reducao)} ${cat.por.join(", ")})` : ""}`,
                        i.espacos != null && `${i.espacos} esp.`,
                        mel.length && `${mel.length} ${mel.length === 1 ? "melhoria" : "melhorias"}`,
                      ]
                        .filter(Boolean)
                        .join(", ")
                    : c
                      ? linhaCurta(c)
                      : [i.categoria && `cat. ${i.categoria}`, i.espacos && `${i.espacos} esp.`].filter(Boolean).join(", ");
                const regra = s.id === "habilidades" ? regraDe(i.nome) : undefined;
                const bonusArma = c?.tipo === "arma" ? efeitos.arma(i, c) : null;
                const temBonus = !!bonusArma && (bonusArma.ameaca || bonusArma.dadoExtra || bonusArma.fixo);
                const mun = c?.tipo === "arma" ? municaoCarregada(i, c, itens.linhas, porId) : null;
                const melArma = melhoriasComMunicao(i, mun?.carregada ?? null);
                const arma =
                  c?.tipo === "arma" && c.dados.dano && (melArma.length || temBonus)
                    ? armaComMelhorias(
                        String(c.dados.dano).split("/")[0],
                        Number(c.dados.margem ?? 20),
                        Number(c.dados.multiplicador ?? 2),
                        melArma,
                        /corpo a corpo|arremess/i.test(String(c.dados.subtipo ?? "")) ? forca : 0,
                        bonusArma ?? {},
                      )
                    : null;
                const estado = estadoDoItem(i, c, alternativa);
                const inativo = estado !== "normal";
                const vestivel = s.id === "inventario" && (c?.tipo === "protecao" || i.tipo === "protecao" || c?.dados.defesa != null);
                return (
                  <li key={i.id} className={`py-2 ${inativo ? "opacity-55 grayscale" : ""}`}>
                    <div className="flex items-start gap-2">
                      <button className="min-w-0 flex-1 text-left" onClick={() => setAberto(exp ? null : i.id)} aria-expanded={exp}>
                        <span className="titulo flex items-center gap-1.5 text-marinho">
                          {corElemento(c?.dados.elemento) && (
                            <span className="losango" style={{ background: corElemento(c?.dados.elemento)! }} title={String(c?.dados.elemento)} aria-hidden />
                          )}
                          {catDe(i) && <IconeArma categoria={catDe(i)!} className="shrink-0 text-ouro-escuro" />}
                          {i.nome}
                          {i.quantidade > 1 && <span className="numeros ml-1 text-tinta-suave">×{i.quantidade}</span>}
                          {favorita && (
                            <span className="shrink-0 text-ouro-escuro" title="Arma favorita (A Favorita)" aria-label="Arma favorita">
                              ★
                            </span>
                          )}
                          {s.id === "inventario" && estourou(i) && (
                            <span className="shrink-0 text-sm font-semibold text-pv" title="Acima do limite de categoria da patente">
                              ⚠
                            </span>
                          )}
                          {c && <SeloFonte fonte={c.fonte} daMesa={!!c.mesa_id} className="ml-0.5" />}
                          {i.na_ficha_50 && s.id !== "inventario" && (
                            <span className="shrink-0 rounded-sm border border-ardosia/50 px-1 text-[0.68rem] text-ardosia" title={mestreMec?.textos.opcao50 ?? mecanica.texto("opcao50")}>
                              50%
                            </span>
                          )}
                          {estado === "bloqueado" && (
                            <span className="shrink-0 text-sm text-ardosia" title={mecanica.texto("bloqueado")}>
                              🔒 bloqueado
                            </span>
                          )}
                          {estado === "adormecido" && (
                            <span className="shrink-0 text-sm italic text-ardosia" title={mecanica.texto("adormecido")}>
                              adormecido
                            </span>
                          )}
                          {vestivel && !i.equipado && <span className="shrink-0 text-sm italic text-tinta-suave">guardada</span>}
                        </span>
                        <span className="block truncate text-sm italic text-tinta-suave">
                          {TIPOS[i.tipo ?? ""]?.rotulo ?? "Item"}
                          {curta ? `, ${curta}` : ""}
                        </span>
                      </button>
                      {s.id === "rituais" && c?.dados.custo_pe && !inativo ? (
                        <button
                          onClick={() => conjurar(i, c)}
                          className="shrink-0 rounded-sm border border-ouro-escuro/50 px-2.5 py-1 text-sm text-marinho hover:bg-ouro-claro/30"
                          title="Gasta o custo básico em PE"
                        >
                          Conjurar −{String(c.dados.custo_pe)} PE
                        </button>
                      ) : null}
                    </div>
                    {mun?.usa && mun.compativeis.length > 0 && (
                      <label className="mt-1 flex items-center gap-2 text-sm">
                        <span className={mun.falta ? "font-semibold text-pv" : "text-tinta-suave"}>
                          {mun.falta ? "⚠ Munição:" : "Munição:"}
                        </span>
                        {mun.compativeis.length === 1 ? (
                          <span className="min-w-0 truncate text-tinta">
                            {mun.carregada?.nome}
                            {mun.carregada?.melhorias?.length ? ` (${mun.carregada.melhorias.map((m) => m.nome).join(", ")})` : ""}
                          </span>
                        ) : (
                          <select
                            className="campo min-w-0 flex-1 py-1 text-sm"
                            value={mun.carregada?.id ?? ""}
                            onChange={(e) => mudar(i, { alvo_id: e.target.value || null })}
                            aria-label={`Munição de ${i.nome}`}
                          >
                            <option value="">— escolha o pacote —</option>
                            {mun.compativeis.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.nome}
                                {m.melhorias?.length ? ` (${m.melhorias.map((x) => x.nome).join(", ")})` : " (comum)"}
                                {m.quantidade > 1 ? ` ×${m.quantidade}` : ""}
                              </option>
                            ))}
                          </select>
                        )}
                      </label>
                    )}
                    {mun?.usa && mun.compativeis.length === 0 && exp && (
                      <p className="mt-1 text-sm italic text-tinta-suave">Usa {NOME_MUNICAO[mun.usa].toLowerCase()}; nenhum pacote na ficha.</p>
                    )}
                    {regra?.alvo === "arma" && (
                      <label className="mt-1 flex items-center gap-2 text-sm">
                        <span className={efeitos.alvoDe(i) ? "text-tinta-suave" : "font-semibold text-pv"}>
                          {efeitos.alvoDe(i) ? "Vale para:" : "⚠ Escolha a arma:"}
                        </span>
                        <select
                          className="campo min-w-0 flex-1 py-1 text-sm"
                          value={efeitos.alvoDe(i) ?? ""}
                          onChange={(e) => mudar(i, { alvo_id: e.target.value || null })}
                          aria-label={`Arma de ${i.nome}`}
                        >
                          <option value="">— nenhuma —</option>
                          {armasDaFicha.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.nome}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {regra?.alvoDe && (
                      <p className="mt-0.5 text-sm text-tinta-suave">
                        {efeitos.alvoDe(i)
                          ? `Vale para: ${itens.linhas.find((x) => x.id === efeitos.alvoDe(i))?.nome} (a favorita)`
                          : "⚠ Escolha a arma em A Favorita."}
                      </p>
                    )}
                    {exp && (
                      <div className="mt-1.5 rounded-sm bg-pergaminho/60 p-2.5 text-[0.95rem]">
                        {inativo && (
                          <p className="mb-1.5 text-sm italic text-ardosia">
                            <IconeAlternativa /> {mecanica.texto(estado === "bloqueado" ? "bloqueado" : "adormecido")}
                          </p>
                        )}
                        {s.id !== "inventario" && (
                          <label className="mb-1.5 flex items-center gap-2 text-sm">
                            <input type="checkbox" className="!w-4" checked={!!i.na_ficha_50} onChange={(e) => mudar(i, { na_ficha_50: e.target.checked })} />
                            {mestreMec?.textos.opcao50 ?? mecanica.texto("opcao50")}
                          </label>
                        )}
                        {vestivel && (
                          <label className="mb-1.5 flex items-center gap-2 text-sm">
                            <input type="checkbox" className="!w-4" checked={!!i.equipado} onChange={(e) => mudar(i, { equipado: e.target.checked })} />
                            Vestindo (conta na Defesa)
                          </label>
                        )}
                        {(c?.resumo || i.resumo) && <p>{c?.resumo || i.resumo}</p>}
                        {c?.descricao && <p className="mt-1.5 whitespace-pre-wrap">{c.descricao}</p>}
                        {aceitaMelhoria(i) && (
                          <div className="mt-2 border-t border-ouro-escuro/20 pt-2">
                            <p className="titulo text-sm text-marinho">Modificações e maldições</p>
                            {mel.length > 0 ? (
                              <ul className="mt-1 grid gap-1">
                                {mel.map((m) => (
                                  <li key={m.id} className="flex items-start gap-2">
                                    <span className={`losango mt-1.5 ${m.tipo === "maldicao" ? "bg-pv" : "bg-ouro-escuro"}`} aria-hidden />
                                    <span className="min-w-0 flex-1">
                                      <b className="font-semibold text-marinho">{m.nome}</b>
                                      {m.tipo === "maldicao" && m.elemento ? <span className="text-tinta-suave"> ({m.elemento})</span> : null}
                                      <span className="block text-sm">{m.efeito}</span>
                                      {(() => {
                                        const aviso = avisoEncaixe(m.catalogo_id ? porId.get(m.catalogo_id) : undefined, i, c);
                                        return aviso ? (
                                          <span className="mt-0.5 block text-sm font-semibold text-pv" role="note">
                                            ⚠ {aviso}
                                          </span>
                                        ) : null;
                                      })()}
                                    </span>
                                    <button onClick={() => tirarMelhoria(i, m)} className="px-1 text-tinta-suave hover:text-pv" aria-label={`Tirar ${m.nome}`}>
                                      ✕
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-sm italic text-tinta-suave">Nenhuma ainda.</p>
                            )}
                            {(mel.length > 0 || cat.reducao > 0) && (
                              <p className="mt-1 text-sm">
                                Categoria{" "}
                                <b className="numeros">{cat.texto ?? "?"}</b>
                                {i.categoria && (
                                  <span className="text-tinta-suave">
                                    {" "}(base {i.categoria}
                                    {mel.length ? `, ${mel.length} ${mel.length === 1 ? "melhoria" : "melhorias"}` : ""}
                                    {cat.reducao ? `, −${romano(cat.reducao)} por ${cat.por.join(", ")}` : ""})
                                  </span>
                                )}
                              </p>
                            )}
                            {bonusArma && bonusArma.notas.length > 0 && (
                              <p className="mt-0.5 text-sm text-tinta-suave">{bonusArma.notas.join(" · ")}</p>
                            )}
                            {arma && (
                              <p className="mt-0.5 text-sm">
                                Para rolar:{" "}
                                <span className="numeros">
                                  dano {arma.dano}, crítico {arma.margem}/×{arma.multiplicador}
                                  {arma.ataque ? `, ataque +${arma.ataque}` : ""}
                                </span>
                              </p>
                            )}
                            <button
                              onClick={() => {
                                setAlvo(i.id);
                                setCatalogoAberto("melhorias");
                              }}
                              className="mt-1.5 rounded-sm border border-ouro-escuro/40 px-2.5 py-1 text-sm text-marinho"
                            >
                              + Modificação ou maldição
                            </button>
                          </div>
                        )}
                        {c && (
                          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                            {detalhes(c).map(([k, v]) => (
                              <div key={k} className="contents">
                                <dt className="text-tinta-suave">{k}</dt>
                                <dd>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        )}
                        <label className="mt-2 block text-sm">
                          <span className="text-tinta-suave">Sua anotação</span>
                          <textarea
                            className="campo mt-0.5 min-h-14 w-full text-base"
                            defaultValue={i.nota}
                            placeholder="Munição restante, quem deu…"
                            onBlur={(e) => e.target.value !== i.nota && mudar(i, { nota: e.target.value })}
                          />
                        </label>
                        {problemaItem?.id === i.id && (
                          <AvisoLimite erro={problemaItem.erro} onForcar={problemaItem.forcar} onFechar={() => setProblemaItem(null)} />
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                          {s.id === "inventario" && (
                            <span className="flex items-center overflow-hidden rounded-sm border border-ouro-escuro/40">
                              <button className="px-2.5 py-1" onClick={() => mudar(i, { quantidade: Math.max(1, i.quantidade - 1) })} aria-label="Menos um">
                                −
                              </button>
                              <span className="numeros px-2">{i.quantidade}</span>
                              <button className="px-2.5 py-1" onClick={() => maisUm(i)} aria-label="Mais um">
                                +
                              </button>
                            </span>
                          )}
                          {c?.tipo === "arma" && c.dados.dano ? (
                            <span className="text-tinta-suave">Pronta para rolar em Dados, na aba “Da ficha”.</span>
                          ) : null}
                          {c?.mesa_id && (eMestre || c.criado_por === userId) && (
                            <button onClick={() => setEditandoMesa(c)} className="px-2 py-1 text-marinho underline underline-offset-2">
                              Editar item da mesa
                            </button>
                          )}
                          <button onClick={() => remover(i)} className="ml-auto px-2 py-1 text-pv underline underline-offset-2">
                            Tirar da ficha
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
              {lista.length === 0 && <li className="py-2 italic text-tinta-suave">{s.vazio}</li>}
            </ul>
            <button
              onClick={() => setCatalogoAberto(s.filtro)}
              className="mt-2 w-full rounded-sm border border-dashed border-ouro-escuro/60 py-2 text-marinho"
            >
              + Adicionar do catálogo
            </button>
          </section>
        );
      })}

      {catalogoAberto !== false && (
        <NavegadorCatalogo
          mesaId={p.mesa_id}
          userId={userId}
          filtroInicial={catalogoAberto}
          onEscolher={adicionar}
          onFechar={() => {
            setCatalogoAberto(false);
            setAlvo(null);
          }}
        />
      )}

      {editandoMesa && (
        <div role="dialog" aria-modal="true" aria-label={`Editar ${editandoMesa.nome}`} className="fixed inset-0 z-50 grid place-items-end bg-black/50 sm:place-items-center">
          <div className="folha-solida max-h-[92dvh] w-full max-w-md overflow-y-auto p-4">
            <h2 className="titulo text-lg text-marinho">Editar {editandoMesa.nome}</h2>
            <p className="mb-2 text-sm text-tinta-suave">Vale para o catálogo da mesa e para todas as fichas que já têm este item.</p>
            <FormItemMesa
              mesaId={p.mesa_id}
              userId={userId}
              inicial={editandoMesa}
              onSalvo={() => {
                setEditandoMesa(null);
                itens.recarregar();
              }}
              onCancelar={() => setEditandoMesa(null)}
            />
          </div>
        </div>
      )}

      {semItem && (
        <div role="dialog" aria-modal="true" aria-label={`Aplicar ${semItem.nome}`} className="fixed inset-0 z-50 grid place-items-end bg-black/50 sm:place-items-center">
          <div className="folha-solida w-full max-w-md p-4">
            <h2 className="titulo text-lg text-marinho">Aplicar {semItem.nome} em qual item?</h2>
            <p className="text-sm text-tinta-suave">
              {semItem.tipo === "maldicao" ? "Maldições" : "Modificações"} entram no item e aumentam a categoria dele.
            </p>
            <ul className="mt-2 max-h-72 divide-y divide-ouro-escuro/15 overflow-auto">
              {itens.linhas
                .filter(aceitaMelhoria)
                .map((i) => ({ i, aviso: avisoEncaixe(semItem, i, i.catalogo_id ? porId.get(i.catalogo_id) : undefined) }))
                .sort((a, b) => Number(!!a.aviso) - Number(!!b.aviso))
                .map(({ i, aviso }) => (
                <li key={i.id} className={aviso ? "opacity-60" : ""}>
                  <button
                    className="w-full py-2 text-left"
                    onClick={async () => {
                      const e = semItem;
                      const tentar = async (op: { forcar?: boolean; encaixe?: boolean }): Promise<void> => {
                        const r = await aplicar(i, e, op);
                        if (r.ok === true) {
                          setProblemaMelhoria(null);
                          setSemItem(null);
                          setCatalogoAberto(false);
                        } else if (r.ok === false) {
                          setProblemaMelhoria({
                            erro: `${i.nome}: ${r.erro}`,
                            forcar: r.podeForcar ? () => tentar(r.tipo === "encaixe" ? { ...op, encaixe: true } : { ...op, forcar: true }) : undefined,
                          });
                        }
                      };
                      await tentar({});
                    }}
                  >
                    <span className="titulo text-marinho">{i.nome}</span>
                    <span className="block text-sm italic text-tinta-suave">
                      {TIPOS[i.tipo ?? ""]?.rotulo ?? "Item"}
                      {aviso ? ", não combina" : ""}
                    </span>
                  </button>
                </li>
              ))}
              {!itens.linhas.some(aceitaMelhoria) && (
                <li className="py-2 italic text-tinta-suave">Adicione primeiro uma arma, proteção ou acessório ao inventário.</li>
              )}
            </ul>
            {problemaMelhoria && (
              <AvisoLimite erro={problemaMelhoria.erro} onForcar={problemaMelhoria.forcar} onFechar={() => setProblemaMelhoria(null)} />
            )}
            <button className="mt-2 text-tinta-suave underline underline-offset-2" onClick={() => { setSemItem(null); setProblemaMelhoria(null); }}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const fmtEsp = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

function normal(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Cor de cada elemento do Outro Lado (Sangue, Morte, Conhecimento, Energia, Medo). */
function corElemento(e: unknown): string | null {
  const n = normal(String(e ?? ""));
  if (n.startsWith("sangue")) return "var(--color-el-sangue)";
  if (n.startsWith("morte")) return "var(--color-el-morte)";
  if (n.startsWith("conhecimento")) return "var(--color-el-conhecimento)";
  if (n.startsWith("energia")) return "var(--color-el-energia)";
  if (n.startsWith("medo")) return "var(--color-el-medo)";
  return null;
}
