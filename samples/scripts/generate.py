#!/usr/bin/env python3
"""Generate the fabricated sample letters in samples/.

Reproducible: same inputs -> same bytes (fixed seeds, no timestamps in the PDF metadata is NOT
guaranteed by Pillow, so the .txt/.expected.json are the canonical fixtures).

    python3 samples/scripts/generate.py          # writes PDF, PNG, TXT, expected JSON next to this folder
    python3 samples/scripts/generate.py --check  # exit 1 if the .txt/.expected.json on disk differ

Requires: Pillow (pip install pillow) and a TrueType font with German glyphs
(DejaVu Sans, Liberation Sans or Nimbus Sans; override with SAMPLES_FONT / SAMPLES_FONT_BOLD).

ALL CONTENT IS FICTIONAL. Names, addresses, tax numbers, IBANs and case numbers are invented.
"""
from __future__ import annotations

import argparse
import json
import os
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
OUT = HERE.parent
FOOTER = "FICTIONAL SAMPLE – NOT A REAL DOCUMENT"
DPI = 200  # A4 = 1654 x 2339 px
A4 = (1654, 2339)

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf",
]
BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
]


def find_font(env: str, candidates: list[str]) -> str:
    if os.environ.get(env):
        return os.environ[env]
    for c in candidates:
        if Path(c).exists():
            return c
    sys.exit(f"No suitable font found; set {env}=/path/to/font.ttf")


# Each letter: lines as (text, style). style: "h" heading, "b" bold, "" normal, "gap" blank line.
LETTERS: list[dict] = [
    {
        "id": "finanzamt-fabricated-01",
        "authority": ["Finanzamt Musterstadt", "Musterstraße 10", "12345 Musterstadt"],
        "recipient": ["Herrn", "Max Mustermann", "Beispielweg 5", "12345 Musterstadt"],
        "meta": ["Steuernummer: 00/000/00000", "Datum: 01.12.2026"],
        "body": [
            ("Bescheid über Einkommensteuer 2025 – Aufforderung zur Zahlung", "b"),
            ("", "gap"),
            ("Sehr geehrter Herr Mustermann,", ""),
            ("", "gap"),
            ("für das Jahr 2025 wurde Ihre Einkommensteuer festgesetzt.", ""),
            ("Es ergibt sich eine Nachzahlung.", ""),
            ("", "gap"),
            ("Zu zahlender Betrag: 1.234,56 EUR", "b"),
            ("", "gap"),
            ("Bitte überweisen Sie den Betrag bis spätestens 18.12.2026 auf das folgende Konto:", ""),
            ("IBAN: DE00 1234 5678 9012 3456 78", ""),
            ("Verwendungszweck: 00/000/00000 ESt 2025", ""),
            ("", "gap"),
            ("Wird der Betrag nicht rechtzeitig gezahlt, können Säumniszuschläge entstehen.", ""),
            ("", "gap"),
            ("Mit freundlichen Grüßen", ""),
            ("Finanzamt Musterstadt", ""),
        ],
        "expected": {
            "schemaVersion": "1.0",
            "sender": {"name": "Finanzamt Musterstadt", "category": "TAX"},
            "letterDate": "2026-12-01",
            "referenceNumbers": [{"label": "Steuernummer", "value": "00/000/00000"}],
            "subjectDe": "Bescheid über Einkommensteuer 2025 – Aufforderung zur Zahlung",
            "deadlines": [
                {
                    "date": "2026-12-18",
                    "description": "Pay the outstanding income tax",
                    "isLegalDeadline": True,
                    "sourceQuote": "bis spätestens 18.12.2026",
                }
            ],
            "amounts": [
                {
                    "amountCents": 123456,
                    "currency": "EUR",
                    "description": "Income tax back payment for 2025",
                    "direction": "TO_PAY",
                    "sourceQuote": "Zu zahlender Betrag: 1.234,56 EUR",
                }
            ],
            "urgency": "HIGH",
            "urgencyReason": "Payment deadline is within 7 days of the reference date 2026-12-13.",
            "actionItems": [
                {"title": "Transfer 1.234,56 EUR to the Finanzamt", "dueDate": "2026-12-18", "required": True}
            ],
            "warnings": [],
        },
    },
    {
        "id": "auslaenderbehoerde-fabricated-01",
        "authority": ["Landeshauptstadt Musterstadt", "Ausländerbehörde", "Musterstraße 20", "12345 Musterstadt"],
        "recipient": ["Frau", "Erika Musterfrau", "Musterstraße 1", "12345 Musterstadt"],
        "meta": ["Aktenzeichen: ABH-0000-TEST", "Datum: 05.12.2026"],
        "body": [
            ("Einladung zum Termin und Aufforderung zur Vorlage von Unterlagen", "b"),
            ("", "gap"),
            ("Sehr geehrte Frau Musterfrau,", ""),
            ("", "gap"),
            ("zur Verlängerung Ihres Aufenthaltstitels bitten wir Sie, persönlich zu erscheinen.", ""),
            ("", "gap"),
            ("Termin: 21.12.2026 um 09:30 Uhr, Musterstraße 20, Zimmer 000.", "b"),
            ("", "gap"),
            ("Bitte legen Sie bis spätestens 21.12.2026 folgende Unterlagen vor:", ""),
            ("- gültiger Reisepass", ""),
            ("- aktueller Mietvertrag", ""),
            ("- Nachweis über Ihren Krankenversicherungsschutz", ""),
            ("", "gap"),
            ("Sollten Sie den Termin nicht wahrnehmen können, teilen Sie uns dies bitte vorher mit.", ""),
            ("", "gap"),
            ("Mit freundlichen Grüßen", ""),
            ("Im Auftrag", ""),
            ("Ausländerbehörde", ""),
        ],
        "expected": {
            "schemaVersion": "1.0",
            "sender": {"name": "Ausländerbehörde Landeshauptstadt Musterstadt", "category": "RESIDENCE"},
            "letterDate": "2026-12-05",
            "referenceNumbers": [{"label": "Aktenzeichen", "value": "ABH-0000-TEST"}],
            "subjectDe": "Einladung zum Termin und Aufforderung zur Vorlage von Unterlagen",
            "deadlines": [
                {
                    "date": "2026-12-21",
                    "description": "Attend the appointment and submit the requested documents",
                    "isLegalDeadline": False,
                    "sourceQuote": "Bitte legen Sie bis spätestens 21.12.2026 folgende Unterlagen vor:",
                }
            ],
            "amounts": [],
            "urgency": "HIGH",
            "urgencyReason": "Residence matter (RESIDENCE) with a deadline: at least HIGH.",
            "actionItems": [
                {"title": "Attend the appointment at the Ausländerbehörde", "dueDate": "2026-12-21", "required": True},
                {"title": "Bring passport, rental contract and health insurance proof", "dueDate": "2026-12-21", "required": True},
            ],
            "warnings": [],
        },
    },
    {
        "id": "krankenkasse-fabricated-01",
        "authority": ["Muster Krankenkasse", "Postfach 00 00 00", "12345 Musterstadt"],
        "recipient": ["Herrn", "Max Mustermann", "Beispielweg 5", "12345 Musterstadt"],
        "meta": ["Versichertennummer: X000000000", "Datum: 02.12.2026"],
        "body": [
            ("Beitragsbescheid – freiwillige Krankenversicherung", "b"),
            ("", "gap"),
            ("Sehr geehrter Herr Mustermann,", ""),
            ("", "gap"),
            ("wir haben Ihren Beitrag zur Kranken- und Pflegeversicherung neu berechnet.", ""),
            ("", "gap"),
            ("Ihr monatlicher Beitrag beträgt ab 01.01.2027: 412,30 EUR", "b"),
            ("", "gap"),
            ("Bitte zahlen Sie den Beitrag für Januar 2027 bis zum 15.01.2027.", ""),
            ("IBAN: DE00 1234 5678 9012 3456 78", ""),
            ("", "gap"),
            ("Wenn sich Ihr Einkommen ändert, teilen Sie uns dies bitte mit.", ""),
            ("", "gap"),
            ("Mit freundlichen Grüßen", ""),
            ("Muster Krankenkasse", ""),
        ],
        "expected": {
            "schemaVersion": "1.0",
            "sender": {"name": "Muster Krankenkasse", "category": "HEALTH_INSURANCE"},
            "letterDate": "2026-12-02",
            "referenceNumbers": [{"label": "Versichertennummer", "value": "X000000000"}],
            "subjectDe": "Beitragsbescheid – freiwillige Krankenversicherung",
            "deadlines": [
                {
                    "date": "2027-01-15",
                    "description": "Pay the January 2027 contribution",
                    "isLegalDeadline": False,
                    "sourceQuote": "bis zum 15.01.2027",
                }
            ],
            "amounts": [
                {
                    "amountCents": 41230,
                    "currency": "EUR",
                    "description": "Monthly health and long-term care insurance contribution",
                    "direction": "TO_PAY",
                    "sourceQuote": "Ihr monatlicher Beitrag beträgt ab 01.01.2027: 412,30 EUR",
                }
            ],
            "urgency": "LOW",
            "urgencyReason": "Payment due in more than 7 days; no enforcement or residence matter.",
            "actionItems": [
                {"title": "Pay the January 2027 contribution", "dueDate": "2027-01-15", "required": True}
            ],
            "warnings": [],
        },
    },
]


def ground_truth(letter: dict) -> str:
    lines: list[str] = []
    lines += letter["authority"]
    lines.append("")
    lines += letter["recipient"]
    lines.append("")
    lines += letter["meta"]
    lines.append("")
    lines += [text for text, _ in letter["body"]]
    lines.append("")
    lines.append(FOOTER)
    return "\n".join(lines) + "\n"


def render(letter: dict, font_path: str, bold_path: str) -> Image.Image:
    img = Image.new("L", A4, 255)
    d = ImageDraw.Draw(img)
    normal = ImageFont.truetype(font_path, 29)
    bold = ImageFont.truetype(bold_path, 29)
    head = ImageFont.truetype(bold_path, 46)
    small = ImageFont.truetype(font_path, 26)
    left, right = 170, A4[0] - 170
    y = 150
    for i, line in enumerate(letter["authority"]):
        d.text((left, y), line, font=head if i == 0 else normal, fill=0)
        y += 62 if i == 0 else 46
    y += 90
    for line in letter["recipient"]:
        d.text((left, y), line, font=normal, fill=0)
        y += 46
    y += 50
    for line in letter["meta"]:
        w = d.textlength(line, font=normal)
        d.text((right - w, y), line, font=normal, fill=0)
        y += 46
    y += 60
    for text, style in letter["body"]:
        if style != "gap":
            f = bold if style == "b" else normal
            if left + d.textlength(text, font=f) > right:
                sys.exit(f"{letter['id']}: line too wide for the page, split it: {text!r}")
            d.text((left, y), text, font=f, fill=0)
        y += 46
    fw = d.textlength(FOOTER, font=small)
    d.text(((A4[0] - fw) / 2, A4[1] - 130), FOOTER, font=small, fill=60)
    d.rectangle([60, 60, A4[0] - 60, A4[1] - 60], outline=200, width=2)
    return img


def photo_variant(img: Image.Image, seed: int) -> Image.Image:
    """Simulate a phone photo: slight rotation, uneven lighting, noise, mild blur."""
    rng = random.Random(seed)
    angle = rng.uniform(-1.8, 1.8)
    rotated = img.rotate(angle, resample=Image.BICUBIC, expand=False, fillcolor=235)
    w, h = rotated.size
    grad = Image.linear_gradient("L").resize((w, h)).point(lambda v: 255 - v // 12)
    lit = Image.fromarray(__import__("numpy").minimum(
        __import__("numpy").asarray(rotated, dtype="int16"),
        __import__("numpy").asarray(grad, dtype="int16") + 12,
    ).clip(0, 255).astype("uint8")) if _has_numpy() else rotated
    noise = Image.effect_noise((w, h), 14)
    out = Image.blend(lit, noise, 0.06)
    return out.filter(ImageFilter.GaussianBlur(0.6))


def _has_numpy() -> bool:
    try:
        import numpy  # noqa: F401
        return True
    except ImportError:
        return False


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="verify .txt/.expected.json match the script")
    args = ap.parse_args()
    font = find_font("SAMPLES_FONT", FONT_CANDIDATES)
    bold = find_font("SAMPLES_FONT_BOLD", BOLD_CANDIDATES)
    stale = []
    for n, letter in enumerate(LETTERS):
        base = OUT / letter["id"]
        txt = ground_truth(letter)
        exp = json.dumps(letter["expected"], ensure_ascii=False, indent=2) + "\n"
        if args.check:
            for suffix, want in ((".txt", txt), (".expected.json", exp)):
                p = base.with_suffix(suffix)
                if not p.exists() or p.read_text(encoding="utf-8") != want:
                    stale.append(p.name)
            continue
        base.with_suffix(".txt").write_text(txt, encoding="utf-8")
        base.with_suffix(".expected.json").write_text(exp, encoding="utf-8")
        page = render(letter, font, bold)
        page.convert("RGB").save(base.with_suffix(".pdf"), "PDF", resolution=DPI, title=letter["id"])
        photo_variant(page, seed=1000 + n).save(base.with_suffix(".jpg"), "JPEG", quality=88, optimize=True)
        print("wrote", letter["id"])
    if args.check:
        if stale:
            print("out of date:", ", ".join(stale))
            return 1
        print("samples text fixtures are up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
