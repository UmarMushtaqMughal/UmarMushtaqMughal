"""Draws the cards in assets/ that README.md shows. Needs only Python 3.9 or newer.

Edit the text at the bottom of this file, run `python build.py`, then commit.
"""

import base64
import math
from html import escape
from pathlib import Path

ROOT = Path(__file__).parent
ASSETS = ROOT / "assets"
RED = "#e8132b"


def font_face(family, filename, extra):
    data = base64.b64encode((ASSETS / "fonts" / filename).read_bytes()).decode()
    return (
        f"@font-face{{font-family:{family};{extra};"
        f"src:url(data:font/woff2;base64,{data}) format('woff2')}}"
    )


STYLE = (
    "<style>"
    + font_face("Anybody", "anybody.woff2", "font-weight:880;font-stretch:50% 100%")
    + font_face("Atkinson", "atkinson.woff2", "font-weight:400 700")
    + ".t{font-family:Anybody,Impact,sans-serif;font-weight:880;font-stretch:75%}"
    + ".b{font-family:Atkinson,'Segoe UI',Helvetica,Arial,sans-serif}"
    + ".s{font-weight:700}"
    + "</style>"
)


def rect(x, y, w, h, fill, opacity=1, radius=0):
    return (
        f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{radius:g}" '
        f'fill="{fill}" opacity="{opacity:g}"/>'
    )


def words(x, y, value, size, fill, css="b", anchor="start"):
    return (
        f'<text x="{x:g}" y="{y:g}" font-size="{size:g}" fill="{fill}" '
        f'class="{css}" text-anchor="{anchor}">{escape(value)}</text>'
    )


def save(name, width, height, label, parts):
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-label="{escape(label, quote=True)}">'
        f"{STYLE}{''.join(parts)}</svg>\n"
    )
    (ASSETS / f"{name}.svg").write_text(svg, encoding="utf-8", newline="\n")


# Pictures: each one fills a 132 x 132 square with its corner at (x, y).


def pipeline(x, y, ink):
    """Five instructions through five stages. In clock 5 all of them are in flight."""
    pitch = 132 / 9
    row_height = 132 / 5
    parts = [rect(x + 4 * pitch - 1, y - 6, pitch, 144, "#f5b41f", 1, 2)]
    for row in range(5):
        for stage in range(5):
            in_flight = row + stage == 4
            fill = RED if (row, stage) == (2, 2) else ink
            parts.append(
                rect(
                    x + (row + stage) * pitch,
                    y + row * row_height + 3,
                    pitch - 2,
                    row_height - 6,
                    fill,
                    1 if in_flight else 0.45,
                    1.5,
                )
            )
    return parts


def systolic(x, y, ink):
    """An 8 x 8 array with the wavefront on its longest diagonal."""
    pitch = 132 / 8
    parts = []
    for row in range(8):
        for column in range(8):
            step = row + column
            fill = "#c9dc3c" if step == 7 else ink if step < 7 else "#9479e6"
            if (row, column) == (3, 4):
                fill = RED
            parts.append(
                rect(x + column * pitch, y + row * pitch, pitch - 2.5, pitch - 2.5, fill, 1, 1.5)
            )
    return parts


def coherence(x, y, ink):
    """The same eight lines in two caches. Every pair of states is legal in MESI."""
    pairs = ["MI", "SS", "IE", "SS", "IM", "EI", "SS", "MI"]
    fills = {"M": RED, "E": "#087f86", "S": "#34500a", "I": "#e6f27a"}
    parts = []
    for row, pair in enumerate(pairs):
        for core, state in enumerate(pair):
            left = x + core * 70
            top = y + row * 16.5
            parts.append(rect(left, top, 62, 14, fills[state], 1, 1.5))
            colour = ink if state == "I" else "#ffffff"
            parts.append(words(left + 31, top + 11.2, state, 11.5, colour, "b s", "middle"))
    return parts


def ring(x, y, ink):
    """A 16-word FIFO holding 11 words. The red one is read next."""
    centre_x = x + 66
    centre_y = y + 66
    parts = []
    for slot in range(16):
        start = math.radians(slot * 22.5 - 90 + 1.6)
        end = math.radians((slot + 1) * 22.5 - 90 - 1.6)
        corners = [(66, start), (66, end), (44, end), (44, start)]
        points = [
            f"{centre_x + radius * math.cos(angle):.2f} {centre_y + radius * math.sin(angle):.2f}"
            for radius, angle in corners
        ]
        path = (
            f"M{points[0]}A66 66 0 0 1 {points[1]}"
            f"L{points[2]}A44 44 0 0 0 {points[3]}Z"
        )
        fill = RED if slot == 2 else "#c9dc3c" if 2 < slot < 13 else "#034a50"
        parts.append(f'<path d="{path}" fill="{fill}"/>')
    parts.append(words(centre_x, centre_y + 7, "11", 34, ink, "t", "middle"))
    parts.append(words(centre_x, centre_y + 23, "of 16", 13, ink, "b", "middle"))
    return parts


MASK = (1 << 64) - 1


def rotate(value, count):
    count %= 64
    return ((value << count) | (value >> (64 - count))) & MASK


def keccak(lanes, rounds):
    """The first rounds of Keccak-f[1600] on 25 lanes, lanes[x + 5 * y]."""
    state = list(lanes)
    register = 1
    for _ in range(rounds):
        parity = [
            state[x] ^ state[x + 5] ^ state[x + 10] ^ state[x + 15] ^ state[x + 20]
            for x in range(5)
        ]
        for x in range(5):
            change = parity[(x + 4) % 5] ^ rotate(parity[(x + 1) % 5], 1)
            for y in range(5):
                state[x + 5 * y] ^= change
        x, y = 1, 0
        carried = state[1]
        for step in range(24):
            x, y = y, (2 * x + 3 * y) % 5
            target = x + 5 * y
            carried, state[target] = state[target], rotate(carried, (step + 1) * (step + 2) // 2)
        for y in range(5):
            line = state[5 * y : 5 * y + 5]
            for x in range(5):
                state[x + 5 * y] = line[x] ^ (~line[(x + 1) % 5] & line[(x + 2) % 5] & MASK)
        for exponent in range(7):
            if register & 1:
                state[0] ^= 1 << ((1 << exponent) - 1)
            register = (register << 1) ^ (0x171 if register & 0x80 else 0)
    return state


FLIP_ROUNDS = 2


def changed_bits():
    """Which of the 1,600 state bits differ after flipping a single input bit."""
    before = keccak([0] * 25, FLIP_ROUNDS)
    after = keccak([1] + [0] * 24, FLIP_ROUNDS)
    return [
        (before[bit // 64] ^ after[bit // 64]) >> (bit % 64) & 1
        for bit in range(1600)
    ]


def diffusion(x, y, ink):
    """All 1,600 bits of the state, 40 x 40. Red ones changed."""
    pitch = 3.3
    paths = {0: [], 1: []}
    for bit, changed in enumerate(changed_bits()):
        left = x + bit % 40 * pitch
        top = y + bit // 40 * pitch
        paths[changed].append(f"M{left:.1f} {top:.1f}h2.5v2.5h-2.5z")
    return [
        f'<path d="{"".join(paths[0])}" fill="{ink}" opacity=".5"/>',
        f'<path d="{"".join(paths[1])}" fill="{RED}"/>',
    ]


def waveform(x, y, ink):
    """A waveform viewer: clock, a handshake signal and a data bus."""
    parts = [rect(x, y, 132, 132, "#062e20", 1, 4)]

    def trace(levels, base, colour):
        step = 108 / len(levels)
        path = f"M{x + 12:g} {base - 18 * levels[0]:g}"
        for index, level in enumerate(levels):
            path += f"V{base - 18 * level:g}H{x + 12 + (index + 1) * step:g}"
        parts.append(f'<path d="{path}" fill="none" stroke="{colour}" stroke-width="2.5"/>')

    trace([0, 1] * 6, y + 36, ink)
    trace([0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0], y + 73, "#f5b41f")
    for left, width, value in ((12, 25, ""), (39, 52, "A0"), (93, 27, "")):
        parts.append(rect(x + left, y + 92, width, 24, "#dff7ea" if value else "#2c6a52", 1, 2))
        if value:
            parts.append(
                words(x + left + width / 2, y + 109, value, 14, "#062e20", "b s", "middle")
            )
    parts.append(rect(x + 38, y + 10, 2, 112, RED))
    return parts


def project(name, title, lines, stack, link, picture, wall, ink):
    """One project card: text on the left, a picture on the right."""
    parts = [rect(0.5, 0.5, 409, 209, wall, 1, 8)]
    if name == "crypto":
        parts.append(
            '<rect x=".5" y=".5" width="409" height="209" rx="8" fill="none" stroke="#4a4d57"/>'
        )
    parts.append(words(22, 45, title, 25, ink, "t"))
    for index, line in enumerate(lines):
        parts.append(words(22, 75 + index * 20, line, 15, ink))
    parts.append(words(22, 188, stack, 13.5, ink, "b s"))
    parts.extend(picture(256, 22, ink))
    parts.append(words(374, 188, link, 13.5, ink, "b s", "end"))
    parts.append(
        f'<path d="M379 183.500h8m-3.500-3.500l3.500 3.500l-3.500 3.500" '
        f'fill="none" stroke="{ink}" stroke-width="1.800"/>'
    )
    save(name, 410, 210, f"{title}. {' '.join(lines)} {stack}.", parts)


def numbers(name, tiles):
    """Three figures in a row."""
    parts = [
        '<rect x=".5" y=".5" width="409" height="103" rx="8" fill="#0c1518" stroke="#26444a"/>'
    ]
    for index, (value, first, second) in enumerate(tiles):
        left = 22 + index * 128
        if index:
            parts.append(rect(left - 14, 22, 1, 60, "#26444a"))
        parts.append(words(left, 48, value, 30, "#f1ede6", "t"))
        parts.append(words(left, 68, first, 13.5, "#b9c6c6"))
        parts.append(words(left, 85, second, 13.5, "#b9c6c6"))
    label = ". ".join(" ".join(tile) for tile in tiles)
    save(name, 410, 104, label, parts)


def button(name, label, width, fill, ink):
    parts = [
        rect(0.5, 0.5, width - 1, 39, fill, 1, 6),
        words(width / 2, 25.5, label, 15.5, ink, "b s", "middle"),
    ]
    save(name, width, 40, label, parts)


if __name__ == "__main__":
    button("button-film", "Play the film", 134, RED, "#ffffff")
    button("button-portfolio", "Portfolio", 108, "#2246e8", "#ffffff")
    button("button-email", "Email me", 108, "#0f7d56", "#ffffff")

    numbers(
        "numbers-hardware",
        [
            ("3", "RISC-V cores", "in Verilog"),
            ("16 KB", "coherent L2", "cache per core"),
            ("2", "ciphers in one", "crypto engine"),
        ],
    )
    numbers(
        "numbers-people",
        [
            ("4", "months of chip", "DV training"),
            ("200+", "participants in", "my hackathon"),
            ("100+", "students taught", "in workshops"),
        ],
    )

    project(
        "cache",
        "MESI L2 cache",
        ["Keeps every core's view of", "memory the same. 4 ways,", "bus snooping, pseudo-LRU,", "atomic LR/SC."],
        "SystemVerilog",
        "Code",
        coherence,
        "#c9dc3c",
        "#1d2400",
    )
    project(
        "vide",
        "Vide",
        ["A Verilog IDE that runs in", "the terminal: editor, live", "linting, simulation and", "waveforms in one window."],
        "Go",
        "Code",
        waveform,
        "#0f7d56",
        "#e9fff5",
    )
    project(
        "riscv",
        "RISC-V processors",
        ["Single-cycle, multicycle", "and a five-stage pipeline", "with forwarding and", "hazard detection."],
        "Verilog, FPGA",
        "Portfolio",
        pipeline,
        "#2246e8",
        "#eef2ff",
    )
    project(
        "npu",
        "NPU coprocessor",
        ["Custom instructions hand", "matrix-vector work from a", "RISC-V core to a neural", "processing unit."],
        "Verilog, Python, C++",
        "Portfolio",
        systolic,
        "#c5b2ff",
        "#221048",
    )
    project(
        "crypto",
        "ASCON and Keccak",
        ["My final year project: one", "reconfigurable engine that", "runs both, balanced for", "power and speed."],
        "FPGA, Python",
        "Portfolio",
        diffusion,
        "#24252b",
        "#f1ede6",
    )
    project(
        "fifo",
        "FIFO verification",
        ["One synchronous FIFO,", "three testbenches: directed,", "layered SystemVerilog and", "full UVM."],
        "SystemVerilog, UVM",
        "Portfolio",
        ring,
        "#087f86",
        "#eaffff",
    )
