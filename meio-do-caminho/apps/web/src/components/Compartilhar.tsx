import { useState } from 'react';
import type { EncontroPublico } from '../api';

export function Compartilhar({ encontro, compacto = false }: { encontro: EncontroPublico; compacto?: boolean }) {
  const [copiado, setCopiado] = useState(false);
  const link = `${window.location.origin}/e/${encontro.id}`;
  const texto = `Bora? "${encontro.nome}" — diz de onde você sai e a gente acha o lugar no meio do caminho. Código ${encontro.codigo}`;

  async function compartilhar() {
    if (navigator.share) {
      try {
        await navigator.share({ title: encontro.nome, text: texto, url: link });
        return;
      } catch {
        /* cancelado: cai para copiar */
      }
    }
    await navigator.clipboard?.writeText(`${texto}\n${link}`);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  if (compacto) {
    return (
      <button type="button" className="botao convidar" onClick={compartilhar}>
        {copiado ? 'Copiado!' : 'Convidar'}
      </button>
    );
  }
  return (
    <div className="compartilhar">
      <p>
        Código <strong className="codigo">{encontro.codigo}</strong>
      </p>
      <button type="button" className="botao" onClick={compartilhar}>
        {copiado ? 'Link copiado!' : 'Enviar convite'}
      </button>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${texto}\n${link}`)}`} target="_blank" rel="noreferrer" className="botao">
        WhatsApp
      </a>
    </div>
  );
}
