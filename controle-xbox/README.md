# 🎮 Controle Xbox 360 pelo Celular

Transforme o celular de cada amigo em um **controle de Xbox 360** para o PC.
O Windows e os jogos enxergam um controle de verdade (XInput), então funciona
em qualquer jogo com suporte a controle: Steam, Epic, emuladores etc.

**Não precisa instalar nada no celular**: basta abrir uma página no navegador.

## Como funciona

```
 Celular (navegador) ──Wi-Fi/WebSocket──▶  servidor.py (PC)  ──▶  ViGEmBus  ──▶  Controle Xbox 360 virtual
```

Cada celular conectado cria **um controle separado** (Jogador 1, 2, 3, 4…).

## Instalação no PC (Windows 10/11)

1. Instale o **Python 3.9+** em https://www.python.org/downloads/
   (marque **"Add Python to PATH"** na instalação).
2. Dê dois cliques em **`iniciar.bat`**.
   - Na primeira vez ele instala as dependências. O `vgamepad` abre o instalador
     do **ViGEmBus** (o driver do controle virtual): aceite e conclua.
   - Se o Windows Firewall perguntar, **permita o Python em redes privadas**.
3. O terminal mostra um endereço (ex.: `http://192.168.0.10:8000`) e um QR Code.

## No celular

1. Conecte no **mesmo Wi-Fi** do PC.
2. Abra o endereço mostrado (ou leia o QR Code com a câmera).
3. Gire para a horizontal e toque em **"Tela cheia"**.
4. Dica: no Chrome, use *⋮ → Adicionar à tela inicial* para virar um "app".

Pronto! Cada amigo faz o mesmo e vira o próximo jogador.

## Outras formas de conectar (sem o Wi-Fi de casa)

### 🔌 Cabo USB (Android), com o menor atraso
1. No celular, ative as **Opções do desenvolvedor**: *Configurações → Sobre o telefone →*
   toque 7 vezes em **Número da versão**. Depois ative **Depuração USB**.
2. Baixe o [SDK Platform-Tools](https://developer.android.com/tools/releases/platform-tools)
   e extraia a pasta `platform-tools` **dentro da pasta `controle-xbox`**.
3. Ligue o celular no PC pelo cabo e aceite *"Permitir depuração USB"*.
4. Deixe o `iniciar.bat` rodando e dê dois cliques em **`conectar_usb.bat`**.
5. No celular, abra **`http://localhost:8000`**.

Funciona com vários celulares ao mesmo tempo (um cabo cada). Rode o
`conectar_usb.bat` de novo sempre que reconectar um cabo.

> Alternativa sem depuração: **Ancoragem USB** (*Configurações → Rede → Ponto de acesso → Ancoragem USB*).
> O PC ganha um IP novo, que aparece em "Outros endereços" no terminal. Desligue os dados
> móveis para o PC não usar sua internet do celular. No iPhone: *Acesso Pessoal* pelo cabo.

### 📶 PC como roteador (hotspot do Windows)
Precisa de um PC com placa Wi-Fi.
1. *Configurações → Rede e Internet → Hotspot Móvel*: ative e veja nome e senha.
2. Os celulares conectam nessa rede.
3. Abra **`http://192.168.137.1:8000`** (endereço padrão do hotspot do Windows).
4. Se não abrir, no Firewall permita o Python também em **redes públicas**.

### 📱 Hotspot de um celular
O PC e os outros celulares conectam no hotspot de um dos celulares. Use o endereço
que o terminal mostrar.

## Recursos

- Todos os botões: A B X Y, LB RB, LT RT, D-pad (com diagonais), dois analógicos,
  L3/R3, Back, Start e Guide.
- Multitoque: anda, mira e atira ao mesmo tempo.
- Dá para deslizar o dedo entre botões (ex.: de A para B).
- **Resposta tátil** (botão ⚙ Ajustes: desligada/fraca/média/forte): clique ao apertar
  e soltar, gatilhos com toque mais longo, batida quando o analógico chega na borda,
  ticks ao deslizar no D-pad.
- **Vibração do jogo (rumble)**: quando o jogo vibra o controle, o celular vibra,
  com intensidade simulada por pulsos. Funciona no Android; no iPhone (iOS 18+) só o clique tátil.
- **Editor de botões** (⚙ Ajustes → ✎ Mover, redimensionar e remapear):
  - **arraste** qualquer botão, analógico ou o D-pad para outro lugar;
  - **toque** nele para mudar o **tamanho** (50% a 200%), **esconder** ou **remapear**
    (ex.: fazer o botão B apertar X, ou trocar os analógicos de lado);
  - **Salvar** guarda no celular. Cada amigo tem o próprio layout. **↺ Padrão** volta ao original.
- **Modo baixa latência** (ligado por padrão) e zona morta ajustável dos analógicos.
- Luz do jogador e latência (ms) aparecem no topo.
- Reconecta sozinho se o Wi-Fi cair; ao sair, o controle é solto (nada fica "preso").

## 🏓 Jogo de Tênis de Mesa (já vem junto!)

Um jogo de tênis de mesa em 3D que roda no navegador do PC, usando os celulares como raquete.
**Não precisa de emulador.**

1. Rode o `iniciar.bat` e abra no PC: **http://localhost:8000/jogo** (coloque na TV, tela cheia com F11).
2. Cada celular entra no **🏓 Modo Raquete** (veja abaixo como abrir o endereço https).
3. No celular, aperte **A** para entrar no jogo. O 1º celular é o Lado 1, o 2º é o Lado 2.
   Sozinho, você joga contra o **computador** (Fácil, Normal ou Difícil).
4. Aperte **A** de novo (ou "Começar") para iniciar.

**Dois modos de controle** (escolha no menu do jogo):

🎯 **Total** (padrão), parecido com os jogos de esporte do Switch:
- **Ande pela quadra** com o analógico que aparece na tela do Modo Raquete do celular.
- A raquete do jogo **copia o celular 1:1**: incline, gire e mova o celular para levar a raquete até a bola.
- A bola só volta se **encostar na raquete**. A força e a direção vêm do movimento de verdade, e escovar para cima dá efeito.
- **Segure o celular como uma raquete** (tela virada para a TV) e aperte **◎** para centralizar na posição de "pronto".
- **Ajuda na mira:** Nenhuma (física pura, difícil), Média ou Alta (corrige a mira, a altura e anda um pouco até a bola).
- Bater na bola antes de ela quicar do seu lado é ponto do adversário (se ela ia para fora, o ponto é seu).
- **2 jogadores = tela dividida:** cada um vê o jogo por cima do próprio ombro.
- **📐 Calibrar movimento** (recomendado): no menu do jogo, aperte **2** no celular e coloque a raquete
  em 5 posições (pronto, direita, esquerda, alto, baixo), apertando **A** em cada uma. O jogo grava como
  o seu celular fica girado em cada posição e, durante o jogo, coloca a raquete na mistura dessas posições.
  Tem um teste ao vivo no final (como testar a zona morta de um analógico). Fica salvo para cada jogador.
  > O celular mede **rotação**, não posição: a calibração aprende o *seu jeito de mover o braço*
  > e estima onde a raquete está a partir disso. Mover o braço sem girar o celular não é detectado.
- **📷 Webcam (posição real, estilo PlayStation Move):** com uma webcam no PC, a tela de cada celular
  vira uma **luz colorida** (Lado 1 = magenta, Lado 2 = ciano) e a webcam acha onde ela está.
  Mover o celular para os lados, para cima/baixo ou para frente/trás move a raquete de verdade,
  e você pode **andar de verdade** pela sala. O giroscópio continua cuidando da rotação.
  1. Coloque a webcam **em cima ou embaixo da TV**, olhando para onde vocês vão jogar.
  2. No menu do jogo: **Webcam → 📷 Ligada** (o navegador pede permissão) e **Testar câmera**
     (ou aperte **1** no celular no menu).
  3. No celular: **brilho no máximo** e a **tela virada para a câmera** (pegada de raquete).
  4. No teste, confira o círculo em volta do celular e a distância. Ajuste a **Sensibilidade** se precisar.
  5. Aperte **◎** na posição de "pronto": é a partir dela que o movimento é medido.
  - Dicas: evite objetos **magenta/ciano** e luz forte atrás de vocês; um ambiente meio escuro ajuda.
    A distância (frente/trás) é a medida menos precisa. A tecla **V** mostra/esconde a câmera durante o jogo.

🤖 **Automático** (mais fácil):
- A raquete vai sozinha até a bola: você só **balança o celular** na hora certa.
- **Na hora certa** = bola reta · **adiantado** = vai para a esquerda · **atrasado** = para a direita.
- **Gire** a raquete para mirar · balanço **forte** = bola rápida · de **baixo para cima** = efeito.
- **Saque:** balance quando a bola estiver na sua mão.
- **◎** (ou **A**) centraliza a raquete · **+** pausa · **C** (teclado) troca a câmera.
- O celular **vibra** quando você acerta a bola.
- Regras de verdade: saque quica dos dois lados, rede, fora, 2 saques para cada um, 11 pontos com 2 de vantagem.
- Sem celular: **Enter** entra, **Espaço** rebate e **← →** miram.

**Testar o giroscópio:** abra **http://localhost:8000/teste** no PC. Ela mostra o celular se mexendo
em 3D, as leituras por segundo, os botões e se o Dolphin está recebendo o movimento.

## 🏓 Modo Raquete: jogar com movimento como no Wii / Switch

O celular vira um **Wii Remote com sensor de movimento** (acelerômetro + giroscópio).
Funciona no emulador **Dolphin**: tênis de mesa, tênis, boliche, golfe e esgrima, por exemplo.
Também funciona em outros emuladores que aceitam movimento "DSU / CemuHook"
(Cemu, emuladores de Switch).

### 1. Abrir o modo no celular
O navegador só libera o giroscópio em **conexão segura**, então:
- **Pelo Wi-Fi:** abra o endereço **https://…:8443** que aparece no terminal do PC.
  Vai aparecer "Sua conexão não é particular": é o certificado do seu próprio PC.
  Toque em **Avançado → Continuar**. Isso só é preciso uma vez por celular.
- **Pelo cabo USB:** `http://localhost:8000` funciona direto.

Depois toque em **⚙ Ajustes → 🏓 Modo Raquete**. No iPhone, permita "Movimento e orientação".
Toque em **⚖ Calibrar** com o celular deitado na mesa, tela para cima e parado.

> O endereço https guarda ajustes e layout separados do http. Se você personalizou
> os botões no http, faça de novo no https.

**Como segurar:** como um Wii Remote, com a tela para cima e o **topo do celular apontando para a TV**.
Os botões A, B, 1, 2, −, ⌂, + e o direcional são os do Wii Remote.
**◎ Recentrar mira** centraliza o ponteiro na tela.

### 2. Configurar o Dolphin (uma vez só)
1. **Ligar o servidor de movimento:** *Controles* → **Fontes de Entrada Alternativas**
   (*Alternate Input Sources*) → marque **Ativar** → **Adicionar**:
   - Descrição: **`Celular`** (exatamente assim, é o nome que os perfis usam)
   - IP: **`127.0.0.1`** e Porta: **`26760`**
2. **Instalar os perfis prontos:** no Dolphin, *Arquivo → Abrir Pasta do Usuário*
   (*File → Open User Folder*). Copie os arquivos da pasta **`dolphin/`** deste projeto para
   **`Config\Profiles\Wiimote\`**. Crie as pastas `Profiles` e `Wiimote` se não existirem.
3. *Controles* → **Wii Remote 1** = **Wii Remote Emulado** → **Configurar** →
   em **Perfil** escolha **`Celular-Jogador1`** → **Carregar**.
   Na aba de extensões, confira que **"Conectar MotionPlus"** (*Attach MotionPlus*) está marcado:
   os jogos de tênis de mesa precisam dele.
4. Amigos: Wii Remote 2 → `Celular-Jogador2`, e assim por diante.
   O número é o "Jogador N" que aparece no topo do celular.

**Se o perfil não carregar:** escolha o dispositivo **DSUClient/0/Celular** na lista
"Dispositivo", clique em **Padrão** na aba **Entrada de Movimento** (*Motion Input*), que já
liga o acelerômetro e o giroscópio, e mapeie os botões tocando neles no celular.

### Emuladores de Switch / Wii U
Ative **⚙ Ajustes → Giroscópio também no modo controle**. No emulador, use o controle
Xbox normalmente e ative o movimento **"CemuHook / DSU"** com servidor `127.0.0.1`,
porta `26760` e slot igual ao Jogador − 1.

## Diminuindo o atraso ao máximo

O programa já faz por conta própria:
- Envia cada comando **na hora**, sem esperar o próximo quadro da tela e sem
  compressão (TCP_NODELAY).
- **Editor de botões** (⚙ Ajustes → ✎ Mover, redimensionar e remapear):
  - **arraste** qualquer botão, analógico ou o D-pad para outro lugar;
  - **toque** nele para mudar o **tamanho** (50% a 200%), **esconder** ou **remapear**
    (ex.: fazer o botão B apertar X, ou trocar os analógicos de lado);
  - **Salvar** guarda no celular. Cada amigo tem o próprio layout. **↺ Padrão** volta ao original.
- **Modo baixa latência**: manda um pacote minúsculo a cada 30ms para o Wi-Fi do
  celular não "cochilar". A economia de energia do Wi-Fi é a maior causa de atraso.
- No Windows, roda com **prioridade alta** e relógio do sistema em 1ms.
- Pelo cabo (`http://localhost:8000`), o celular lê o toque direto do sensor
  (`pointerrawupdate`), sem esperar a tela atualizar.

O que **você** pode fazer, do melhor para o pior:
1. **Use o cabo USB** (`conectar_usb.bat`): é o mais rápido e estável.
2. Wi-Fi **5 GHz** e o **PC ligado no roteador por cabo**.
3. No celular: desative a **economia de bateria** e o "Wi-Fi inteligente"/"troca automática para dados móveis".
4. No jogo: desative o **V-Sync** e use o modo "tela cheia" (não "janela sem bordas").
5. Feche downloads e streaming na mesma rede.

O número em **ms** no topo do controle é o tempo de ida e volta: abaixo de 20ms está ótimo.

## Problemas comuns

| Problema | Solução |
|---|---|
| Celular não abre a página | Mesmo Wi-Fi? Liberou o Python no Firewall? Redes de visitante/"isolamento de clientes" bloqueiam. |
| Aparece "(teste)" no celular | O `vgamepad`/ViGEmBus não foi instalado. Rode `pip install vgamepad` e reinicie o PC. |
| Jogo não reconhece o 5º jogador | XInput só aceita **4 controles**. |
| Modo raquete pede "endereço seguro" | Abra o https://…:8443 do terminal (ou use o cabo USB). |
| Dolphin não mostra o "DSUClient" | Confira Fontes de Entrada Alternativas: Ativar, 127.0.0.1, porta 26760. Deixe o celular no modo raquete. |
| Movimento invertido ou "puxando" para um lado | Toque em ⚖ Calibrar com o celular deitado e parado. |
| Atraso | Use Wi-Fi 5 GHz e deixe o PC no cabo, se possível. |

Para mudar a porta: `set PORTA=9000` antes de rodar `python servidor.py`.
