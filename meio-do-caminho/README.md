# Meio do Caminho

Aplicativo para encontrar o lugar mais justo para um grupo de amigos se encontrar.
Cada pessoa informa de onde sai e como vai. O app calcula o centro do grupo, busca
lanchonetes, restaurantes, bares etc. em volta e ordena os lugares pelo **tempo de
viagem de cada um**, para que ninguém fique muito mais longe que os outros. Depois o
grupo vota, e o mais votado vira o local, com rota no Google Maps, Waze ou Uber.

## Como funciona o ranking

1. Centro geográfico das origens do grupo.
2. Busca do tipo de lugar num raio em volta do centro (1,5 a 8 km, ampliado se vierem poucos resultados).
3. Pré-seleção dos 15 candidatos mais centrais pela distância em linha reta.
4. Matriz de tempos: cada pessoa × cada candidato, pelo meio de transporte de cada uma.
5. Nota (menor é melhor) = peso × maior tempo do grupo + peso × tempo médio.

| Prioridade | Peso do maior tempo | Peso da média |
| --- | --- | --- |
| Mais justo para todos | 0,8 | 0,2 |
| Equilibrado (padrão) | 0,6 | 0,4 |
| Menos viagem no total | 0,2 | 0,8 |

## Tecnologia

TypeScript de ponta a ponta, num monorepo com npm workspaces:

| Pasta | O que é | Tecnologias |
| --- | --- | --- |
| `packages/core` | Regras do app: geometria, ranking, votos, links de rota | TypeScript puro, testado com Vitest |
| `apps/server` | API, cálculo da busca, encontros em tempo real | Node.js, Fastify, Zod, Server-Sent Events |
| `apps/web` | App instalável no celular (PWA) | React, Vite, Leaflet (mapa) |

O cálculo roda no servidor: a chave de API fica protegida, o resultado é igual para
todo o grupo e as buscas ficam em cache por 10 minutos.

### Provedores de mapas

Escolhidos pela variável `PROVEDOR`:

| Provedor | Custo | Endereços | Lugares | Tempos de viagem |
| --- | --- | --- | --- | --- |
| `osm` (padrão) | Grátis | Nominatim | Overpass (OpenStreetMap) | OSRM: carro, a pé, bicicleta; transporte público estimado |
| `google` | Pago, com cota gratuita | Geocoding API | Places API (New) | Routes API, com trânsito e transporte público |
| `mock` | Grátis, sem internet | Endereços de exemplo em São Paulo | Lugares inventados | Estimativa pela distância |

Se o serviço de rotas falhar, o app estima o tempo pela distância e marca o resultado como "estimado".

### Mapa e rotas

- Três fundos de mapa, escolhidos no botão de camadas: **Ruas** (OpenStreetMap), **Claro** (CARTO) e **Satélite** (Esri). A variável `VITE_TILE_URL` troca a camada Ruas por outro servidor (por exemplo, um próprio ou pago, para muito tráfego).
- Ao tocar em um lugar, o mapa desenha o trajeto de cada pessoa **pelas ruas** (OSRM no OpenStreetMap, Routes API no Google), com o tempo e a distância.
- Privacidade: cada pessoa vê o próprio trajeto completo; nos trajetos dos outros, os primeiros 600 m são escondidos e trocados por uma linha pontilhada até a região aproximada.
- Trajeto tracejado = estimado (serviço de rotas fora do ar, ou transporte público no OpenStreetMap, que usa o caminho de carro como aproximação).

## Rodar no computador

Requer Node.js 20 ou mais novo.

```bash
cd meio-do-caminho
npm install
cp .env.example .env          # opcional
PROVEDOR=mock npm run dev     # demonstração sem internet
```

Abra http://localhost:5173. Para testar com várias pessoas, abra o link do encontro
em outra janela anônima ou no celular (na mesma rede, use o IP do computador).

Para usar mapas reais, rode sem `PROVEDOR=mock` (OpenStreetMap) ou com
`GOOGLE_MAPS_API_KEY=... npm run dev` (Google).

## Testes

```bash
npm test          # 33 testes: ranking, rotas, API, privacidade, provedor OSM
npm run typecheck
```

## Publicar

```bash
npm run build     # compila o app web em apps/web/dist
npm start         # o servidor entrega a API e o app na porta 8787
```

Ou com Docker:

```bash
docker build -t meio-do-caminho .
docker run -p 8787:8787 -e PROVEDOR=osm meio-do-caminho
```

Serve em qualquer hospedagem de Node.js (Render, Railway, Fly.io, uma VPS). Use HTTPS:
sem ele o celular não libera a localização por GPS.

## Privacidade

- Os outros participantes veem só a região aproximada de cada pessoa (~1 km); o endereço exato fica no aparelho e no servidor.
- Os encontros e as localizações são apagados 48 horas depois de criados (ou 12 horas após o horário marcado).
- Não há cadastro: cada participante recebe um token guardado no próprio aparelho.

## Limitações desta versão

- Os encontros ficam na memória do servidor: reiniciar apaga tudo, e não dá para rodar em mais de uma máquina. Próximo passo: Redis ou Postgres em `apps/server/src/store.ts`.
- Os servidores públicos de mapas (OpenStreetMap, CARTO, Esri) têm regras de uso; para um app com muitos usuários, contrate um provedor de mapas (MapTiler, Stadia, Mapbox) e configure `VITE_TILE_URL`.
- Com OpenStreetMap, transporte público é estimado (tempo de carro × 1,4 + 8 min).
- Os servidores públicos do OpenStreetMap têm limite de uso e o Overpass (busca de lugares) fica lotado com frequência. O app tenta vários espelhos em até 30 s (`OSM_OVERPASS_URL` aceita uma lista); para muitos usuários, hospede o seu ou use o Google.
- Até 12 pessoas por encontro.

## Próximas versões (do roteiro)

- Versão 2: filtros (preço, avaliação, aberto agora), chat, lembretes, "estou a caminho".
- Versão 3: filmes (TMDB) e jogos (RAWG/IGDB, BoardGameGeek) com votação; grupos fixos; histórico.
- Publicar nas lojas: embalar o app web com Capacitor para Android e iPhone.
