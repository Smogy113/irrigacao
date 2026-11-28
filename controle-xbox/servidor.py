"""
Controle Xbox 360 pelo celular.

Roda no PC (Windows). Cada celular que abrir a pagina vira um controle
Xbox 360 virtual (via ViGEmBus / vgamepad). Varios amigos = varios controles.
"""
import asyncio
import json
import os
import socket
import sys

from aiohttp import web, WSMsgType

PORTA = int(os.environ.get("PORTA", "8000"))
PASTA_STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

try:
    import vgamepad as vg
    MODO_TESTE = False
except Exception as erro:  # sem ViGEmBus / fora do Windows
    vg = None
    MODO_TESTE = True
    ERRO_VG = erro


# --------------------------------------------------------------------------
# Controle virtual
# --------------------------------------------------------------------------
NOMES_BOTOES = {
    "A": "XUSB_GAMEPAD_A",
    "B": "XUSB_GAMEPAD_B",
    "X": "XUSB_GAMEPAD_X",
    "Y": "XUSB_GAMEPAD_Y",
    "LB": "XUSB_GAMEPAD_LEFT_SHOULDER",
    "RB": "XUSB_GAMEPAD_RIGHT_SHOULDER",
    "L3": "XUSB_GAMEPAD_LEFT_THUMB",
    "R3": "XUSB_GAMEPAD_RIGHT_THUMB",
    "START": "XUSB_GAMEPAD_START",
    "BACK": "XUSB_GAMEPAD_BACK",
    "GUIDE": "XUSB_GAMEPAD_GUIDE",
    "UP": "XUSB_GAMEPAD_DPAD_UP",
    "DOWN": "XUSB_GAMEPAD_DPAD_DOWN",
    "LEFT": "XUSB_GAMEPAD_DPAD_LEFT",
    "RIGHT": "XUSB_GAMEPAD_DPAD_RIGHT",
}


class ControleFalso:
    """Usado quando o vgamepad nao esta disponivel: so mostra no terminal."""

    def __init__(self, nome):
        self.nome = nome

    def press_button(self, button):
        print(f"[{self.nome}] aperta {button}")

    def release_button(self, button):
        print(f"[{self.nome}] solta  {button}")

    def left_joystick_float(self, x_value_float, y_value_float):
        pass

    def right_joystick_float(self, x_value_float, y_value_float):
        pass

    def left_trigger_float(self, value_float):
        print(f"[{self.nome}] LT {value_float:.2f}")

    def right_trigger_float(self, value_float):
        print(f"[{self.nome}] RT {value_float:.2f}")

    def register_notification(self, callback_function):
        pass

    def unregister_notification(self):
        pass

    def reset(self):
        pass

    def update(self):
        pass


def botao(nome):
    if MODO_TESTE:
        return nome
    return getattr(vg.XUSB_BUTTON, NOMES_BOTOES[nome])


def limitar(v, minimo=-1.0, maximo=1.0):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return 0.0
    return max(minimo, min(maximo, v))


# --------------------------------------------------------------------------
# Jogadores
# --------------------------------------------------------------------------
vagas = {}  # numero do jogador -> websocket


def reservar_vaga(ws):
    n = 1
    while n in vagas:
        n += 1
    vagas[n] = ws
    return n


async def ws_handler(request):
    ws = web.WebSocketResponse(heartbeat=5, compress=False)
    await ws.prepare(request)
    # Sem algoritmo de Nagle: cada pacote sai na hora, sem esperar juntar dados
    sock = request.transport.get_extra_info("socket") if request.transport else None
    if sock is not None:
        try:
            sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except OSError:
            pass

    jogador = reservar_vaga(ws)
    ip = request.remote
    loop = asyncio.get_running_loop()

    if MODO_TESTE:
        pad = ControleFalso(f"Jogador {jogador}")
    else:
        pad = vg.VX360Gamepad()

    def enviar(dados):
        if not ws.closed:
            asyncio.run_coroutine_threadsafe(ws.send_json(dados), loop)

    # Vibracao do jogo -> celular (o callback vem de outra thread)
    def notificacao(client, target, large_motor, small_motor, led_number, user_data):
        enviar({"t": "vib", "forte": large_motor, "fraco": small_motor, "led": led_number})

    try:
        pad.register_notification(callback_function=notificacao)
    except Exception:
        pass

    print(f"+ Jogador {jogador} conectou ({ip}). Conectados: {len(vagas)}")
    if len(vagas) > 4:
        print("  ! Atencao: a maioria dos jogos (XInput) so reconhece 4 controles.")

    await ws.send_json({"t": "ola", "jogador": jogador, "teste": MODO_TESTE})

    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            if msg.data == "k":
                continue
            try:
                d = json.loads(msg.data)
            except ValueError:
                continue
            if not isinstance(d, dict):
                continue

            tipo = d.get("t")
            if tipo == "b":  # botao
                nome = d.get("k")
                if nome in NOMES_BOTOES:
                    if d.get("v"):
                        pad.press_button(button=botao(nome))
                    else:
                        pad.release_button(button=botao(nome))
                    pad.update()
            elif tipo == "s":  # analogico
                x = limitar(d.get("x"))
                y = limitar(d.get("y"))
                if d.get("k") == "L":
                    pad.left_joystick_float(x_value_float=x, y_value_float=y)
                else:
                    pad.right_joystick_float(x_value_float=x, y_value_float=y)
                pad.update()
            elif tipo == "g":  # gatilho
                v = limitar(d.get("v"), 0.0, 1.0)
                if d.get("k") == "LT":
                    pad.left_trigger_float(value_float=v)
                else:
                    pad.right_trigger_float(value_float=v)
                pad.update()
            elif tipo == "p":  # ping
                await ws.send_json({"t": "p", "v": d.get("v")})
    finally:
        try:
            pad.reset()
            pad.update()
            pad.unregister_notification()
        except Exception:
            pass
        del pad
        vagas.pop(jogador, None)
        print(f"- Jogador {jogador} saiu. Conectados: {len(vagas)}")

    return ws


async def index(request):
    return web.FileResponse(os.path.join(PASTA_STATIC, "index.html"),
                            headers={"Cache-Control": "no-cache"})


# --------------------------------------------------------------------------
# Inicializacao
# --------------------------------------------------------------------------
def ip_local():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def todos_ips():
    ips = [ip_local()]
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    return [ip for ip in ips if not ip.startswith("127.")] or ["127.0.0.1"]


def mostrar_qr(url):
    try:
        import qrcode
        qr = qrcode.QRCode(border=1)
        qr.add_data(url)
        qr.make()
        qr.print_ascii(invert=True)
    except Exception:
        pass


def turbinar_windows():
    """Prioridade alta para o processo e relogio do Windows em 1ms (menos atraso)."""
    if sys.platform != "win32":
        return
    try:
        import ctypes
        HIGH_PRIORITY_CLASS = 0x00000080
        ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), HIGH_PRIORITY_CLASS)
        ctypes.windll.winmm.timeBeginPeriod(1)
    except Exception:
        pass


def main():
    turbinar_windows()
    app = web.Application()
    app.router.add_get("/", index)
    app.router.add_get("/ws", ws_handler)
    app.router.add_static("/static", PASTA_STATIC)

    ips = todos_ips()
    url = f"http://{ips[0]}:{PORTA}"
    print("=" * 56)
    print("  CONTROLE XBOX 360 PELO CELULAR")
    print("=" * 56)
    if MODO_TESTE:
        print("  ! MODO TESTE: vgamepad/ViGEmBus nao encontrado.")
        print(f"    ({ERRO_VG})")
        print("    Os botoes so vao aparecer aqui no terminal.")
        print("    No Windows rode: pip install vgamepad")
        print("-" * 56)
    print("  Conecte o celular no MESMO Wi-Fi do PC e abra:")
    print(f"\n      {url}\n")
    if len(ips) > 1:
        print("  Outros enderecos deste PC (cabo USB, hotspot, outra rede):")
        for ip in ips[1:]:
            print(f"      http://{ip}:{PORTA}")
        print()
    print(f"  Via cabo USB com conectar_usb.bat: http://localhost:{PORTA}\n")
    mostrar_qr(url)
    print("  Cada celular conectado = 1 controle. Ctrl+C para sair.")
    print("=" * 56)

    web.run_app(app, host="0.0.0.0", port=PORTA, print=None)


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    main()
