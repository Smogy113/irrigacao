import { useCallback, useEffect, useState } from 'react';
import { api, type EncontroPublico } from './api';

/** Carrega o encontro e mantém atualizado em tempo real (Server-Sent Events). */
export function useEncontro(id: string) {
  const [encontro, setEncontro] = useState<EncontroPublico | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);

  const aplicar = useCallback((novo: EncontroPublico) => {
    setEncontro((atual) => (atual && atual.id === novo.id && atual.versao > novo.versao ? atual : novo));
  }, []);

  useEffect(() => {
    let ativo = true;
    api
      .obter(id)
      .then((e) => ativo && aplicar(e))
      .catch((e: Error) => ativo && setErro(e.message));

    const fonte = new EventSource(`/api/encontros/${id}/eventos`);
    fonte.onopen = () => setConectado(true);
    fonte.onmessage = (ev) => aplicar(JSON.parse(ev.data) as EncontroPublico);
    fonte.onerror = () => setConectado(false);
    return () => {
      ativo = false;
      fonte.close();
    };
  }, [id, aplicar]);

  return { encontro, erro, conectado, aplicar };
}
