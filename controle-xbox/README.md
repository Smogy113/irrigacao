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
- **Vibração**: quando o jogo vibra o controle, o celular vibra (Android).
- Luz do jogador e latência (ms) aparecem no topo.
- Reconecta sozinho se o Wi-Fi cair; ao sair, o controle é solto (nada fica "preso").

## Problemas comuns

| Problema | Solução |
|---|---|
| Celular não abre a página | Mesmo Wi-Fi? Liberou o Python no Firewall? Redes de visitante/"isolamento de clientes" bloqueiam. |
| Aparece "(teste)" no celular | O `vgamepad`/ViGEmBus não foi instalado. Rode `pip install vgamepad` e reinicie o PC. |
| Jogo não reconhece o 5º jogador | XInput só aceita **4 controles**. |
| Atraso | Use Wi-Fi 5 GHz e deixe o PC no cabo, se possível. |

Para mudar a porta: `set PORTA=9000` antes de rodar `python servidor.py`.
