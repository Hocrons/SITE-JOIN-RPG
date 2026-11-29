"use client";

import { useEffect, useState } from "react";
import { avisoLigado, avisosSuportados, desligarAvisos, ligarAvisos, useApp } from "@/lib/app";

/**
 * Instalar o site como app e ligar o aviso "É a sua vez". Só aparece no celular.
 */
export function CartaoApp({ mesaId, personagemId }: { mesaId: string; personagemId?: string | null }) {
  const app = useApp();
  const [aviso, setAviso] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    avisoLigado().then(setAviso);
  }, []);

  if (!app.celular) return null;
  const precisaInstalarParaAviso = app.ios && !app.instalado;

  return (
    <section className="folha px-4 pb-4 pt-3" aria-label="Paratus no celular">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="titulo text-xl text-marinho">Paratus no celular</h2>
        <span className="carimbo !text-xs">só no celular</span>
      </div>

      <div className="mt-2 grid gap-3">
        <div>
          <p className="titulo text-marinho">App</p>
          {app.instalado ? (
            <p className="text-tinta-suave">Instalado. Abra pelo ícone do brasão na tela inicial.</p>
          ) : app.podeInstalarDireto ? (
            <>
              <p className="text-sm text-tinta-suave">Abre em tela cheia, com o ícone na tela inicial, ao vivo junto com o site.</p>
              <button onClick={() => app.instalar()} className="botao-ouro mt-1.5 px-4 py-1.5">
                Instalar o app
              </button>
            </>
          ) : app.ios ? (
            <p className="text-tinta-suave">
              No Safari, toque em <b>Compartilhar</b> (o quadrado com a seta para cima) e depois em <b>Adicionar à Tela de Início</b>.
            </p>
          ) : (
            <p className="text-tinta-suave">
              No menu <b>⋮</b> do navegador, toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).
            </p>
          )}
        </div>

        {personagemId && (
          <div>
            <p className="titulo text-marinho">Aviso da sua vez</p>
            {!avisosSuportados() || precisaInstalarParaAviso ? (
              <p className="text-sm text-tinta-suave">
                {precisaInstalarParaAviso
                  ? "No iPhone, o aviso só funciona pelo app instalado: instale acima e abra o Paratus pelo ícone."
                  : "Este navegador não recebe avisos. Use o Chrome no Android."}
              </p>
            ) : (
              <>
                <p className="text-sm text-tinta-suave">Quando o mestre passar o turno para você, chega uma notificação no celular, mesmo com o app fechado.</p>
                <label className="mt-1.5 flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#b8912f]"
                    checked={!!aviso}
                    disabled={ocupado || aviso === null}
                    onChange={async (e) => {
                      setOcupado(true);
                      setErro(null);
                      try {
                        if (e.target.checked) await ligarAvisos(mesaId, personagemId);
                        else await desligarAvisos();
                        setAviso(e.target.checked);
                      } catch (err) {
                        setErro(err instanceof Error ? err.message : String(err));
                      }
                      setOcupado(false);
                    }}
                  />
                  Avisar quando for a minha vez
                </label>
                {erro && <p className="mt-1 text-sm text-pv">{erro}</p>}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
