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

import certificado
import dsu
import porta

VERSAO = "3.0 (marcador ArUco + zona morta)"
PORTA = int(os.environ.get("PORTA", "8000"))
PORTA_HTTPS = int(os.environ.get("PORTA_HTTPS", "8443"))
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
servidor_dsu = dsu.ServidorDSU()
links_https = []  # preenchido na inicializacao
monitores = set()  # paginas /teste abertas no PC


async def avisar_monitores(dados):
    if not monitores:
        return
    texto = json.dumps(dados)
    for m in list(monitores):
        try:
            await m.send_str(texto)
        except Exception:
            monitores.discard(m)


def resumo_jogadores():
    return {"t": "status", "jogadores": [
        {"j": n, "dsu": n <= 4, "emulador": n <= 4 and servidor_dsu.tem_emulador(n - 1)}
        for n in sorted(vagas)]}


async def monitor_handler(request):
    """Pagina de teste no PC: recebe o movimento e os botoes de todos os celulares."""
    ws = web.WebSocketResponse(heartbeat=5, compress=False)
    await ws.prepare(request)
    monitores.add(ws)
    try:
        await ws.send_json(resumo_jogadores())
        async for msg in ws:
            # o jogo pode pedir para um celular vibrar (ex.: quando a raquete acerta a bola)
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                d = json.loads(msg.data)
            except ValueError:
                continue
            # mensagens do jogo para um celular (so tipos conhecidos)
            if isinstance(d, dict) and d.get("t") == "paraCelular":
                alvo = vagas.get(d.get("j"))
                msg_cel = d.get("msg")
                if alvo is not None and not alvo.closed and isinstance(msg_cel, dict) and msg_cel.get("t") in ("luz",):
                    try:
                        marcador = int(msg_cel.get("id", 1))
                    except (TypeError, ValueError):
                        marcador = 1
                    try:
                        await alvo.send_json({"t": "luz", "on": bool(msg_cel.get("on")), "id": max(0, min(999, marcador))})
                    except Exception:
                        pass
                continue
            if isinstance(d, dict) and d.get("t") == "vibrar":
                alvo = vagas.get(d.get("j"))
                if alvo is not None and not alvo.closed:
                    try:
                        ms = max(5, min(300, int(d.get("ms", 30))))
                        await alvo.send_json({"t": "toque", "ms": ms})
                    except Exception:
                        pass
    finally:
        monitores.discard(ws)
    return ws


async def status_periodico():
    while True:
        await asyncio.sleep(1)
        await avisar_monitores(resumo_jogadores())


async def pagina_jogo(request):
    return web.FileResponse(os.path.join(PASTA_STATIC, "pingpong.html"),
                            headers={"Cache-Control": "no-cache"})


async def pagina_teste(request):
    return web.FileResponse(os.path.join(PASTA_STATIC, "teste.html"),
                            headers={"Cache-Control": "no-cache"})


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

    # Movimento (giroscopio) para emuladores: Jogador 1..4 = slot DSU 0..3
    estado = servidor_dsu.conectar(jogador - 1) if jogador <= 4 else None

    await ws.send_json({"t": "ola", "jogador": jogador, "teste": MODO_TESTE,
                        "https": links_https, "dsu": estado is not None})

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
            if tipo == "m":  # movimento do celular -> emuladores (DSU)
                if estado is not None:
                    try:
                        a = [float(v) for v in d["a"][:3]]
                        r = [float(v) for v in d["r"][:3]]
                        estado.movimento(a, r, float(d.get("ts", 0)))
                    except (KeyError, TypeError, ValueError, IndexError):
                        continue
                    servidor_dsu.enviar(estado)
                    await avisar_monitores({"t": "m", "j": jogador, "a": a, "r": r, "ts": d.get("ts", 0)})
                continue
            if tipo == "b":  # botao
                nome = d.get("k")
                if nome in NOMES_BOTOES:
                    if d.get("v"):
                        pad.press_button(button=botao(nome))
                    else:
                        pad.release_button(button=botao(nome))
                    pad.update()
                    if estado is not None:
                        (estado.botoes.add if d.get("v") else estado.botoes.discard)(nome)
                        servidor_dsu.enviar(estado)
                    await avisar_monitores({"t": "b", "j": jogador, "k": nome, "v": 1 if d.get("v") else 0})
            elif tipo == "s":  # analogico
                x = limitar(d.get("x"))
                y = limitar(d.get("y"))
                if d.get("k") == "L":
                    pad.left_joystick_float(x_value_float=x, y_value_float=y)
                else:
                    pad.right_joystick_float(x_value_float=x, y_value_float=y)
                pad.update()
                if estado is not None:
                    estado.sticks["L" if d.get("k") == "L" else "R"] = (x, y)
                await avisar_monitores({"t": "s", "j": jogador, "k": "L" if d.get("k") == "L" else "R", "x": x, "y": y})
            elif tipo == "g":  # gatilho
                v = limitar(d.get("v"), 0.0, 1.0)
                nome = "LT" if d.get("k") == "LT" else "RT"
                if nome == "LT":
                    pad.left_trigger_float(value_float=v)
                else:
                    pad.right_trigger_float(value_float=v)
                pad.update()
                if estado is not None:
                    (estado.botoes.add if v > 0.5 else estado.botoes.discard)(nome)
                    servidor_dsu.enviar(estado)
                await avisar_monitores({"t": "b", "j": jogador, "k": nome, "v": 1 if v > 0.5 else 0})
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
        if estado is not None:
            servidor_dsu.desconectar(estado.slot)
        vagas.pop(jogador, None)
        print(f"- Jogador {jogador} saiu. Conectados: {len(vagas)}")

    return ws


# Enderecos aceitos para cada pagina (maiusculas, barra no final e apelidos)
APELIDOS = {
    "/jogo": "/jogo", "/pingpong": "/jogo", "/ping-pong": "/jogo", "/pingpong.html": "/jogo",
    "/tenis": "/jogo", "/tenisdemesa": "/jogo", "/game": "/jogo",
    "/teste": "/teste", "/test": "/teste", "/controle": "/",
}


@web.middleware
async def enderecos_flexiveis(request, handler):
    caminho = request.path.rstrip("/").lower() or "/"
    destino = APELIDOS.get(caminho)
    if destino and destino != request.path:
        raise web.HTTPFound(destino)
    try:
        return await handler(request)
    except web.HTTPNotFound:
        return web.Response(status=404, content_type="text/html", text=PAGINA_404.format(
            caminho=request.path.replace("<", "&lt;"), versao=VERSAO))


PAGINA_404 = """<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Pagina nao encontrada</title>
<style>body{{margin:0;background:#111214;color:#e6e8eb;font-family:system-ui,sans-serif;padding:24px}}
a{{color:#6fb8ff;font-size:20px}}li{{margin:10px 0}}small{{color:#8b8f97}}</style></head><body>
<h2>Nao achei "{caminho}"</h2><p>Paginas deste controle:</p><ul>
<li><a href="/">/</a> - controle no celular</li>
<li><a href="/jogo">/jogo</a> - jogo de tenis de mesa (abra no PC)</li>
<li><a href="/teste">/teste</a> - teste do giroscopio (abra no PC)</li></ul>
<small>Versao {versao}</small></body></html>"""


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


def tipo_ip(ip):
    """(prioridade, descricao) de um endereco: rede local primeiro, VPNs por ultimo."""
    try:
        a, b = (int(x) for x in ip.split(".")[:2])
    except ValueError:
        return 9, "desconhecido"
    if ip.startswith("192.168.137."):
        return 1, "hotspot do Windows"
    if ip.startswith("192.168.56."):
        return 7, "VirtualBox (nao funciona no celular)"
    if a == 192 and b == 168:
        return 0, "rede local (Wi-Fi/cabo)"
    if a == 10:
        return 2, "rede local"
    if a == 172 and 16 <= b <= 31:
        return 3, "rede local ou adaptador virtual (WSL/Hyper-V)"
    if a == 26:
        return 8, "Radmin VPN (nao funciona no celular)"
    if a == 25:
        return 8, "Hamachi (nao funciona no celular)"
    if a == 100 and 64 <= b <= 127:
        return 8, "Tailscale/VPN (nao funciona no celular)"
    if a == 169 and b == 254:
        return 10, "sem rede"
    return 5, "outra rede"


def todos_ips():
    ips = []
    try:
        ips.append(ip_local())
    except OSError:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    ips = [ip for ip in ips if not ip.startswith("127.") and tipo_ip(ip)[0] < 10]
    # rede local primeiro (o celular esta no Wi-Fi), VPNs por ultimo
    ips.sort(key=lambda ip: tipo_ip(ip)[0])
    return ips or ["127.0.0.1"]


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


async def iniciar():
    turbinar_windows()
    app = web.Application(middlewares=[enderecos_flexiveis])
    app.router.add_get("/", index)
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/teste", pagina_teste)
    app.router.add_get("/jogo", pagina_jogo)
    app.router.add_get("/monitor", monitor_handler)
    app.router.add_static("/static", PASTA_STATIC)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    try:
        await web.TCPSite(runner, "0.0.0.0", PORTA).start()
    except OSError:
        porta.verificar(PORTA)   # explica quem esta usando a porta
        await runner.cleanup()
        return
    # Tambem no IPv6: no Windows o "localhost" tenta o IPv6 (::1) primeiro.
    # Sem isso, outro programa nessa porta podia responder no lugar do controle (erro 404).
    sem_ipv6 = None
    try:
        await web.TCPSite(runner, "::", PORTA).start()
    except OSError as erro:
        sem_ipv6 = erro
    local = "localhost" if sem_ipv6 is None else "127.0.0.1"

    ips = todos_ips()
    ctx, erro_https = certificado.contexto_ssl(ips)
    if ctx:
        try:
            await web.TCPSite(runner, "0.0.0.0", PORTA_HTTPS, ssl_context=ctx).start()
            uteis = [ip for ip in ips if tipo_ip(ip)[0] < 7] or ips     # sem VPNs: o celular nao alcanca
            links_https.extend(f"https://{ip}:{PORTA_HTTPS}" for ip in uteis)
            try:
                await web.TCPSite(runner, "::", PORTA_HTTPS, ssl_context=ctx).start()
            except OSError:
                pass
        except OSError:
            ctx, erro_https = None, f"a porta {PORTA_HTTPS} ja esta em uso por outro programa"

    erro_dsu = None
    try:
        await dsu.iniciar(servidor_dsu)
    except OSError as erro:
        erro_dsu = erro

    url = f"http://{ips[0]}:{PORTA}"
    print("=" * 60)
    print(f"  CONTROLE XBOX 360 PELO CELULAR - versao {VERSAO}")
    print("=" * 60)
    if MODO_TESTE:
        print("  ! MODO TESTE: vgamepad/ViGEmBus nao encontrado.")
        print(f"    ({ERRO_VG})")
        print("    Os botoes so vao aparecer aqui no terminal.")
        print("    No Windows rode: pip install vgamepad")
        print("-" * 60)
    print("  Conecte o celular no MESMO Wi-Fi do PC e abra:")
    print(f"\n      {url}\n")
    if tipo_ip(ips[0])[0] >= 7:
        print("  ! Nao achei o endereco do Wi-Fi: o PC esta conectado na mesma rede dos celulares?\n")
    if len(ips) > 1:
        print("  Outros enderecos deste PC:")
        for ip in ips[1:]:
            print(f"      http://{ip}:{PORTA}   ({tipo_ip(ip)[1]})")
        print()
    print(f"  Via cabo USB com conectar_usb.bat: http://localhost:{PORTA}\n")
    if sem_ipv6 is not None:
        print(f"  ! Nao consegui abrir no IPv6 ({sem_ipv6}).")
        print(f"    No PC use http://127.0.0.1:{PORTA} em vez de localhost.\n")
    mostrar_qr(url)
    print("-" * 60)
    print("  MODO RAQUETE / GIROSCOPIO (Dolphin, emuladores de Switch):")
    if ctx:
        print(f"    Pelo Wi-Fi abra o endereco seguro: {links_https[0]}")
        print("    (aceite o aviso: Avancado -> Continuar)")
    else:
        print(f"    ! HTTPS desligado: {erro_https}")
        print("    O giroscopio so funciona pelo cabo USB (http://localhost).")
    if erro_dsu:
        print(f"    ! Servidor de movimento (DSU) nao iniciou: {erro_dsu}")
    else:
        print(f"    Emulador -> servidor DSU {dsu.HOST_DSU}:{dsu.PORTA_DSU} (Jogador N = slot N-1)")
    print(f"  JOGO de tenis de mesa (abra no PC): http://{local}:{PORTA}/jogo")
    print(f"  Testar o movimento no PC: http://{local}:{PORTA}/teste")
    print("-" * 60)
    print("  Cada celular conectado = 1 controle. Ctrl+C para sair.")
    print("=" * 60)
    await status_periodico()


def main():
    if not porta.verificar(PORTA):
        return
    try:
        asyncio.run(iniciar())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    main()
