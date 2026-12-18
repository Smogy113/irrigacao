import { MODOS, ROTULO_MODO, type Modo } from '@mdc/core';

export const ICONE_MODO: Record<Modo, string> = { carro: '🚗', transporte: '🚌', pe: '🚶', bike: '🚲' };

export function SeletorModo({ valor, aoMudar }: { valor: Modo; aoMudar: (m: Modo) => void }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Como você vai">
      {MODOS.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={valor === m}
          className={`chip ${valor === m ? 'ativo' : ''}`}
          onClick={() => aoMudar(m)}
        >
          {ICONE_MODO[m]} {ROTULO_MODO[m]}
        </button>
      ))}
    </div>
  );
}
