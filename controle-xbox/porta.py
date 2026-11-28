"""
Descobre quem esta usando a porta do controle antes de abrir o servidor.

Motivo: no Windows, "localhost" tenta primeiro o IPv6 (::1). Se outro programa
escuta a porta 8000 nesse endereco, o navegador cai nele e mostra 404, mesmo com
o controle aberto. Aqui achamos o programa e, se for uma copia antiga do proprio
controle, oferecemos fechar.
"""
import re
import socket
import subprocess
import sys
import urllib.request

ENDERECOS = [("127.0.0.1", socket.AF_INET, "IPv4"), ("::1", socket.AF_INET6, "IPv6")]


def escutando(host, familia, porta):
    """True se algum programa aceita conexoes nesse endereco/porta."""
    try:
        with socket.socket(familia, socket.SOCK_STREAM) as s:
            s.settimeout(0.5)
            return s.connect_ex((host, porta)) == 0
    except OSError:
        return False


def e_o_controle(host, porta):
    """True se quem responde e uma copia (antiga ou nova) deste controle."""
    url = f"http://[{host}]:{porta}/" if ":" in host else f"http://{host}:{porta}/"
    try:
        abridor = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with abridor.open(url, timeout=1.5) as r:
            return b"<title>Controle Xbox</title>" in r.read(4096)
    except Exception:
        return False


def pids_na_porta(porta, texto_netstat=None):
    """PIDs que escutam a porta, lidos do 'netstat -ano' (Windows, qualquer idioma)."""
    if texto_netstat is None:
        if sys.platform != "win32":
            return set()
        try:
            texto_netstat = subprocess.run(["netstat", "-ano"], capture_output=True, text=True,
                                           errors="replace", timeout=10).stdout
        except Exception:
            return set()
    pids = set()
    for linha in texto_netstat.splitlines():
        partes = linha.split()
        # Proto  Endereco-local  Endereco-externo  Estado  PID  (estado escutando = externo :0)
        if len(partes) >= 4 and partes[0].upper().startswith("TCP"):
            local, externo, pid = partes[1], partes[2], partes[-1]
            if re.search(rf":{porta}$", local) and re.search(r":0$", externo) and pid.isdigit() and pid != "0":
                pids.add(int(pid))
    return pids


def nome_do_processo(pid):
    if sys.platform != "win32":
        return "?"
    try:
        saida = subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"],
                               capture_output=True, text=True, errors="replace", timeout=10).stdout
        m = re.match(r'"([^"]+)"', saida.strip())
        return m.group(1) if m else "?"
    except Exception:
        return "?"


def fechar_processo(pid):
    try:
        subprocess.run(["taskkill", "/PID", str(pid), "/F"], capture_output=True, timeout=10)
        return True
    except Exception:
        return False


def verificar(porta, perguntar=input):
    """
    Confere a porta antes de abrir. Retorna True se pode continuar.
    Mostra quem esta usando a porta e, se for o proprio controle antigo, oferece fechar.
    """
    ocupado = [(host, nome) for host, fam, nome in ENDERECOS if escutando(host, fam, porta)]
    if not ocupado:
        return True

    antigo = any(e_o_controle(host, porta) for host, _ in ocupado)
    pids = pids_na_porta(porta)
    programas = [(pid, nome_do_processo(pid)) for pid in sorted(pids)]

    print("=" * 60)
    print(f"  ! A porta {porta} ja esta sendo usada ({', '.join(n for _, n in ocupado)}).")
    if programas:
        for pid, nome in programas:
            print(f"    Programa: {nome} (PID {pid})")
    if antigo:
        print("    E uma copia ANTIGA deste controle que ficou aberta.")
        if sys.platform == "win32" and programas:
            try:
                resp = perguntar("    Fechar a copia antiga agora? [S/n] ").strip().lower()
            except EOFError:
                resp = "n"
            if resp in ("", "s", "sim", "y"):
                for pid, _ in programas:
                    fechar_processo(pid)
                import time
                time.sleep(1.5)
                if not any(escutando(h, f, porta) for h, f, _ in ENDERECOS):
                    print("    Pronto, a copia antiga foi fechada.")
                    print("=" * 60)
                    return True
                print("    Nao consegui fechar. Feche as janelas pretas antigas ou reinicie o PC.")
    else:
        print("    E OUTRO programa (nao o controle). E por isso que aparecia o erro 404:")
        print("    o navegador abria esse programa em vez do controle.")
        if programas:
            print("    Feche esse programa e abra o iniciar.bat de novo.")
            print(f"    (ou, no Prompt de Comando: taskkill /PID {programas[0][0]} /F)")
        else:
            print("    Feche o programa que usa essa porta e abra o iniciar.bat de novo.")
    print("=" * 60)
    return False
