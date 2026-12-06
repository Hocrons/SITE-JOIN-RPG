import { useSyncExternalStore } from 'react';

/**
 * Sheet numbers sent by the Paratus site (same calculation as its 2D board): deslocamento, attacks with range,
 * conditions. Display/aid only on the client; anything enforced is checked by the server (MAP-3).
 */
export interface SheetAttack {
  nome: string;
  alcanceM: number | null;
  corpoACorpo: boolean;
  ritual: boolean;
  texto: string;
}

export interface Sheet {
  nome: string;
  tipo: string;
  deslocamentoM: number | null;
  condicoes: string[];
  ataques: SheetAttack[];
}

const str = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);

/** Keeps only well-formed entries (ids ≤ 64 chars, at most 200 sheets, 40 attacks each). */
export function parseSheets(data: unknown): Record<string, Sheet> | null {
  if (!data || typeof data !== 'object' || (data as { type?: unknown }).type !== 'paratus-vtt-sheets') return null;
  const raw = (data as { fichas?: unknown }).fichas;
  if (!raw || typeof raw !== 'object') return null;
  const out: Record<string, Sheet> = {};
  for (const [id, v] of Object.entries(raw as Record<string, unknown>).slice(0, 200)) {
    if (id.length > 64 || !v || typeof v !== 'object') continue;
    const s = v as Record<string, unknown>;
    out[id] = {
      nome: str(s.nome) || 'Sem nome',
      tipo: str(s.tipo, 16) || 'pj',
      deslocamentoM: num(s.deslocamentoM, 300),
      condicoes: Array.isArray(s.condicoes) ? s.condicoes.slice(0, 40).map((c) => str(c, 60)).filter(Boolean) : [],
      ataques: Array.isArray(s.ataques)
        ? s.ataques.slice(0, 40).flatMap((a) => {
            if (!a || typeof a !== 'object') return [];
            const x = a as Record<string, unknown>;
            return [{ nome: str(x.nome) || 'Ataque', alcanceM: num(x.alcanceM, 1000), corpoACorpo: x.corpoACorpo === true, ritual: x.ritual === true, texto: str(x.texto, 40) }];
          })
        : [],
    };
  }
  return out;
}

let sheets: Record<string, Sheet> = {};
const listeners = new Set<() => void>();

export function setSheets(next: Record<string, Sheet>): void {
  sheets = next;
  for (const l of listeners) l();
}

export function useSheets(): Record<string, Sheet> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => sheets,
  );
}

export const PARATUS_SYSTEM = 'paratus';
export const pcUserId = (personagemId: string) => `paratus-pc:${personagemId}`;
