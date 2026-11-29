"use client";

import { useEffect, useState } from "react";

/** Altura do personagem em metros, com ajuste fino e "automática" (sem altura). */
export function CampoAltura({ valor, onMudar, ajuda }: { valor: number | null | undefined; onMudar: (m: number | null) => void; ajuda?: string }) {
  const [texto, setTexto] = useState(valor ? fmt(valor) : "");
  useEffect(() => setTexto(valor ? fmt(valor) : ""), [valor]);
  const fixar = (m: number) => onMudar(Math.round(Math.min(20, Math.max(0.2, m)) * 100) / 100);
  const base = valor ?? 1.75;
  return (
    <div className="grid gap-1">
      <span className="text-sm text-nevoa/70">Altura do personagem</span>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => fixar(base - 0.05)} className="h-8 w-8 rounded-sm border border-ouro/25 text-ouro-claro" aria-label="Diminuir 5 cm">
          −
        </button>
        <input
          inputMode="decimal"
          value={texto}
          placeholder="auto"
          onChange={(e) => setTexto(e.target.value)}
          onBlur={() => {
            const t = texto.trim().replace(",", ".").replace(/m$/i, "");
            if (!t) return onMudar(null);
            const n = Number(t);
            // aceita "170" (cm) ou "1,70" (m)
            if (Number.isFinite(n) && n > 0) fixar(n > 20 ? n / 100 : n);
            else setTexto(valor ? fmt(valor) : "");
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          className="numeros w-20 rounded-sm border border-ouro/25 bg-noite px-2 py-1 text-center text-nevoa"
          aria-label="Altura em metros"
        />
        <span className="text-sm text-nevoa/60">m</span>
        <button type="button" onClick={() => fixar(base + 0.05)} className="h-8 w-8 rounded-sm border border-ouro/25 text-ouro-claro" aria-label="Aumentar 5 cm">
          +
        </button>
        {valor != null && (
          <button type="button" onClick={() => onMudar(null)} className="ml-1 text-sm text-nevoa/55 underline underline-offset-2">
            automática
          </button>
        )}
      </div>
      {ajuda && <p className="text-xs text-nevoa/50">{ajuda}</p>}
    </div>
  );
}

const fmt = (m: number) => m.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
