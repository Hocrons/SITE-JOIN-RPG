"use client";

import { useState } from "react";
import {
  FACCOES_BESTIARIO, TAMANHOS, TIPOS_ACAO, expressaoDoLivro,
  type AcaoAmeaca, type EntradaBestiario, type FichaAmeaca,
} from "@/lib/bestiario";
import { expressaoValida } from "@/lib/dados";

const CAMPO = "w-full min-w-0 rounded-sm border border-ouro/25 bg-noite px-2 py-1.5 text-nevoa placeholder:text-nevoa/35";
const ATRS = ["AGI", "FOR", "INT", "PRE", "VIG"] as const;

type Rascunho = Omit<EntradaBestiario, "id" | "mesa_id" | "criado_em" | "atualizado_em"> & { id?: string };

/** Formulário da ficha de ameaça (mesmos blocos do livro). */
export function EditorBestiario({
  inicial, tokens, onSalvar, onCancelar,
}: {
  inicial: Rascunho;
  /** Personagens da biblioteca de tokens: chave base → nome. */
  tokens: { chave: string; nome: string }[];
  onSalvar: (r: Rascunho) => Promise<void>;
  onCancelar: () => void;
}) {
  const [r, setR] = useState<Rascunho>(() => JSON.parse(JSON.stringify(inicial)));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const f = r.ficha;
  const mudarFicha = (patch: Partial<FichaAmeaca>) => setR({ ...r, ficha: { ...f, ...patch } });

  function validar(): string | null {
    if (!r.nome.trim()) return "Dê um nome à ficha.";
    const testes: [string, string | undefined][] = [
      ["Percepção", f.sentidos?.percepcao], ["Iniciativa", f.sentidos?.iniciativa],
      ["Fortitude", f.testes?.fortitude], ["Reflexos", f.testes?.reflexos], ["Vontade", f.testes?.vontade],
      ...(f.pericias ?? []).map((p) => [p.nome || "perícia", p.teste] as [string, string]),
      ...(f.acoes ?? []).map((a) => [`${a.nome || "ação"} (teste)`, a.teste] as [string, string | undefined]),
    ];
    for (const [nome, t] of testes) if (t && t.trim() && !expressaoDoLivro(t)) return `${nome}: “${t}” não é um teste válido. Use 2O+10 ou 2d20+10.`;
    for (const a of f.acoes ?? []) if (a.dano && !expressaoValida(a.dano.replace(/\s/g, ""))) return `${a.nome || "Ação"}: dano “${a.dano}” não é uma expressão de dados (ex.: 2d6+5).`;
    if (f.presenca?.dano && !expressaoValida(f.presenca.dano.replace(/\s/g, ""))) return `Presença perturbadora: dano “${f.presenca.dano}” inválido.`;
    return null;
  }

  async function salvar() {
    const e = validar();
    if (e) return setErro(e);
    setSalvando(true);
    setErro(null);
    try {
      await onSalvar({ ...r, nome: r.nome.trim() });
    } catch (x) {
      setErro(x instanceof Error ? x.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  const acoes = f.acoes ?? [];
  const mudarAcao = (i: number, patch: Partial<AcaoAmeaca>) => mudarFicha({ acoes: acoes.map((a, j) => (j === i ? { ...a, ...patch } : a)) });

  return (
    <div className="painel grid gap-3 p-4 text-nevoa">
      <h2 className="titulo text-xl text-ouro-claro">{r.id ? `Editar ${inicial.nome}` : "Nova ficha"}</h2>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Campo rotulo="Nome" larg>
          <input className={CAMPO} value={r.nome} onChange={(x) => setR({ ...r, nome: x.target.value })} />
        </Campo>
        <Campo rotulo="VD">
          <input className={`${CAMPO} numeros`} type="number" min={0} value={r.vd} onChange={(x) => setR({ ...r, vd: Math.max(0, Number(x.target.value) || 0) })} />
        </Campo>
        <Campo rotulo="Tipo">
          <select className={CAMPO} value={r.tipo} onChange={(x) => setR({ ...r, tipo: x.target.value as Rascunho["tipo"] })}>
            <option value="ameaca">Ameaça</option>
            <option value="npc">NPC</option>
          </select>
        </Campo>
        <Campo rotulo="Facção">
          <select className={CAMPO} value={r.faccao} onChange={(x) => setR({ ...r, faccao: x.target.value as Rascunho["faccao"] })}>
            {FACCOES_BESTIARIO.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nome}
              </option>
            ))}
          </select>
        </Campo>
        <Campo rotulo="Token (id do manifest)" larg>
          <select className={CAMPO} value={r.token_chave ?? ""} onChange={(x) => setR({ ...r, token_chave: x.target.value || null })}>
            <option value="">— sem token —</option>
            {tokens.map((t) => (
              <option key={t.chave} value={t.chave}>
                {t.nome} ({t.chave})
              </option>
            ))}
            {r.token_chave && !tokens.some((t) => t.chave === r.token_chave) && <option value={r.token_chave}>{r.token_chave} (não está na biblioteca)</option>}
          </select>
        </Campo>
        <Campo rotulo="Descritores">
          <input className={CAMPO} placeholder="Sangue, criatura" value={f.descritores ?? ""} onChange={(x) => mudarFicha({ descritores: x.target.value })} />
        </Campo>
        <Campo rotulo="Tamanho">
          <select className={CAMPO} value={f.tamanho ?? "Médio"} onChange={(x) => mudarFicha({ tamanho: x.target.value })}>
            {TAMANHOS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Campo>
      </div>

      <Bloco titulo="Presença perturbadora (opcional)">
        <div className="grid grid-cols-3 gap-2">
          <Campo rotulo="DT">
            <input className={`${CAMPO} numeros`} type="number" value={f.presenca?.dt ?? ""} onChange={(x) => mudarFicha({ presenca: { ...f.presenca, dt: x.target.value ? Number(x.target.value) : undefined } })} />
          </Campo>
          <Campo rotulo="Dano mental">
            <input className={CAMPO} placeholder="4d6" value={f.presenca?.dano ?? ""} onChange={(x) => mudarFicha({ presenca: { ...f.presenca, dano: x.target.value } })} />
          </Campo>
          <Campo rotulo="Imunidade">
            <input className={CAMPO} placeholder="NEX 45%+ é imune" value={f.presenca?.imunidade ?? ""} onChange={(x) => mudarFicha({ presenca: { ...f.presenca, imunidade: x.target.value } })} />
          </Campo>
        </div>
      </Bloco>

      <Bloco titulo="Sentidos, Defesa e resistências" dica="Testes no formato do livro: 2O+10 (ou 2d20+10).">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Campo rotulo="Percepção">
            <input className={CAMPO} value={f.sentidos?.percepcao ?? ""} onChange={(x) => mudarFicha({ sentidos: { ...f.sentidos, percepcao: x.target.value } })} />
          </Campo>
          <Campo rotulo="Iniciativa">
            <input className={CAMPO} value={f.sentidos?.iniciativa ?? ""} onChange={(x) => mudarFicha({ sentidos: { ...f.sentidos, iniciativa: x.target.value } })} />
          </Campo>
          <Campo rotulo="Sentidos especiais" larg>
            <input className={CAMPO} placeholder="Percepção às cegas, visão no escuro" value={f.sentidos?.especiais ?? ""} onChange={(x) => mudarFicha({ sentidos: { ...f.sentidos, especiais: x.target.value } })} />
          </Campo>
          <Campo rotulo="Defesa">
            <input className={`${CAMPO} numeros`} type="number" value={f.defesa ?? ""} onChange={(x) => mudarFicha({ defesa: x.target.value ? Number(x.target.value) : null })} />
          </Campo>
          <Campo rotulo="Fortitude">
            <input className={CAMPO} value={f.testes?.fortitude ?? ""} onChange={(x) => mudarFicha({ testes: { ...f.testes, fortitude: x.target.value } })} />
          </Campo>
          <Campo rotulo="Reflexos">
            <input className={CAMPO} value={f.testes?.reflexos ?? ""} onChange={(x) => mudarFicha({ testes: { ...f.testes, reflexos: x.target.value } })} />
          </Campo>
          <Campo rotulo="Vontade">
            <input className={CAMPO} value={f.testes?.vontade ?? ""} onChange={(x) => mudarFicha({ testes: { ...f.testes, vontade: x.target.value } })} />
          </Campo>
          <Campo rotulo="PV">
            <input className={`${CAMPO} numeros`} type="number" min={0} value={f.pv ?? ""} onChange={(x) => mudarFicha({ pv: Number(x.target.value) || 0 })} />
          </Campo>
          <Campo rotulo="Machucado">
            <input className={`${CAMPO} numeros`} type="number" min={0} placeholder={String(Math.floor((f.pv ?? 0) / 2))} value={f.machucado ?? ""} onChange={(x) => mudarFicha({ machucado: x.target.value ? Number(x.target.value) : undefined })} />
          </Campo>
          <Campo rotulo="Deslocamento">
            <input className={CAMPO} placeholder="9m" value={f.deslocamento ?? ""} onChange={(x) => mudarFicha({ deslocamento: x.target.value })} />
          </Campo>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <Campo rotulo="Resistências">
            <input className={CAMPO} placeholder="Balístico 5, Sangue 10" value={f.resistencias ?? ""} onChange={(x) => mudarFicha({ resistencias: x.target.value })} />
          </Campo>
          <Campo rotulo="Vulnerabilidades">
            <input className={CAMPO} placeholder="Morte" value={f.vulnerabilidades ?? ""} onChange={(x) => mudarFicha({ vulnerabilidades: x.target.value })} />
          </Campo>
          <Campo rotulo="Imunidades">
            <input className={CAMPO} value={f.imunidades ?? ""} onChange={(x) => mudarFicha({ imunidades: x.target.value })} />
          </Campo>
        </div>
      </Bloco>

      <Bloco titulo="Atributos e perícias">
        <div className="grid grid-cols-5 gap-2">
          {ATRS.map((a) => (
            <Campo key={a} rotulo={a}>
              <input
                className={`${CAMPO} numeros text-center`}
                type="number"
                value={f.atributos?.[a] ?? 0}
                onChange={(x) => mudarFicha({ atributos: { ...f.atributos, [a]: Number(x.target.value) || 0 } })}
              />
            </Campo>
          ))}
        </div>
        <ul className="mt-2 grid gap-1.5">
          {(f.pericias ?? []).map((p, i) => (
            <li key={i} className="grid grid-cols-[1fr_7rem_auto] gap-2">
              <input className={CAMPO} placeholder="Furtividade" value={p.nome} onChange={(x) => mudarFicha({ pericias: (f.pericias ?? []).map((q, j) => (j === i ? { ...q, nome: x.target.value } : q)) })} />
              <input className={CAMPO} placeholder="2O+13" value={p.teste} onChange={(x) => mudarFicha({ pericias: (f.pericias ?? []).map((q, j) => (j === i ? { ...q, teste: x.target.value } : q)) })} />
              <Tirar onClick={() => mudarFicha({ pericias: (f.pericias ?? []).filter((_, j) => j !== i) })} />
            </li>
          ))}
        </ul>
        <Mais onClick={() => mudarFicha({ pericias: [...(f.pericias ?? []), { nome: "", teste: "" }] })}>+ Perícia</Mais>
      </Bloco>

      <Bloco titulo="Ações" dica="Clique no nome da ação na ficha para rolar o ataque e o dano.">
        <ul className="grid gap-2">
          {acoes.map((a, i) => (
            <li key={i} className="grid gap-1.5 rounded-sm border border-ouro/15 p-2">
              <div className="grid grid-cols-[7rem_1fr_1fr_auto] gap-2">
                <select className={CAMPO} value={a.tipo} onChange={(x) => mudarAcao(i, { tipo: x.target.value as AcaoAmeaca["tipo"] })} aria-label="Tipo de ação">
                  {TIPOS_ACAO.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <input className={CAMPO} placeholder="Nome (Lança)" value={a.nome} onChange={(x) => mudarAcao(i, { nome: x.target.value })} />
                <input className={CAMPO} placeholder="Corpo a corpo x2" value={a.alcance ?? ""} onChange={(x) => mudarAcao(i, { alcance: x.target.value })} />
                <Tirar onClick={() => mudarFicha({ acoes: acoes.filter((_, j) => j !== i) })} />
              </div>
              <div className="grid grid-cols-4 gap-2">
                <input className={CAMPO} placeholder="Teste 2O+12" value={a.teste ?? ""} onChange={(x) => mudarAcao(i, { teste: x.target.value })} aria-label="Teste" />
                <input className={CAMPO} placeholder="Crítico 19/x3" value={a.critico ?? ""} onChange={(x) => mudarAcao(i, { critico: x.target.value })} aria-label="Crítico" />
                <input className={CAMPO} placeholder="Dano 1d8+8" value={a.dano ?? ""} onChange={(x) => mudarAcao(i, { dano: x.target.value })} aria-label="Dano" />
                <input className={CAMPO} placeholder="perfuração" value={a.tipo_dano ?? ""} onChange={(x) => mudarAcao(i, { tipo_dano: x.target.value })} aria-label="Tipo de dano" />
              </div>
              <input className={CAMPO} placeholder="Descrição (efeitos, condições, custo)" value={a.descricao ?? ""} onChange={(x) => mudarAcao(i, { descricao: x.target.value })} />
            </li>
          ))}
        </ul>
        <Mais onClick={() => mudarFicha({ acoes: [...acoes, { tipo: "padrao", nome: "" }] })}>+ Ação</Mais>
      </Bloco>

      <Bloco titulo="Habilidades" dica="Dados na descrição (ex.: 2d6) viram botões de rolagem.">
        <ul className="grid gap-1.5">
          {(f.habilidades ?? []).map((h, i) => (
            <li key={i} className="grid grid-cols-[12rem_1fr_auto] gap-2">
              <input className={CAMPO} placeholder="Nome" value={h.nome} onChange={(x) => mudarFicha({ habilidades: (f.habilidades ?? []).map((q, j) => (j === i ? { ...q, nome: x.target.value } : q)) })} />
              <textarea className={`${CAMPO} min-h-9`} rows={1} placeholder="O que faz" value={h.descricao} onChange={(x) => mudarFicha({ habilidades: (f.habilidades ?? []).map((q, j) => (j === i ? { ...q, descricao: x.target.value } : q)) })} />
              <Tirar onClick={() => mudarFicha({ habilidades: (f.habilidades ?? []).filter((_, j) => j !== i) })} />
            </li>
          ))}
        </ul>
        <Mais onClick={() => mudarFicha({ habilidades: [...(f.habilidades ?? []), { nome: "", descricao: "" }] })}>+ Habilidade</Mais>
      </Bloco>

      <Bloco titulo="Nota do mestre">
        <textarea className={`${CAMPO} min-h-20`} value={r.nota} onChange={(x) => setR({ ...r, nota: x.target.value })} placeholder="Táticas, motivação, onde aparece…" />
      </Bloco>

      {erro && <p role="alert" className="text-sm text-sangue-vivo">⚠ {erro}</p>}
      <div className="flex justify-end gap-3">
        <button onClick={onCancelar} className="px-3 text-nevoa/70 underline underline-offset-2">
          Cancelar
        </button>
        <button onClick={salvar} disabled={salvando} className="botao-ouro px-5 py-2">
          {salvando ? "Salvando…" : "Salvar ficha"}
        </button>
      </div>
    </div>
  );
}

function Campo({ rotulo, larg, children }: { rotulo: string; larg?: boolean; children: React.ReactNode }) {
  return (
    <label className={`grid gap-0.5 text-sm ${larg ? "col-span-2" : ""}`}>
      <span className="text-nevoa/60">{rotulo}</span>
      {children}
    </label>
  );
}
function Bloco({ titulo, dica, children }: { titulo: string; dica?: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-ouro/20 pt-2">
      <legend className="titulo pr-2 text-ouro-claro">{titulo}</legend>
      {dica && <p className="mb-1.5 text-xs italic text-nevoa/50">{dica}</p>}
      {children}
    </fieldset>
  );
}
function Tirar({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="px-2 text-xl leading-none text-nevoa/50 hover:text-sangue-vivo" aria-label="Remover">
      ×
    </button>
  );
}
function Mais({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="mt-1.5 text-sm text-ouro-claro underline underline-offset-2">
      {children}
    </button>
  );
}
