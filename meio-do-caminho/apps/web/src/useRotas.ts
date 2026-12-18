import { useEffect, useState } from 'react';
import { api, type Credencial, type RotaPublica } from './api';

/**
 * Trajetos pelas ruas de todo o grupo até o lugar em destaque.
 * O próprio trajeto vem completo; o dos outros, com o começo escondido.
 */
export function useRotas(encontroId: string, lugarId: string | null, credencial: Credencial | null, versao: string) {
  const [rotas, setRotas] = useState<{ lugarId: string; lista: RotaPublica[] } | null>(null);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    if (!lugarId) {
      setRotas(null);
      return;
    }
    let ativo = true;
    setCarregando(true);
    const atraso = setTimeout(async () => {
      try {
        const [todas, minha] = await Promise.all([
          api.rotas(encontroId, lugarId),
          credencial ? api.minhaRota(encontroId, credencial, lugarId).catch(() => null) : Promise.resolve(null),
        ]);
        if (!ativo) return;
        const lista = minha ? todas.map((r) => (r.participanteId === minha.participanteId ? minha : r)) : todas;
        setRotas({ lugarId, lista });
      } catch {
        if (ativo) setRotas(null);
      } finally {
        if (ativo) setCarregando(false);
      }
    }, 150);
    return () => {
      ativo = false;
      clearTimeout(atraso);
    };
  }, [encontroId, lugarId, credencial?.id, credencial?.token, versao]);

  return { rotas: rotas?.lugarId === lugarId ? rotas.lista : null, carregando };
}
