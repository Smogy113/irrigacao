import { criarApp } from './app';
import { provedorDoAmbiente } from './providers';

const provedor = provedorDoAmbiente();
const app = criarApp({ provedor, logger: true });
const porta = Number(process.env.PORT ?? 8787);

app
  .listen({ port: porta, host: process.env.HOST ?? '0.0.0.0' })
  .then(() => app.log.info(`Meio do Caminho no ar na porta ${porta} (provedor: ${provedor.nome})`))
  .catch((erro) => {
    app.log.error(erro);
    process.exit(1);
  });
