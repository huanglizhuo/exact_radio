"""Verify linked ciphers against matching Apple debug symbols."""
import re
import subprocess

# ring's Rust and assembly symbols from the original IPA, plus alternate TLS ciphers.
CIPHER = re.compile(rb"aes_gcm|gcm_ghash|aes_hw_(?:set_encrypt_key|ctr32)|chacha20_poly1305|EVP_aes_", re.I)
MACHO = {bytes.fromhex(h) for h in ("cffaedfe", "feedfacf", "cafebabe", "cafebabf")}


def uuids(binary):
    output = subprocess.check_output(["xcrun", "dwarfdump", "--uuid", binary])
    ids = set(re.findall(rb"UUID: ([0-9A-Fa-f-]{36})", output))
    if not ids:
        raise ValueError(f"Missing UUID for {binary.name}")
    return ids


def verify_machos(app, main, symbol_folders):
    symbols = {}
    for folder in symbol_folders:
        for dwarf in folder.glob("**/DWARF/*"):
            for uid in uuids(dwarf):
                symbols[uid] = dwarf
    checked = set()
    for binary in app.rglob("*"):
        if not binary.is_file():
            continue
        with binary.open("rb") as source:
            if source.read(4) not in MACHO:
                continue
        for uid in uuids(binary):
            dwarf = symbols[uid]
            linked = subprocess.check_output(["xcrun", "nm", "-an", dwarf])
            if not linked.strip() or CIPHER.search(linked):
                raise ValueError(f"Missing symbols or linked cipher in {binary.name}")
        checked.add(binary)
    if main not in checked:
        raise ValueError("The app executable was not checked")
    return checked
