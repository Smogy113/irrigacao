import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Credencial, EncontroPublico } from '../api';
import { Busca } from '../components/Busca';
import { Compartilhar } from '../components/Compartilhar';
import { Entrar } from '../components/Entrar';
import { Grupo } from '../components/Grupo';
import { Mapa } from '../components/Mapa';
import { Ranking } from '../components/Ranking';
import { Vencedor } from '../components/Vencedor';
import { formatarQuando } from '../formato';
import { lerSessao, type Sessao } from '../sessao';
import { useEncontro } from '../useEncontro';
import { useRotas } from '../useRotas';

export function EncontroPage() {
  const { id = '' } = useParams();
  const { encontro, erro, conectado, aplicar } = useEncontro(id);
  const [sessao, setSessao] = useState<Sessao | null>(() => lerSessao(id));
  const [destaque, setDestaque] = useState<string | null>(null);

  // Se a pessoa foi removida (ou o encontro reiniciou), volta para a tela de entrar.
  const participa = !!sessao && !!encontro?.participantes.some((p) => p.id === sessao.id);
  const credencial: Credencial | null = participa && sessao ? { id: sessao.id, token: sessao.token } : null;

  const lugarDestacado = useMemo(() => {
    const alvo = destaque ?? encontro?.vencedor ?? encontro?.busca?.resultados[0]?.lugar.id ?? null;
    return encontro?.busca?.resultados.find((r) => r.lugar.id === alvo) ?? null;
  }, [destaque, encontro]);

  const versaoRotas = useMemo(
    () => (encontro ? encontro.participantes.map((p) => `${p.id}:${p.modo}:${p.origem.lat},${p.origem.lng}`).join('|') : ''),
    [encontro],
  );
  const { rotas, carregando: carregandoRotas } = useRotas(
    id,
    lugarDestacado?.lugar.id ?? null,
    credencial,
    `${versaoRotas}|${sessao?.origem.lat},${sessao?.origem.lng}|${encontro?.busca?.em ?? ''}`,
  );

  if (erro) {
    return (
      <main className="pagina estreita">
        <h1>Ops</h1>
        <p>{erro}</p>
        <Link to="/" className="botao">
          Voltar ao início
        </Link>
      </main>
    );
  }
  if (!encontro) return <main className="pagina estreita carregando">Carregando…</main>;

  const quando = formatarQuando(encontro.quando);
  const aoMudar = (e: EncontroPublico) => aplicar(e);

  return (
    <div className="encontro">
      <header className="topo">
        <Link to="/" className="voltar" aria-label="Início">
          ←
        </Link>
        <div className="titulo">
          <h1>{encontro.nome}</h1>
          <p>
            {quando ? `${quando} · ` : ''}
            {encontro.participantes.length} {encontro.participantes.length === 1 ? 'pessoa' : 'pessoas'}
            {!conectado && <span className="offline"> · reconectando…</span>}
          </p>
        </div>
        <Compartilhar encontro={encontro} compacto />
      </header>

      <div className="layout">
        <section className="area-mapa">
          <Mapa
            encontro={encontro}
            meuId={sessao?.id ?? null}
            minhaOrigem={participa ? (sessao?.origem ?? null) : null}
            destaque={lugarDestacado}
            rotas={rotas}
            carregandoRotas={carregandoRotas}
            aoEscolher={setDestaque}
          />
        </section>

        <section className="painel">
          {!credencial ? (
            <Entrar
              encontro={encontro}
              aoEntrar={(s, e) => {
                setSessao(s);
                aplicar(e);
              }}
            />
          ) : (
            <>
              <Vencedor encontro={encontro} sessao={sessao!} />
              <Busca encontro={encontro} credencial={credencial} aoMudar={aoMudar} />
              {encontro.busca && (
                <Ranking
                  encontro={encontro}
                  credencial={credencial}
                  destaque={lugarDestacado?.lugar.id ?? null}
                  aoDestacar={setDestaque}
                  aoMudar={aoMudar}
                />
              )}
              <Grupo
                encontro={encontro}
                sessao={sessao!}
                aoMudar={aoMudar}
                aoAtualizarSessao={setSessao}
                aoSair={() => setSessao(null)}
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
