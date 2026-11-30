import type { EntradaCatalogo, ItemPersonagem } from "./catalogo";

/**
 * Como cada item da ficha fica quando a ficha alternativa (50%) está em uso:
 *  - poderes, habilidades e rituais só valem se marcados "também na ficha de 50%";
 *  - itens paranormais/amaldiçoados ficam adormecidos (sem efeito); mundanos seguem normais;
 *  - maldições aplicadas a um item mundano adormecem, o item continua funcionando.
 */
export type EstadoItem = "normal" | "bloqueado" | "adormecido";

export function ehParanormal(i: Pick<ItemPersonagem, "tipo">, c: EntradaCatalogo | undefined) {
  const tipo = c?.tipo ?? i.tipo;
  if (tipo === "item_amaldicoado" || tipo === "maldicao") return true;
  const d = (c?.dados ?? {}) as Record<string, unknown>;
  if (d.paranormal === true) return true;
  if (/paranormal/i.test(String(d.subtipo ?? ""))) return true;
  return false;
}

export function estadoDoItem(i: ItemPersonagem, c: EntradaCatalogo | undefined, alternativa: boolean): EstadoItem {
  if (!alternativa) return "normal";
  if (i.secao === "habilidades" || i.secao === "rituais") return i.na_ficha_50 ? "normal" : "bloqueado";
  return ehParanormal(i, c) ? "adormecido" : "normal";
}

/** Itens que valem agora (os bloqueados e adormecidos saem; maldições adormecem). */
export function itensEmUso(itens: ItemPersonagem[], porId: Map<string, EntradaCatalogo>, alternativa: boolean): ItemPersonagem[] {
  if (!alternativa) return itens;
  return itens
    .filter((i) => estadoDoItem(i, i.catalogo_id ? porId.get(i.catalogo_id) : undefined, true) === "normal")
    .map((i) => (i.melhorias?.some((m) => m.tipo === "maldicao") ? { ...i, melhorias: i.melhorias.filter((m) => m.tipo !== "maldicao") } : i));
}
