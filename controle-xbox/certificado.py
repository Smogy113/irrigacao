"""
Certificado HTTPS proprio (autoassinado) para a rede local.

Os navegadores so liberam o giroscopio/acelerometro em paginas seguras (HTTPS).
Na primeira vez o celular mostra um aviso ("conexao nao particular"): basta tocar
em "Avancado" -> "Continuar". O certificado fica salvo na pasta certificado/.
"""
import datetime
import ipaddress
import os
import ssl

PASTA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "certificado")
ARQ_CERT = os.path.join(PASTA, "cert.pem")
ARQ_CHAVE = os.path.join(PASTA, "chave.pem")
ARQ_IPS = os.path.join(PASTA, "ips.txt")


def _gerar(ips):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    chave = ec.generate_private_key(ec.SECP256R1())
    nome = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Controle Xbox (rede local)")])
    alt = [x509.DNSName("localhost"), x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
    alt += [x509.IPAddress(ipaddress.ip_address(ip)) for ip in ips if ip != "127.0.0.1"]
    agora = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder()
            .subject_name(nome).issuer_name(nome)
            .public_key(chave.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(agora - datetime.timedelta(days=1))
            .not_valid_after(agora + datetime.timedelta(days=825))
            .add_extension(x509.SubjectAlternativeName(alt), critical=False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .sign(chave, hashes.SHA256()))

    os.makedirs(PASTA, exist_ok=True)
    with open(ARQ_CHAVE, "wb") as f:
        f.write(chave.private_bytes(serialization.Encoding.PEM,
                                    serialization.PrivateFormat.PKCS8,
                                    serialization.NoEncryption()))
    with open(ARQ_CERT, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    with open(ARQ_IPS, "w") as f:
        f.write(",".join(sorted(ips)))


def contexto_ssl(ips):
    """Retorna (contexto_ssl, erro). Gera um certificado novo se os IPs do PC mudarem."""
    try:
        salvos = open(ARQ_IPS).read().split(",") if os.path.exists(ARQ_IPS) else []
        if not (os.path.exists(ARQ_CERT) and os.path.exists(ARQ_CHAVE)) or not set(ips) <= set(salvos):
            _gerar(sorted(set(ips) | set(s for s in salvos if s)))
        ctx = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        ctx.load_cert_chain(ARQ_CERT, ARQ_CHAVE)
        return ctx, None
    except ImportError:
        return None, "pacote 'cryptography' nao instalado (pip install cryptography)"
    except Exception as erro:  # nao impede o controle normal de funcionar
        return None, str(erro)
