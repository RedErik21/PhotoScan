"""Generatore QR Code SVG minimale e offline (ISO/IEC 18004, Versione 3-L, 29x29, fino a 53 byte ASCII).

Zero dipendenze esterne: pensato per URL brevi in rete locale (es. http://192.168.1.10:8766/?pin=123456).
"""
from __future__ import annotations

_EXP = [1] * 512
_LOG = [0] * 256
_v = 1
for _i in range(255):
    _EXP[_i] = _v
    _LOG[_v] = _i
    _v <<= 1
    if _v & 0x100:
        _v ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    return 0 if a == 0 or b == 0 else _EXP[_LOG[a] + _LOG[b]]


def _rs_gen(n: int) -> list[int]:
    g = [1]
    for i in range(n):
        nxt = [0] * (len(g) + 1)
        f = _EXP[i]
        for j, c in enumerate(g):
            nxt[j] ^= c
            nxt[j + 1] ^= _gf_mul(c, f)
        g = nxt
    return g


def _rs_encode(data: list[int], n_ec: int) -> list[int]:
    gen = _rs_gen(n_ec)
    rem = data + [0] * n_ec
    for i in range(len(data)):
        coef = rem[i]
        if coef != 0:
            for j in range(1, len(gen)):
                rem[i + j] ^= _gf_mul(gen[j], coef)
    return rem[len(data):]


def qr_matrix(text: str) -> list[list[bool]]:
    """Restituisce matrice 29x29 (Versione 3-L, EC level L, mask 0) per `text` (<=53 byte UTF-8)."""
    raw = text.encode("utf-8")
    if len(raw) > 53:
        raise ValueError("Testo troppo lungo per QR v3-L (max 53 byte)")
    # Byte mode (0100), length (8 bit), payload, terminator (0000), pad bytes
    bits: list[int] = [0, 1, 0, 0]
    for b in range(7, -1, -1):
        bits.append((len(raw) >> b) & 1)
    for byte in raw:
        for b in range(7, -1, -1):
            bits.append((byte >> b) & 1)
    total_data_bits = 55 * 8
    bits.extend([0] * min(4, total_data_bits - len(bits)))
    while len(bits) % 8:
        bits.append(0)
    data = [int("".join(str(x) for x in bits[i:i + 8]), 2) for i in range(0, len(bits), 8)]
    pad = (0xEC, 0x11)
    idx = 0
    while len(data) < 55:
        data.append(pad[idx % 2])
        idx += 1
    codewords = data + _rs_encode(data, 15)  # 70 byte = 560 bit (v3-L)

    size = 29
    m: list[list[bool | None]] = [[None] * size for _ in range(size)]
    fixed = [[False] * size for _ in range(size)]

    def put(r: int, c: int, val: bool) -> None:
        if 0 <= r < size and 0 <= c < size:
            m[r][c] = val
            fixed[r][c] = True

    def finder(r0: int, c0: int) -> None:
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if not (0 <= r < size and 0 <= c < size):
                    continue
                if 0 <= dr <= 6 and 0 <= dc <= 6:
                    dark = (dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4))
                else:
                    dark = False
                put(r, c, dark)

    finder(0, 0)
    finder(0, size - 7)
    finder(size - 7, 0)

    # Alignment pattern per versione 3: centro (22, 22)
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            dark = max(abs(dr), abs(dc)) != 1
            put(22 + dr, 22 + dc, dark)

    # Timing patterns
    for i in range(8, size - 8):
        put(6, i, i % 2 == 0)
        put(i, 6, i % 2 == 0)

    # Dark module + riserva format info (verra' scritta dopo)
    put(size - 8, 8, True)
    for i in range(9):
        if not fixed[8][i]:
            put(8, i, False)
        if not fixed[i][8]:
            put(i, 8, False)
    for i in range(8):
        put(8, size - 1 - i, False)
        put(size - 1 - i, 8, False)

    # Posizionamento bit a zig-zag con mask 0: (r + c) % 2 == 0
    bit_stream = [(cw >> b) & 1 for cw in codewords for b in range(7, -1, -1)]
    bi = 0
    c = size - 1
    up = True
    while c > 0:
        if c == 6:
            c -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                cc = c + dc
                if not fixed[r][cc]:
                    bit = bit_stream[bi] if bi < len(bit_stream) else 0
                    bi += 1
                    if (r + cc) % 2 == 0:
                        bit ^= 1
                    m[r][cc] = bool(bit)
        c -= 2
        up = not up

    # Format info per EC level L (01) + mask 0 (000) -> 0x77C4 = 111011111000100 (MSB -> LSB)
    fmt = 0x77C4
    f_bits = [(fmt >> i) & 1 for i in range(14, -1, -1)]
    # Copia 1: intorno al finder in alto a sinistra
    coords1 = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8),
               (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
    for (r, c), bit in zip(coords1, f_bits):
        m[r][c] = bool(bit)
    # Copia 2: in basso a sinistra + in alto a destra
    coords2 = [(size - 1, 8), (size - 2, 8), (size - 3, 8), (size - 4, 8),
               (size - 5, 8), (size - 6, 8), (size - 7, 8),
               (8, size - 8), (8, size - 7), (8, size - 6), (8, size - 5),
               (8, size - 4), (8, size - 3), (8, size - 2), (8, size - 1)]
    for (r, c), bit in zip(coords2, f_bits):
        m[r][c] = bool(bit)

    return [[bool(cell) for cell in row] for row in m]


def qr_svg(text: str, module_px: int = 6, border: int = 3) -> str:
    """Restituisce una stringa SVG completa (sfondo bianco, moduli neri) scansionabile da qualsiasi fotocamera."""
    mat = qr_matrix(text)
    n = len(mat)
    total = (n + border * 2) * module_px
    rects = []
    for r, row in enumerate(mat):
        y = (r + border) * module_px
        for c, dark in enumerate(row):
            if dark:
                x = (c + border) * module_px
                rects.append(f'<rect x="{x}" y="{y}" width="{module_px}" height="{module_px}"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" '
        f'width="{total}" height="{total}" shape-rendering="crispEdges">'
        f'<rect width="100%" height="100%" fill="#ffffff"/>'
        f'<g fill="#111111">{"".join(rects)}</g></svg>'
    )
