"use client";

import { ContextoMestre } from "@/lib/mecanicas";
import { MECANICAS_MESTRE } from "@/lib/mecanicasMestre";

/** Entrega os textos do mestre das mecânicas secretas às telas de /mestre. */
export function ProvedorMestre({ children }: { children: React.ReactNode }) {
  return <ContextoMestre.Provider value={MECANICAS_MESTRE}>{children}</ContextoMestre.Provider>;
}
