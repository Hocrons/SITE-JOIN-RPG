/** Ícone neutro da ficha alternativa: um círculo com a metade sombreada (sem âncora). */
export function IconeAlternativa({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="1em" height="1em" className={`inline-block align-[-0.12em] ${className}`} aria-hidden>
      <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 1.5a6.5 6.5 0 0 0 0 13c-1.6-1.6-2.4-3.8-2.4-6.5S6.4 3.1 8 1.5z" fill="currentColor" />
    </svg>
  );
}
