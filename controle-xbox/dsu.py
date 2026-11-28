"""
Servidor DSU ("cemuhook") para enviar o movimento do celular para emuladores.

Dolphin (Wii / GameCube), Cemu (Wii U) e emuladores de Switch leem
acelerometro + giroscopio por esse protocolo UDP. Cada jogador do controle
vira um "slot" DSU (Jogador 1 = slot 0, ... Jogador 4 = slot 3).

Formato dos pacotes conferido com o cliente DSU do Dolphin
(Source/Core/InputCommon/ControllerInterface/DualShockUDPClient).
"""
import asyncio
import os
import struct
import time
import zlib

PORTA_DSU = int(os.environ.get("PORTA_DSU", "26760"))
HOST_DSU = os.environ.get("HOST_DSU", "127.0.0.1")  # o emulador roda no mesmo PC
VERSAO = 1001
G = 9.80665
TEMPO_INSCRICAO = 5.0  # segundos sem novo pedido -> para de enviar ao cliente

T_VERSAO, T_PORTAS, T_DADOS = 0x100000, 0x100001, 0x100002

# Botoes no formato do PC (nomes do Xbox) -> bits do protocolo (padrao DualShock 4)
BITS1 = {"LEFT": 0x80, "DOWN": 0x40, "RIGHT": 0x20, "UP": 0x10,
         "START": 0x08, "R3": 0x04, "L3": 0x02, "BACK": 0x01}      # Options / Share
BITS2 = {"X": 0x80, "A": 0x40, "B": 0x20, "Y": 0x10,              # Quadrado/X/Bola/Triangulo
         "RB": 0x08, "LB": 0x04, "RT": 0x02, "LT": 0x01}          # R1/L1/R2/L2
# Ordem dos 12 bytes analogicos: D-pad E/B/D/C, Quadrado, X, Bola, Triangulo, R1, L1, R2, L2
ORDEM_ANALOG = ["LEFT", "DOWN", "RIGHT", "UP", "X", "A", "B", "Y", "RB", "LB", "RT", "LT"]

FMT_CABECALHO = "<4sHHII"   # magic, versao, tamanho (sem cabecalho), crc32, id
FMT_INICIO = "<BBBB6sB"     # slot, estado, modelo, conexao, mac, bateria
FMT_DADOS = "<BIBBBBBBBB12BBBhhBBhhQ6f"


def _pacote(id_servidor, tipo, corpo):
    tamanho = 4 + len(corpo)
    sem_crc = struct.pack(FMT_CABECALHO, b"DSUS", VERSAO, tamanho, 0, id_servidor) + struct.pack("<I", tipo) + corpo
    crc = zlib.crc32(sem_crc) & 0xFFFFFFFF
    return sem_crc[:8] + struct.pack("<I", crc) + sem_crc[12:]


def _byte_stick(v):
    return max(0, min(255, int(round(128 + v * 127))))


class EstadoPad:
    """Estado atual de um celular, no formato que o DSU precisa."""

    def __init__(self, slot):
        self.slot = slot
        self.mac = bytes([0x02, 0x43, 0x45, 0x4C, 0x00, slot + 1])  # MAC local fixo por slot
        self.botoes = set()
        self.sticks = {"L": (0.0, 0.0), "R": (0.0, 0.0)}
        self.accel = (0.0, -1.0, 0.0)   # parado, deitado: 1 g para "cima"
        self.gyro = (0.0, 0.0, 0.0)     # pitch, yaw, roll (graus/s)
        self.ts_us = 0
        self._base_ts = None
        self.contador = 0

    def movimento(self, a, r, ts_ms):
        """
        a = aceleracao com gravidade (m/s2) e r = rotacao (alpha, beta, gamma em graus/s),
        no sistema do celular em pe: x = direita, y = topo do celular, z = saindo da tela.
        O topo do celular faz o papel da ponta do Wii Remote (apontando para a TV).
        """
        ax, ay, az = a
        alpha, beta, gamma = r
        # Mesma convencao que o Dolphin usa para os sensores de celular (Accel Up = +z etc.)
        self.accel = (-ax / G, -az / G, ay / G)
        self.gyro = (beta, -alpha, gamma)   # pitch (eixo x), yaw (eixo z), roll (eixo y)
        # carimbo de tempo do proprio celular (mais preciso que o horario de chegada)
        ts = int(ts_ms * 1000)
        if self._base_ts is None or ts + self._base_ts <= self.ts_us:
            self._base_ts = self.ts_us + 1000 - ts
        self.ts_us = ts + self._base_ts

    def inicio(self, conectado=True):
        if not conectado:
            return struct.pack(FMT_INICIO, self.slot, 0, 0, 0, b"\0" * 6, 0)
        # estado 2 = conectado, modelo 2 = giroscopio completo, conexao 2 = bluetooth, bateria 5 = cheia
        return struct.pack(FMT_INICIO, self.slot, 2, 2, 2, self.mac, 5)

    def corpo_dados(self):
        self.contador = (self.contador + 1) & 0xFFFFFFFF
        b1 = sum(bit for nome, bit in BITS1.items() if nome in self.botoes)
        b2 = sum(bit for nome, bit in BITS2.items() if nome in self.botoes)
        analog = [255 if nome in self.botoes else 0 for nome in ORDEM_ANALOG]
        lx, ly = self.sticks["L"]
        rx, ry = self.sticks["R"]
        return self.inicio() + struct.pack(
            FMT_DADOS,
            1, self.contador, b1, b2,
            1 if "GUIDE" in self.botoes else 0, 0,
            _byte_stick(lx), _byte_stick(ly), _byte_stick(rx), _byte_stick(ry),
            *analog,
            0, 0, 0, 0, 0, 0, 0, 0,          # sem touchpad
            self.ts_us, *self.accel, *self.gyro)


class ServidorDSU(asyncio.DatagramProtocol):
    def __init__(self):
        self.id = int.from_bytes(os.urandom(4), "little")
        self.pads = {}          # slot -> EstadoPad
        self.clientes = {}      # endereco -> {"todos": expira, "slots": {slot: expira}, "macs": {mac: expira}}
        self.transporte = None

    # ---- ligado ao servidor principal ----
    def conectar(self, slot):
        pad = EstadoPad(slot)
        self.pads[slot] = pad
        return pad

    def desconectar(self, slot):
        self.pads.pop(slot, None)

    def enviar(self, pad):
        """Manda o estado do celular para todos os emuladores inscritos nele."""
        if not self.transporte or not self.clientes:
            return
        agora = time.monotonic()
        pacote = None
        for end, insc in list(self.clientes.items()):
            if (insc["todos"] > agora or insc["slots"].get(pad.slot, 0) > agora
                    or insc["macs"].get(pad.mac, 0) > agora):
                if pacote is None:
                    pacote = _pacote(self.id, T_DADOS, pad.corpo_dados())
                self.transporte.sendto(pacote, end)
            elif max([insc["todos"], *insc["slots"].values(), *insc["macs"].values()]) < agora:
                del self.clientes[end]

    def tem_emulador(self, slot):
        """True se algum emulador esta recebendo os dados deste slot agora."""
        agora = time.monotonic()
        pad = self.pads.get(slot)
        for insc in self.clientes.values():
            if insc["todos"] > agora or insc["slots"].get(slot, 0) > agora:
                return True
            if pad and insc["macs"].get(pad.mac, 0) > agora:
                return True
        return False

    # ---- protocolo UDP ----
    def connection_made(self, transport):
        self.transporte = transport

    def datagram_received(self, dados, end):
        if len(dados) < 20 or dados[:4] != b"DSUC":
            return
        _, versao, tamanho, crc, _ = struct.unpack_from(FMT_CABECALHO, dados)
        if versao > VERSAO:
            return
        conferir = bytearray(dados[:16 + tamanho])
        conferir[8:12] = b"\0\0\0\0"
        if zlib.crc32(conferir) & 0xFFFFFFFF != crc:
            return
        (tipo,) = struct.unpack_from("<I", dados, 16)

        if tipo == T_VERSAO:
            self.transporte.sendto(_pacote(self.id, T_VERSAO, struct.pack("<HH", VERSAO, 0)), end)

        elif tipo == T_PORTAS and len(dados) >= 24:
            (qtd,) = struct.unpack_from("<i", dados, 20)
            for slot in dados[24:24 + max(0, min(qtd, 4))]:
                pad = self.pads.get(slot)
                inicio = pad.inicio() if pad else EstadoPad(slot).inicio(conectado=False)
                self.transporte.sendto(_pacote(self.id, T_PORTAS, inicio + b"\0"), end)

        elif tipo == T_DADOS and len(dados) >= 28:
            flags, slot = dados[20], dados[21]
            mac = bytes(dados[22:28])
            insc = self.clientes.setdefault(end, {"todos": 0, "slots": {}, "macs": {}})
            expira = time.monotonic() + TEMPO_INSCRICAO
            if flags == 0:
                insc["todos"] = expira
            if flags & 1:
                insc["slots"][slot] = expira
            if flags & 2:
                insc["macs"][mac] = expira
            # responde logo com o estado atual, para o emulador nao esperar o proximo movimento
            for pad in self.pads.values():
                if flags == 0 or (flags & 1 and pad.slot == slot) or (flags & 2 and pad.mac == mac):
                    self.transporte.sendto(_pacote(self.id, T_DADOS, pad.corpo_dados()), end)

    def error_received(self, exc):
        pass


async def iniciar(servidor):
    loop = asyncio.get_running_loop()
    await loop.create_datagram_endpoint(lambda: servidor, local_addr=(HOST_DSU, PORTA_DSU))
    return servidor
