"use client";

/** Resultado de tentar pôr algo na ficha: só "ok: true" quer dizer que o banco salvou. */
export type ResultadoAdicionar =
  | { ok: true }
  | { ok: "pendente" }
  | { ok: false; erro: string; podeForcar?: boolean; rotuloForcar?: string; tipo?: "limite" | "encaixe" };


/** Aviso de limite (patente, carga, encaixe) com "Adicionar mesmo assim" quando permitido. */
export function AvisoLimite({ erro, onForcar, rotuloForcar = "Adicionar mesmo assim", onFechar }: {
  erro: string;
  onForcar?: () => void;
  rotuloForcar?: string;
  onFechar?: () => void;
}) {
  return (
    <div role="alert" className="mt-1.5 rounded-sm border border-pv/50 bg-pv/8 px-2.5 py-1.5 text-sm text-pv">
      <p>⚠ {erro}</p>
      {(onForcar || onFechar) && (
        <p className="mt-1 flex flex-wrap gap-3">
          {onForcar && (
            <button type="button" onClick={onForcar} className="font-semibold underline underline-offset-2">
              {rotuloForcar}
            </button>
          )}
          {onFechar && (
            <button type="button" onClick={onFechar} className="text-tinta-suave underline underline-offset-2">
              Entendi
            </button>
          )}
        </p>
      )}
    </div>
  );
}

