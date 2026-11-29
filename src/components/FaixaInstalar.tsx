"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/lib/app";

const CHAVE = "paratus-faixa-app";

/** Lembrete discreto (só no celular, enquanto o app não está instalado). Some ao fechar. */
export function FaixaInstalar({ onVer }: { onVer: () => void }) {
  const app = useApp();
  const [fechada, setFechada] = useState(true);
  useEffect(() => {
    try {
      setFechada(localStorage.getItem(CHAVE) === "1");
    } catch {
      setFechada(false);
    }
  }, []);
  if (!app.celular || app.instalado || fechada) return null;
  const fechar = () => {
    setFechada(true);
    try {
      localStorage.setItem(CHAVE, "1");
    } catch {}
  };
  return (
    <div className="mb-3 flex items-center gap-2 rounded-sm border border-ouro/35 bg-noite/90 px-3 py-2 text-sm text-nevoa" role="note">
      <span className="min-w-0 flex-1">Instale o Paratus no celular e receba o aviso da sua vez.</span>
      <button
        onClick={async () => {
          if (app.podeInstalarDireto) await app.instalar();
          else onVer();
        }}
        className="shrink-0 rounded-sm border border-ouro/50 px-2.5 py-1 text-ouro-claro"
      >
        {app.podeInstalarDireto ? "Instalar" : "Ver como"}
      </button>
      <button onClick={fechar} aria-label="Fechar" className="shrink-0 px-1 text-lg leading-none text-nevoa/60">
        ×
      </button>
    </div>
  );
}
