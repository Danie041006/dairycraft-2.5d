#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Genera el Manual de usuario y el Tutorial de DairyCraft 2.5D
(versión Autómatas + Redes de Petri, sin cadenas de Markov ni minería).

Uso:
    /tmp/opencode/venv-pdf/bin/python docs/entrega/build_documentos.py
    DAIRYCRAFT_URL="https://..." /tmp/opencode/venv-pdf/bin/python docs/entrega/build_documentos.py
"""

from __future__ import annotations

import os
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image as PILImage, ImageChops, ImageDraw
from reportlab.lib import colors
from reportlab.lib.colors import HexColor
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Frame,
    HRFlowable,
    Image as RLImage,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

# ---------------------------------------------------------------------------
# Rutas y configuración
# ---------------------------------------------------------------------------
BASE = Path(__file__).resolve().parent
DOCS = BASE.parent
CAPTURAS = DOCS / "capturas"
NUEVAS = CAPTURAS / "nuevas"
PRUEBAS = CAPTURAS / "pruebas"
FIGURAS = BASE / "figuras"
SALIDA = BASE / "salida"
FIGURAS.mkdir(exist_ok=True)
SALIDA.mkdir(exist_ok=True)

URL_JUEGO = os.environ.get(
    "DAIRYCRAFT_URL", "https://dairycraft-automatas-petri.vercel.app/"
).strip()

# ---------------------------------------------------------------------------
# Fuentes
# ---------------------------------------------------------------------------
DEJAVU = Path("/usr/share/fonts/truetype/dejavu")
pdfmetrics.registerFont(TTFont("Sans", DEJAVU / "DejaVuSansCondensed.ttf"))
pdfmetrics.registerFont(TTFont("Sans-Bold", DEJAVU / "DejaVuSansCondensed-Bold.ttf"))
pdfmetrics.registerFont(TTFont("Sans-Italic", DEJAVU / "DejaVuSansCondensed-Oblique.ttf"))
pdfmetrics.registerFont(TTFont("Sans-BoldItalic", DEJAVU / "DejaVuSansCondensed-BoldOblique.ttf"))
pdfmetrics.registerFont(TTFont("Mono", DEJAVU / "DejaVuSansMono.ttf"))
pdfmetrics.registerFont(TTFont("Mono-Bold", DEJAVU / "DejaVuSansMono-Bold.ttf"))
pdfmetrics.registerFont(TTFont("DejaVu", DEJAVU / "DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("DejaVu-Bold", DEJAVU / "DejaVuSans-Bold.ttf"))
pdfmetrics.registerFontFamily("Sans", normal="Sans", bold="Sans-Bold", italic="Sans-Italic", boldItalic="Sans-BoldItalic")
pdfmetrics.registerFontFamily("Mono", normal="Mono", bold="Mono-Bold", italic="Mono", boldItalic="Mono-Bold")
pdfmetrics.registerFontFamily("DejaVu", normal="DejaVu", bold="DejaVu-Bold", italic="DejaVu", boldItalic="DejaVu-Bold")

# ---------------------------------------------------------------------------
# Paleta
# ---------------------------------------------------------------------------
INK = HexColor("#0B1218")
NAVY = HexColor("#14283F")
NAVY2 = HexColor("#1F3A68")
CREAM = HexColor("#F4EBDD")
PAPER = HexColor("#FFFDF8")
GOLD = HexColor("#E8B45C")
GOLD_DARK = HexColor("#B47A1E")
RED = HexColor("#C9473B")
TEAL = HexColor("#2FA99B")
TEAL_DARK = HexColor("#1F7A70")
GREEN = HexColor("#2E9E5B")
BLUE = HexColor("#3B7DD8")
TEXT = HexColor("#263238")
MUTED = HexColor("#5F6F78")
BORDER = HexColor("#D5DBE5")
SOFT = HexColor("#F4F7FA")
SOFT_GOLD = HexColor("#FFF6E4")
SOFT_TEAL = HexColor("#EAF8F5")
SOFT_RED = HexColor("#FDEEEC")
WHITE = colors.white

PAGE_W, PAGE_H = A4
MARGIN = 44
CONTENT_W = PAGE_W - 2 * MARGIN
TOP = 62
BOTTOM = 50

# ---------------------------------------------------------------------------
# Estilos
# ---------------------------------------------------------------------------
BODY = ParagraphStyle(
    "Body", fontName="Sans", fontSize=9.6, leading=13.8, textColor=TEXT,
    alignment=TA_LEFT, spaceAfter=5,
)
BODY_J = ParagraphStyle("BodyJ", parent=BODY, alignment=TA_JUSTIFY)
BODY_SMALL = ParagraphStyle("BodySmall", parent=BODY, fontSize=8.6, leading=12)
LEAD = ParagraphStyle("Lead", parent=BODY, fontSize=10.8, leading=15.5, textColor=NAVY2, spaceAfter=8)
H1 = ParagraphStyle("H1", fontName="Sans-Bold", fontSize=16.5, leading=19, textColor=NAVY, spaceAfter=0)
H2 = ParagraphStyle("H2", fontName="Sans-Bold", fontSize=11.8, leading=15, textColor=NAVY2, spaceBefore=9, spaceAfter=4, keepWithNext=1)
H3 = ParagraphStyle("H3", fontName="Sans-Bold", fontSize=9.8, leading=13, textColor=NAVY, spaceBefore=5, spaceAfter=2, keepWithNext=1)
BULLET = ParagraphStyle("Bullet", parent=BODY, leftIndent=14, bulletIndent=3, spaceAfter=2.5)
CAPTION = ParagraphStyle("Caption", fontName="Sans-Italic", fontSize=8, leading=10.5, textColor=MUTED, alignment=TA_CENTER, spaceBefore=3, spaceAfter=8)
CAPTION_LEFT = ParagraphStyle("CaptionLeft", parent=CAPTION, alignment=TA_LEFT)
TABLE_HEAD = ParagraphStyle("TableHead", fontName="Sans-Bold", fontSize=8.1, leading=10, textColor=WHITE)
TABLE_CELL = ParagraphStyle("TableCell", fontName="Sans", fontSize=8.1, leading=10.4, textColor=TEXT)
TABLE_CELL_SM = ParagraphStyle("TableCellSm", fontName="Sans", fontSize=7.5, leading=9.7, textColor=TEXT)
TABLE_CELL_B = ParagraphStyle("TableCellB", fontName="Sans-Bold", fontSize=8.1, leading=10.4, textColor=TEXT)
STEP_T = ParagraphStyle("StepTitle", fontName="Sans", fontSize=9.3, leading=12.2, textColor=TEXT)
STEP_NUM = ParagraphStyle("StepNum", fontName="Sans-Bold", fontSize=11, leading=12, textColor=INK, alignment=TA_CENTER)
CALLOUT_T = ParagraphStyle("CalloutT", fontName="Sans", fontSize=8.8, leading=12.2, textColor=TEXT)
COVER_KICKER = ParagraphStyle("CoverKicker", fontName="Sans-Bold", fontSize=9.5, leading=11, textColor=GOLD)
COVER_TITLE = ParagraphStyle("CoverTitle", fontName="Sans-Bold", fontSize=38, leading=42, textColor=CREAM)
COVER_SUB = ParagraphStyle("CoverSub", fontName="Sans", fontSize=14.5, leading=19, textColor=HexColor("#D8E4EA"))
COVER_SMALL = ParagraphStyle("CoverSmall", fontName="Sans", fontSize=8.6, leading=11.2, textColor=HexColor("#9FB3BF"))
COVER_SMALL_C = ParagraphStyle("CoverSmallC", parent=COVER_SMALL, alignment=TA_CENTER)
COVER_BADGE = ParagraphStyle("CoverBadge", fontName="Sans-Bold", fontSize=11, leading=14, textColor=CREAM, alignment=TA_CENTER)
COVER_BADGE_SM = ParagraphStyle("CoverBadgeSm", fontName="Sans", fontSize=8.3, leading=10.5, textColor=HexColor("#BFE8E1"), alignment=TA_CENTER)
COVER_URL = ParagraphStyle("CoverURL", fontName="Sans", fontSize=8.8, leading=11, textColor=GOLD, alignment=TA_CENTER)

# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------


def code(text: str) -> str:
    """Fragmento de código/tecla para usar dentro de un Paragraph."""
    return f'<font name="Mono" color="#1F3A68"><b>{escape(text)}</b></font>'


def bullets(items, style=BULLET):
    out = []
    for item in items:
        out.append(Paragraph(item, style, bulletText="•"))
    return out


def section(num: int, title: str):
    """Encabezado numerado con bloque dorado."""
    num_style = ParagraphStyle(
        f"SecNum{num}", fontName="Sans-Bold", fontSize=14, leading=15,
        textColor=INK, alignment=TA_CENTER,
    )
    t = Table(
        [[Paragraph(f"{num:02d}", num_style), Paragraph(title, H1)]],
        colWidths=[34, CONTENT_W - 34],
        style=TableStyle([
            ("BACKGROUND", (0, 0), (0, 0), GOLD),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (0, 0), 0),
            ("RIGHTPADDING", (0, 0), (0, 0), 0),
            ("TOPPADDING", (0, 0), (0, 0), 7),
            ("BOTTOMPADDING", (0, 0), (0, 0), 7),
            ("LEFTPADDING", (1, 0), (1, 0), 10),
            ("RIGHTPADDING", (1, 0), (1, 0), 0),
            ("TOPPADDING", (1, 0), (1, 0), 2),
            ("BOTTOMPADDING", (1, 0), (1, 0), 2),
            ("LINEBELOW", (1, 0), (1, 0), 0.7, BORDER),
        ]),
    )
    return [CondPageBreak(190), Spacer(1, 2), t, Spacer(1, 9)]


def callout(title: str, text: str, kind: str = "tip"):
    colores = {
        "tip": (TEAL, SOFT_TEAL, TEAL_DARK),
        "info": (BLUE, HexColor("#EEF5FF"), NAVY2),
        "warn": (GOLD, SOFT_GOLD, GOLD_DARK),
        "danger": (RED, SOFT_RED, RED),
    }
    accent, bg, title_col = colores.get(kind, colores["tip"])
    html = (
        f'<font color="{title_col.hexval()}"><b>{escape(title)}</b></font> '
        f"{text}"
    )
    t = Table(
        [[Paragraph(html, CALLOUT_T)]],
        colWidths=[CONTENT_W],
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), bg),
            ("LINEBEFORE", (0, 0), (0, -1), 3, accent),
            ("BOX", (0, 0), (-1, -1), 0.4, accent),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 9),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]),
    )
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 4)])


def steps(items):
    """Lista de pasos (título, cuerpo opcional)."""
    out = []
    for i, item in enumerate(items, 1):
        if isinstance(item, tuple):
            titulo, cuerpo = item
        else:
            titulo, cuerpo = item, ""
        txt = f"<b>{titulo}</b>" if not cuerpo else f"<b>{titulo}</b><br/>{cuerpo}"
        t = Table(
            [[Paragraph(str(i), STEP_NUM), Paragraph(txt, STEP_T)]],
            colWidths=[24, CONTENT_W - 24],
            style=TableStyle([
                ("BACKGROUND", (0, 0), (0, 0), GOLD),
                ("BACKGROUND", (1, 0), (1, 0), SOFT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOX", (0, 0), (-1, -1), 0.4, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("LEFTPADDING", (0, 0), (0, 0), 2),
                ("RIGHTPADDING", (0, 0), (0, 0), 2),
                ("TOPPADDING", (0, 0), (0, 0), 7),
                ("BOTTOMPADDING", (0, 0), (0, 0), 5),
                ("LEFTPADDING", (1, 0), (1, 0), 8),
                ("RIGHTPADDING", (1, 0), (1, 0), 8),
                ("TOPPADDING", (1, 0), (1, 0), 6),
                ("BOTTOMPADDING", (1, 0), (1, 0), 6),
            ]),
        )
        out.append(KeepTogether([t, Spacer(1, 4)]))
    return out


def tabla(headers, rows, col_widths, small: bool = False, first_bold: bool = False, center_cols=(), title: str | None = None):
    cell_style = TABLE_CELL_SM if small else TABLE_CELL
    head = [Paragraph(h, TABLE_HEAD) for h in headers]
    data = [head]
    for row in rows:
        rendered = []
        for j, cell in enumerate(row):
            if isinstance(cell, Paragraph):
                rendered.append(cell)
            else:
                style = TABLE_CELL_B if (first_bold and j == 0) else cell_style
                rendered.append(Paragraph(str(cell), style))
        data.append(rendered)
    style_cmds = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BOX", (0, 0), (-1, -1), 0.6, BORDER),
        ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4.2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4.2),
    ]
    for i in range(1, len(data)):
        if i % 2 == 0:
            style_cmds.append(("BACKGROUND", (0, i), (-1, i), SOFT))
    for c in center_cols:
        style_cmds.append(("ALIGN", (c, 0), (c, -1), "CENTER"))
    t = Table(data, colWidths=col_widths, repeatRows=1, style=TableStyle(style_cmds))
    parts = []
    if title:
        parts.append(Paragraph(title, H2))
    parts += [Spacer(1, 2), t, Spacer(1, 6)]
    return KeepTogether(parts)


def figura(path: Path, caption: str | None = None, width: float = CONTENT_W * 0.90, max_height: float = 300):
    """Crea una captura limpia (recortada) y la inserta con marco y pie."""
    path = Path(path)
    out = FIGURAS / (path.parent.name + "_" + path.stem + "_clean.png")
    im = PILImage.open(path).convert("RGB")
    if path.name.startswith("captura-") and im.size == (1280, 760):
        im = im.crop((160, 110, 1120, 650))
    elif im.size != (960, 540):
        bg = PILImage.new("RGB", im.size, im.getpixel((0, 0)))
        diff = ImageChops.difference(im, bg)
        bbox = diff.getbbox()
        if bbox:
            pad = 8
            box = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(im.width, bbox[2] + pad), min(im.height, bbox[3] + pad))
            # Evita recortar si el borde ya es contenido real
            if box[2] - box[0] > 400 and box[3] - box[1] > 250:
                im = im.crop(box)
    im.save(out)
    ratio = im.height / im.width
    w = width
    h = w * ratio
    if h > max_height:
        h = max_height
        w = h / ratio
    img = RLImage(str(out), width=w, height=h)
    frame = Table(
        [[img]],
        colWidths=[w + 10],
        hAlign="CENTER",
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), INK),
            ("BOX", (0, 0), (-1, -1), 0.8, HexColor("#38505E")),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]),
    )
    parts = [Spacer(1, 2), frame]
    if caption:
        parts.append(Paragraph(caption, CAPTION))
    else:
        parts.append(Spacer(1, 6))
    return KeepTogether(parts)


def checklist(title: str, items):
    """Caja de verificación sencilla."""
    inner = [Paragraph(f'<font color="{TEAL_DARK.hexval()}"><b>{escape(title)}</b></font>', CALLOUT_T)]
    for item in items:
        inner.append(Paragraph(f'<font name="DejaVu" color="{TEAL_DARK.hexval()}">□</font>  {item}', CALLOUT_T))
    t = Table(
        [[inner]],
        colWidths=[CONTENT_W],
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), SOFT_TEAL),
            ("BOX", (0, 0), (-1, -1), 0.6, TEAL),
            ("LEFTPADDING", (0, 0), (-1, -1), 11),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
        ]),
    )
    return KeepTogether([Spacer(1, 4), t, Spacer(1, 5)])


def small_table_box(title, lines, bg=SOFT, border=BORDER, title_color=NAVY2):
    content = [Paragraph(f'<font color="{title_color.hexval()}"><b>{escape(title)}</b></font>', CALLOUT_T)]
    for line in lines:
        content.append(Paragraph(line, CALLOUT_T))
    t = Table(
        [[content]],
        colWidths=[CONTENT_W],
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), bg),
            ("BOX", (0, 0), (-1, -1), 0.6, border),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]),
    )
    return KeepTogether([Spacer(1, 3), t, Spacer(1, 4)])


# ---------------------------------------------------------------------------
# Plantillas de página
# ---------------------------------------------------------------------------


def fondo_portada(canv: canvas.Canvas, doc):
    canv.saveState()
    canv.setFillColor(INK)
    canv.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
    # formas decorativas
    canv.setFillColor(HexColor("#102534"))
    canv.circle(PAGE_W + 30, PAGE_H - 20, 210, stroke=0, fill=1)
    canv.setFillColor(HexColor("#0E202D"))
    canv.circle(-30, 80, 170, stroke=0, fill=1)
    canv.setStrokeColor(HexColor("#1F3A52"))
    canv.setLineWidth(0.8)
    for y in range(0, int(PAGE_H), 34):
        canv.line(0, y, PAGE_W, y)
    # franja dorada superior
    canv.setFillColor(GOLD)
    canv.rect(0, PAGE_H - 10, PAGE_W, 10, stroke=0, fill=1)
    canv.setFillColor(TEAL)
    canv.rect(0, PAGE_H - 15, PAGE_W * 0.34, 5, stroke=0, fill=1)
    canv.restoreState()


def _header_footer(canv: canvas.Canvas, doc, titulo_corto: str):
    canv.saveState()
    canv.setFillColor(PAPER)
    canv.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)
    # Cabecera
    canv.setFont("Sans-Bold", 7.8)
    canv.setFillColor(NAVY)
    canv.drawString(MARGIN, PAGE_H - 33, "DairyCraft 2.5D")
    canv.setFont("Sans", 7.8)
    canv.setFillColor(MUTED)
    canv.drawString(MARGIN + stringWidth("DairyCraft 2.5D", "Sans-Bold", 7.8) + 5, PAGE_H - 33, f"·  {titulo_corto}")
    canv.setFont("Sans-Bold", 7.6)
    canv.setFillColor(GOLD_DARK)
    canv.drawRightString(PAGE_W - MARGIN, PAGE_H - 33, "Versión Autómatas + Redes de Petri")
    canv.setStrokeColor(GOLD)
    canv.setLineWidth(0.8)
    canv.line(MARGIN, PAGE_H - 41, PAGE_W - MARGIN, PAGE_H - 41)
    # Pie
    canv.setStrokeColor(BORDER)
    canv.setLineWidth(0.5)
    canv.line(MARGIN, 34, PAGE_W - MARGIN, 34)
    canv.setFont("Sans", 7.2)
    canv.setFillColor(MUTED)
    canv.drawString(MARGIN, 23, "Sin cadenas de Markov ni minería de procesos · Solo autómatas y redes de Petri")
    num = canv.getPageNumber()
    canv.setFont("Sans-Bold", 7.6)
    canv.setFillColor(NAVY)
    canv.drawRightString(PAGE_W - MARGIN, 23, f"Página {num}")
    canv.restoreState()


class DairyDoc(BaseDocTemplate):
    def __init__(self, filename, titulo_corto, **kw):
        super().__init__(
            str(filename), pagesize=A4,
            leftMargin=MARGIN, rightMargin=MARGIN,
            topMargin=TOP, bottomMargin=BOTTOM,
            title=kw.pop("title", titulo_corto),
            author="Equipo DairyCraft",
            subject="DairyCraft 2.5D · Versión Autómatas + Redes de Petri",
        )
        self.titulo_corto = titulo_corto
        cover_frame = Frame(44, 42, PAGE_W - 88, PAGE_H - 84, id="cover_frame",
                            leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        content_frame = Frame(MARGIN, BOTTOM, CONTENT_W, PAGE_H - TOP - BOTTOM, id="content_frame",
                              leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates([
            PageTemplate(id="cover", frames=[cover_frame], onPage=fondo_portada),
            PageTemplate(id="content", frames=[content_frame],
                         onPage=lambda c, d: _header_footer(c, d, self.titulo_corto)),
        ])


# ---------------------------------------------------------------------------
# Portada
# ---------------------------------------------------------------------------


def portada(kicker: str, subtitulo: str, descripcion_version: str):
    badge = Table(
        [[
            Paragraph(descripcion_version, COVER_BADGE),
        ], [
            Paragraph("Incluye Red de Petri en vivo (R), autómatas, inspector y vista 3D / 2.5D", COVER_BADGE_SM),
        ]],
        colWidths=[CONTENT_W - 110],
        hAlign="LEFT",
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), HexColor("#12333D")),
            ("BOX", (0, 0), (-1, -1), 0.9, TEAL),
            ("LEFTPADDING", (0, 0), (-1, -1), 12),
            ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ("TOPPADDING", (0, 0), (0, 0), 8),
            ("BOTTOMPADDING", (0, 0), (0, 0), 1),
            ("TOPPADDING", (0, 1), (0, 1), 0),
            ("BOTTOMPADDING", (0, 1), (0, 1), 8),
        ]),
    )
    img_path = FIGURAS / "portada_clean.png"
    im = PILImage.open(NUEVAS / "planta-3d.png").convert("RGB")
    im.save(img_path)
    w = CONTENT_W - 58
    h = w * im.height / im.width
    frame = Table(
        [[RLImage(str(img_path), width=w, height=h)]],
        colWidths=[w + 10],
        hAlign="CENTER",
        style=TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), INK),
            ("BOX", (0, 0), (-1, -1), 1, HexColor("#38505E")),
            ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]),
    )
    story = [
        Spacer(1, 34),
        Paragraph(kicker, COVER_KICKER),
        Spacer(1, 8),
        Paragraph("DairyCraft 2.5D", COVER_TITLE),
        Spacer(1, 5),
        Paragraph(subtitulo, COVER_SUB),
        Spacer(1, 10),
        HRFlowable(width="100%", thickness=1.2, color=GOLD, spaceBefore=0, spaceAfter=14),
        badge,
        Spacer(1, 16),
        frame,
        Spacer(1, 8),
        Paragraph("Vista real del juego: planta 3D, HUD de turno, radar del árbol de cobertura y tokens por lugar.", COVER_SMALL_C),
        Spacer(1, 7),
        Paragraph(f'Disponible en: <link href="{URL_JUEGO}" color="#E8B45C">{URL_JUEGO}</link>', COVER_URL),
        Spacer(1, 22),
        Paragraph("Modelado y Simulación de Sistemas de Eventos Discretos · Fase 1 – Laboratorio 1", COVER_SMALL_C),
        Spacer(1, 3),
        Paragraph("Equipo: Deivid Peñaloza · Paula Mendoza · Fabian Garcia · Daniel Castellanos", COVER_SMALL_C),
        Spacer(1, 2),
        Paragraph("Docente: Ing. Harvey Michael Gamboa Peña", COVER_SMALL_C),
    ]
    return story


# ---------------------------------------------------------------------------
# MANUAL DE USUARIO
# ---------------------------------------------------------------------------


def portada_manual():
    return portada(
        "MANUAL DE USUARIO",
        "Simulador de planta láctea con autómatas y redes de Petri",
        "Versión Autómatas + Redes de Petri",
    )


def story_manual():
    s = []
    s.append(NextPageTemplate("content"))
    s.append(PageBreak())

    # 1. Antes de empezar -----------------------------------------------------
    s += section(1, "Antes de empezar")
    s.append(Paragraph(
        "DairyCraft 2.5D es un juego-simulador de una pequeña planta láctea. Tú eres el "
        "operador: abres válvulas, pasteurizas, enfrías, embotellas y reparas tanques "
        "cuando fallan. Detrás de cada acción hay un <b>autómata</b> y una <b>red de Petri</b>: "
        "el juego es la cara visible del modelo formal.", BODY_J))
    s.append(Paragraph(
        "Tu meta es sencilla: <b>embotellar 6 lotes antes de que terminen los 3 minutos</b> "
        "de simulación y evitar que la planta quede <b>bloqueada</b> (deadlock).", LEAD))

    s.append(Paragraph("¿Qué contiene esta versión?", H2))
    s += bullets([
        "Un <b>autómata de 6 estados</b> por cada tanque (Vacio, Llenando, Pasteurizando, Enfriando, Fallo y Lavado_CIP).",
        "Una <b>consola CIP</b> que valida la receta de limpieza con la expresión regular <font name=\"Mono\">P(SE)+AEZ</font>.",
        "Un <b>supervisor</b> que permite un solo lavado CIP a la vez.",
        "Una <b>red de Petri</b> de 11 lugares y 6 transiciones que mueve leche, vapor, frío, lotes y cupo.",
        "La <b>Red de Petri en vivo</b> (botón <b>Red de Petri</b> o tecla <b>R</b>) para ver lugares, tokens, transiciones habilitadas y el último disparo.",
        "Un <b>radar</b>, un <b>inspector</b> y la <b>Autopsia del turno</b> para ver el árbol de cobertura, las matrices y la prevención del deadlock.",
        "La planta en <b>3D</b> por defecto, con cambio a <b>2.5D</b> con la tecla <b>V</b> o el botón <b>Vista 2D</b>.",
    ])
    s.append(Paragraph(
        "<b>Esta versión no incluye</b> cadenas de Markov ni minería de procesos. "
        "Está centrada únicamente en autómatas y redes de Petri.",
        BODY_SMALL))

    s.append(Paragraph("¿Cómo abro el juego?", H2))
    s.append(small_table_box(
        "Enlace del juego",
        [
            f'<link href="{URL_JUEGO}" color="#1F3A68"><b>{URL_JUEGO}</b></link>',
            "Ábrelo en Chrome, Edge o Firefox actualizados con WebGL. Necesitas conexión a internet "
            "para cargar Phaser 4.2.1 desde su CDN. En celular o tableta, usa la pantalla en horizontal. "
            "Si tu equipo va lento, agrega <font name=\"Mono\">?vista=2d</font> al enlace o pulsa <b>V</b> dentro del juego.",
        ],
        bg=SOFT_TEAL, border=TEAL, title_color=TEAL_DARK,
    ))

    s.append(Paragraph("Primeros pasos en 30 segundos", H2))
    s += steps([
        ("Abre el enlace y pulsa <b>▶ Iniciar turno</b> (o <b>Enter</b>).",
         "Aparece la planta 3D (puedes pasar a 2.5D con <b>V</b> o <b>Vista 2D</b>) y el HUD del turno."),
        ("Haz clic (o toca) un tanque.",
         "Se abre su <b>HUD de máquina</b>: el grafo del autómata, el estado actual iluminado y los botones de eventos."),
        ("Pulsa <b>a · Abrir válvula</b>, espera 2,5 s y pulsa <b>p · Iniciar pasteurización</b>.",
         "Cuando el lote esté en Enfriando durante 6 s, pulsa <b>d · Descargar al cuarto frío</b>."),
        ("Mira cómo la embotelladora suma <b>+12 puntos</b> por lote.",
         "Repite con los otros tanques hasta llegar a <b>Lotes 6/6</b>."),
    ])
    s.append(callout(
        "Antes de jugar:",
        "puedes cambiar la velocidad con los botones <b>1×</b>, <b>2×</b> y <b>4×</b> (o las teclas "
        "<b>1</b>, <b>2</b>, <b>4</b>). La pausa es <b>P</b> o el botón <b>Pausa</b>. "
        "Las reglas del modelo no cambian al acelerar.",
        "warn"))


    # 2. Conoce la pantalla ---------------------------------------------------
    s += section(2, "Conoce la pantalla")
    s.append(Paragraph(
        "Todo lo que necesitas está a la vista. Esta es la pantalla principal durante un turno:", BODY))
    s.append(figura(NUEVAS / "planta-3d.png",
                    "Pantalla principal de DairyCraft 2.5D con la vista 3D. Cada zona tiene una función concreta."))
    s.append(Paragraph("Las seis zonas de la pantalla", H2))
    zonas = [
        ("1. Turno, reloj y Red de Petri (arriba izquierda)", "Tiempo restante, botones <b>Red de Petri</b> y <b>Robots · L</b>."),
        ("2. Puntaje y lotes (arriba centro)", "Tu puntaje, los lotes embotellados, la meta <b>6 lotes</b> y los botones <b>Pausa</b>, velocidad e <b>Inspector</b>."),
        ("3. Radar y controles (arriba derecha)", "Botón de vista 3D/2D, <b>Radio</b>, <b>Gestos</b>, radar del árbol (verde / amarillo / rojo), <b>Cupo</b>, <b>Embot</b> e <b>Hilo Rojo</b>."),
        ("4. Tokens por lugar (abajo izquierda)", "Contadores <font name=\"Mono\">m/k</font> de los 11 lugares de la red de Petri."),
        ("5. Alertas (abajo derecha)", "Los últimos mensajes: fallos, desbordes, bloqueos, logros y acciones."),
        ("6. Planta (centro)", "Los 3 tanques, la caldera de vapor, la bomba de frío, la embotelladora, el cuarto frío, el silo y los robots."),
    ]
    s.append(tabla(["Zona", "Para qué sirve"], zonas, [170, CONTENT_W - 170], small=True))

    controles = [
        ("Iniciar el turno (en el título)", "Botón <b>▶ Iniciar turno</b>", code("Enter")),
        ("Abrir el HUD de un tanque", "Clic o toque en el tanque", "—"),
        ("Activar un evento del tanque", "Botón del HUD (verde, gris o rojo)", "—"),
        ("Ver la <b>Red de Petri en vivo</b>", "Botón <b>Red de Petri</b>", code("R")),
        ("Abrir el inspector de la red", "Botón <b>Inspector</b>", code("I")),
        ("Pausar / reanudar", "Botón <b>Pausa / Seguir</b>", code("P")),
        ("Cambiar velocidad", "Botones <b>1×</b>, <b>2×</b>, <b>4×</b>", f"{code('1')} · {code('2')} · {code('4')}"),
        ("Alternar vista 3D / 2D", "Botón <b>Vista 2D / Vista 3D</b>", code("V")),
        ("Abrir Robots y Radio", "Botones <b>Robots · L</b> y <b>Radio</b>", code("L")),
        ("Activar gestos con cámara", "Botón <b>Gestos</b>", code("G")),
        ("Cerrar un panel", "Botón <b>×</b>", code("Esc")),
        ("Mover / acercar la planta", "Arrastrar el fondo; rueda o pinza", "—"),
        ("Ver fps y tiempo", "—", code("F1")),
        ("Escribir la receta CIP", "Botones de la consola", f"{code('P')} {code('S')} {code('E')} {code('A')} {code('Z')}"),
        ("Validar / borrar en CIP", "Botones <b>Validar</b> / <b>Borrar</b>", f"{code('Enter')} / {code('Backspace')}"),
    ]
    s.append(tabla(["Acción", "Mouse o táctil", "Teclado"], controles, [166, 206, CONTENT_W - 372], small=True, title="Controles"))


    # 3. El viaje de un lote --------------------------------------------------
    s += section(3, "El viaje de un lote")
    s.append(Paragraph(
        "Cada lote recorre siempre el mismo camino. Los botones <b>verdes</b> están disponibles; "
        "si un botón aparece <b>rojo</b>, el HUD te dice exactamente qué recurso falta.", BODY_J))
    ciclo = [
        ("1. Llenar", "Tanque en <b>Vacio</b>: pulsa <b>a · Abrir válvula</b>.", "Pasa a <b>Llenando</b>. Espera <b>2,5 s</b> antes de poder pasteurizar."),
        ("2. Pasteurizar", "En <b>Llenando</b>: pulsa <b>p · Iniciar pasteurización</b>.", "Necesita leche, tanque libre, vapor y cupo. Dura <b>8 s</b>."),
        ("3. Enfriar", "No pulsas nada: el evento <b>f</b> ocurre solo al terminar la pasteurización.", "Pasa a <b>Enfriando</b>; el vapor vuelve a la caldera y el frío queda retenido. Espera <b>6 s</b>."),
        ("4. Descargar", "En <b>Enfriando</b>: pulsa <b>d · Descargar al cuarto frío</b>.", "El lote entra a <b>Cuarto_frio</b> (máximo 4). Se liberan el frío y el tanque."),
        ("5. Embotellar", "Automático: la embotelladora toma 1 lote del cuarto frío cada 4 s si está <b>ON</b>.", "Suma <b>+12 puntos</b> y 1 lote a <b>Botellas</b>. Devuelve el cupo."),
    ]
    s.append(tabla(["Etapa", "Qué haces", "Qué ocurre en el modelo"], ciclo,
                   [82, 190, CONTENT_W - 272], small=False, first_bold=True))
    s.append(callout(
        "Truco de aprendizaje:",
        "si un botón está rojo, pásale el mouse por encima o míralo en el HUD: "
        "verás la razón (por ejemplo, «Vapor 0/1» o «Cuarto_frio 4/4»). "
        "Cada intento bloqueado cuesta −15 puntos, así que primero lee y después pulsa.",
        "tip"))
    s.append(figura(NUEVAS / "hud-automata.png",
                    "HUD de máquina en estado Enfriando: el estado actual se ilumina en el autómata y el botón d está verde cuando ya se puede descargar."))
    s.append(small_table_box(
        "La embotelladora y la vista 3D / 2.5D",
        [
            "El botón <b>Embot: ON / OFF</b> está arriba a la derecha. Para <b>arrancarla</b> de nuevo "
            "necesita un token de <b>Vapor_disp</b>. Si no hay vapor, el intento se bloquea y cuesta −15 puntos.",
            "La planta usa <b>3D</b> por defecto. Pulsa <b>V</b> o el botón <b>Vista 2D</b> para cambiar a la vista isométrica 2.5D; "
            "también puedes abrir el enlace con <font name=\"Mono\">?vista=2d</font>.",
        ],
        bg=SOFT, border=BORDER,
    ))


    # 4. Recursos y tokens ----------------------------------------------------
    s += section(4, "Recursos, tokens y capacidades")
    s.append(Paragraph(
        "La red de Petri usa <b>tokens</b> (fichas) para representar recursos y lotes. En el panel "
        "«Tokens por lugar» verás <font name=\"Mono\">m/k</font>: <b>m</b> es la cantidad actual y "
        "<b>k</b> la capacidad máxima. Si <b>m = k</b> en un lugar de capacidad estricta, ya no cabe nada más.", BODY_J))
    lugares = [
        ("Leche_cruda", "Silo de leche cruda", "6/10", "Llega 1 token cada 15 s. Si supera 10 hay desborde: <b>−10 pts</b> por token extra."),
        ("Tanque_libre", "Tanques disponibles", "3/3", "Se ocupa al pasteurizar y se libera al descargar el lote."),
        ("Vapor_disp", "Caldera de vapor", "1/1", "Lo comparten pasteurizar y arrancar la embotelladora: hay <b>conflicto</b>."),
        ("Frio_disp", "Bomba de frío", "1/1", "Se retiene mientras un lote está en enfriamiento."),
        ("Lote_past", "Lotes en pasteurización", "0/3", "Cada lote en Pasteurizando ocupa un lugar aquí."),
        ("Lote_enfr", "Lotes en enfriamiento", "0/3", "Cada lote en Enfriando ocupa un lugar aquí."),
        ("Cuarto_frio", "Almacenamiento frío", "0/4", "Capacidad <b>estricta</b>: si está 4/4, no se puede descargar otro lote."),
        ("Emb_lista", "Embotelladora en marcha", "1/1", "Produce 1 lote cada 4 s si hay lotes en el cuarto frío."),
        ("Emb_parada", "Embotelladora detenida", "0/1", "Para arrancarla se necesita vapor disponible."),
        ("Botellas", "Lotes embotellados", "0/999", "Salida del sistema. Cada lote suma +12 puntos."),
        ("Cupo_frio", "Monitor de prevención", "4/4", "Con <b>Cupo: ON</b>, limita el circuito a 4 lotes y evita el deadlock."),
    ]
    s.append(tabla(["Lugar", "Qué representa", "Inicio", "Regla"], lugares,
                   [77, 112, 42, CONTENT_W - 231], small=True, first_bold=True, center_cols=(2,)))
    s.append(callout(
        "Capacidad estricta y desborde:",
        "en <b>Cuarto_frio</b> nunca cabe un quinto lote. En <b>Leche_cruda</b> sí se puede pasar de 10, "
        "pero cada token extra cuesta 10 puntos y aparece una alerta de desborde.",
        "warn"))
    s.append(tabla(
        ["Color", "Significado", "Qué debes hacer"],
        [
            ("<b>Verde</b>", "El evento está habilitado: el autómata lo permite y la red tiene los tokens necesarios.", "Puedes pulsarlo."),
            ("<b>Rojo</b>", "El modelo no lo permite en este momento (falta un recurso, el tanque está lleno o el supervisor lo bloquea).", "Lee la razón en el HUD y espera o resuelve lo que falta."),
            ("<b>Gris</b>", "Es un evento no controlable (por ejemplo <font name=\"Mono\">f</font> o <font name=\"Mono\">x</font>): ocurre solo por reloj o por el modelo.", "Observa; no se pulsa."),
        ],
        [48, 300, CONTENT_W - 348], small=True, title="¿Qué significan los tres estados de un botón?",
    ))
    s.append(small_table_box(
        "Un detalle del silo",
        [
            "La leche llega automáticamente cada 15 s. Al inicio hay 6/10 tokens. Si dejas muchos tanques "
            "sin pasteurizar, el silo se llena, se desborda y pierdes puntos. Producir a buen ritmo también cuida el silo.",
        ],
        bg=SOFT_TEAL, border=TEAL, title_color=TEAL_DARK,
    ))


    # 5. Fallos y reparación CIP ---------------------------------------------
    s += section(5, "Fallos y reparación CIP")
    s.append(Paragraph(
        "Un tanque solo puede fallar mientras está <b>Llenando</b>. Cuando falla pasa a <b>Fallo</b> "
        "y no vuelve a estar disponible hasta completar un <b>lavado CIP</b>.", BODY_J))
    s.append(Paragraph("¿Cómo ocurre un fallo?", H2))
    s += bullets([
        "<b>Automático:</b> cada 18 s, con 30 % de probabilidad, un tanque que esté en Llenando falla por contaminación (<font name=\"Mono\">x</font>).",
        "<b>Manual:</b> con el tanque en Llenando, pulsa el botón naranja <b>t · Forzar pérdida de temperatura</b>. El tanque va a Fallo y pierdes 25 puntos.",
    ])
    s.append(Paragraph("Reparar un tanque paso a paso", H2))
    s += steps([
        ("Abre el tanque en <b>Fallo</b> y pulsa <b>i · Iniciar lavado CIP</b>.",
         "Se abre la consola CIP. El tanque pasa al estado <b>Lavado_CIP</b>."),
        ("Escribe la receta con los botones o con el teclado: <b>P</b>, <b>S</b>, <b>E</b>, <b>A</b>, <b>Z</b>.",
         "El DFA avanza desde <font name=\"Mono\">q0</font>. Si escribes un símbolo fuera de lugar, la consola muestra el error y lo que espera; el primer intento del tanque no se pierde."),
        ("Cuando veas <b>DFA: q6 ✓</b> (en verde), pulsa <b>Validar</b> o <b>Enter</b>.",
         "El tanque vuelve a <b>Vacio</b>. Ganas <b>+20 puntos</b> si fue al primer intento (+10 si hubo intentos previos) y desbloqueas el logro <b>CIP perfecto</b>."),
        ("Si la palabra no es válida, corrige y vuelve a intentar.",
         "Cada validación inválida cuesta <b>−8 puntos</b> y el tanque sigue en Lavado_CIP. El botón <b>Ayuda</b> muestra la expresión regular y cuesta −5 puntos."),
    ])
    s.append(tabla(
        ["Palabra", "¿Válida?", "Explicación sencilla"],
        [
            (f"{code('P S E S E A E Z')}", "<b>Sí</b>", "P, dos rondas de S+E, A, E y Z. Es la receta completa."),
            (f"{code('P S E A E Z')}", "<b>Sí</b>", "P, una ronda de S+E, A, E y Z."),
            (f"{code('P S E A Z')}", "<b>No</b>", "Después de A falta una E antes de Z."),
            (f"{code('P S A E Z')}", "<b>No</b>", "Después de S falta una E antes de A."),
        ],
        [135, 55, CONTENT_W - 190], small=True, center_cols=(1,), title="Recetas que debes conocer",
    ))
    s.append(small_table_box(
        "Significado de las letras",
        [
            f"{code('P')} preenjuague · {code('S')} soda cáustica · {code('E')} enjuague · {code('A')} ácido · {code('Z')} sanitizar",
            f"Lenguaje de reparación: {code('L = P(SE)+AEZ')} · en el juego se escribe sin espacios: {code('PSESEAEZ')}.",
        ],
        bg=SOFT_GOLD, border=GOLD, title_color=GOLD_DARK,
    ))
    s.append(figura(NUEVAS / "cip-error.png",
                    "Consola CIP: tras escribir P S E A Z el DFA se queda en q4 y avisa «Esperado: E»."))
    s.append(small_table_box(
        "Supervisor: un solo CIP a la vez",
        [
            "Si un tanque ya está en <b>Lavado_CIP</b>, el botón <b>i · Iniciar lavado CIP</b> de otro tanque "
            "aparece rojo con la razón «Circuito CIP ocupado…». Si insistes, el intento se bloquea y cuesta −15 puntos. "
            "Termina primero la reparación en curso.",
        ],
        bg=SOFT_RED, border=RED, title_color=RED,
    ))


    # 6. Deadlock ------------------------------------------------------------
    s += section(6, "Deadlock: cómo provocarlo y cómo evitarlo")
    s.append(Paragraph(
        "Un <b>deadlock</b> (interbloqueo) es un atasco total: ninguna transición de la red puede "
        "dispararse. En esta planta ocurre cuando el cuarto frío está lleno, la embotelladora está "
        "detenida y hay lotes esperando recursos que nunca se liberan.", BODY_J))
    s.append(Paragraph("Provocarlo a propósito (con Cupo: OFF)", H2))
    s.append(Paragraph(
        "Es una práctica muy útil para entender el modelo. No pasa nada si pierdes el turno: "
        "aprenderás a reconocer el estado de interbloqueo.", BODY_SMALL))
    s += steps([
        ("Comprueba que el botón de arriba a la derecha diga <b>Cupo: OFF</b>.",
         "Si dice ON, pulsa el botón para desactivar la prevención."),
        ("Detén la embotelladora.",
         "Pulsa el botón <b>Embot: ON</b> (o haz clic en la embotelladora). El botón cambia a <b>Embot: OFF</b> en rojo."),
        ("Llena el cuarto frío con <b>4 lotes</b>.",
         "Produce y descarga lotes hasta que el panel muestre <b>Cuarto_frio 4/4</b>. Como la embotelladora está detenida, ninguno sale."),
        ("Deja un lote en <b>Pasteurizando</b> y otro en <b>Enfriando</b>.",
         "El de Pasteurizando no puede terminar porque falta frío; el de Enfriando no puede descargarse porque el cuarto está lleno. Tampoco hay vapor para arrancar la embotelladora."),
        ("Observa el radar: pasa de <b>VERDE</b> a <b>AMARILLO</b> y luego a <b>ROJO</b>.",
         "Aparece la pantalla <b>GAME OVER POR INTERBLOQUEO</b> con el marcado muerto y la secuencia de disparos."),
    ])
    s.append(figura(NUEVAS / "deadlock.png",
                    "Pantalla de game over por interbloqueo: marcado muerto, secuencia y explicación de la prevención."))
    s.append(Paragraph("Evitarlo con el monitor Cupo_frio", H2))
    s += bullets([
        "Activa <b>Cupo: ON</b> antes de llenar el cuarto frío. El lugar <font name=\"Mono\">Cupo_frio</font> empieza en 4 y se consume al iniciar cada pasteurización; se devuelve al embotellar.",
        "El invariante <font name=\"Mono\">Cupo_frio + Lote_past + Lote_enfr + Cuarto_frio = 4</font> impide que el circuito supere 4 lotes y hace inalcanzable el deadlock.",
        "Números para recordar: <b>con monitor: 146 marcados alcanzables y 0 deadlocks; sin monitor: 160 marcados y 1 deadlock</b>.",
    ])
    s.append(figura(NUEVAS / "cupo-on.png",
                    "Con Cupo: ON el radar permanece en VERDE y se desbloquea el logro Guardián del frío.", max_height=300))
    s.append(tabla(
        ["Color", "Qué significa", "Qué hacer"],
        [
            ("<b>VERDE</b>", "No hay ningún deadlock alcanzable en los próximos 3 disparos.", "Puedes seguir produciendo con tranquilidad."),
            ("<b>AMARILLO</b>", "Existe al menos un deadlock alcanzable en ≤ 3 disparos.", "Activa <b>Cupo: ON</b> o cambia el orden de tus acciones. Si activas Cupo en amarillo, ganas +30 puntos y el logro Deadlock evitado."),
            ("<b>ROJO</b>", "El marcado actual ya no habilita ninguna transición: es un deadlock.", "El turno termina; pulsa <b>Reintentar desde el último verde</b> o <b>Jugar otro turno</b>."),
        ],
        [58, 220, CONTENT_W - 278], small=True, title="El radar del árbol de cobertura",
    ))


    # 7. Inspector y red de Petri --------------------------------------------
    s += section(7, "Red de Petri en vivo e inspector")
    s.append(Paragraph(
        "La red de Petri describe cómo se mueven los recursos. Tiene <b>11 lugares</b> (los tokens que "
        "acabas de ver) y <b>6 transiciones</b>. Cada transición consume tokens de sus lugares de entrada "
        "(<b>Pre</b>) y produce tokens en los de salida (<b>Post</b>). La diferencia es la matriz <b>A = Post − Pre</b>.", BODY_J))
    s.append(Paragraph("Ver la red de Petri en vivo", H2))
    s.append(Paragraph(
        "Durante el turno, pulsa el botón <b>Red de Petri</b> (arriba a la izquierda) o la tecla <b>R</b>. "
        "La red se superpone a la planta sin detener la simulación: verás los lugares como círculos con "
        "<b>tokens/capacidad</b>, las transiciones <b>verdes</b> si están habilitadas, el <b>último disparo</b> "
        "resaltado en dorado y los contadores de habilitadas y <b>Cupo_frio</b>. Toca una transición para "
        "consultar por qué está habilitada o bloqueada; tocarla no la dispara. Cierra con <b>R</b>, <b>Esc</b> o <b>×</b>.", BODY))
    s.append(figura(NUEVAS / "red-petri.png",
                    "Red de Petri en vivo durante el turno: lugares con tokens/capacidad, transiciones habilitadas y último disparo."))
    s.append(tabla(
        ["Transición", "Consume", "Produce", "En el juego"],
        [
            (f"{code('t_iniciar_past')}", "Leche + Tanque + Vapor + Cupo", "Lote_past", "Botón p (iniciar pasteurización): AND-join."),
            (f"{code('t_fin_past')}", "Lote_past + Frio", "Lote_enfr + Vapor", "Automático a los 8 s de pasteurizar."),
            (f"{code('t_fin_enfr')}", "Lote_enfr", "Cuarto_frio + Frio + Tanque", "Botón d (descargar al cuarto frío)."),
            (f"{code('t_embotellar')}", "Cuarto_frio + Emb_lista", "Botellas + Emb_lista + Cupo", "Automático cada 4 s si la embotelladora está ON."),
            (f"{code('t_parar_emb')}", "Emb_lista", "Emb_parada", "Botón Embot: ON/OFF para detenerla."),
            (f"{code('t_arrancar_emb')}", "Emb_parada + Vapor", "Emb_lista + Vapor", "Botón Embot: ON/OFF para arrancarla (necesita vapor)."),
        ],
        [82, 125, 128, CONTENT_W - 335], small=True,
    ))
    s.append(Paragraph("Abrir el inspector", H2))
    s.append(Paragraph(
        "Pulsa <b>I</b> o el botón <b>Inspector</b>. La simulación se pausa y se abre una ventana con dos pestañas:", BODY))
    s += bullets([
        "<b>Matriz:</b> elige <b>Pre</b>, <b>Post</b> o <b>A = Post − Pre</b> para ver las matrices de 6 × 11. Debajo aparece el <b>M actual</b>, el <b>último disparo</b> (vector <font name=\"Mono\">u</font>) y la ecuación <font name=\"Mono\">M_k = M_(k−1) + A^T · u_k</font>.",
        "<b>Probar disparo:</b> elige una transición y el inspector calcula el marcado resultante sin aplicarlo. Si no está habilitada, te dice qué lugar falta.",
        "<b>Árbol:</b> muestra un árbol de cobertura de 4 niveles desde el marcado actual, con los marcados muertos en rojo y el total de marcados alcanzables desde M0 (146 con Cupo ON, 160 con Cupo OFF).",
    ])
    s.append(figura(NUEVAS / "inspector.png",
                    "Inspector de la red de Petri: matrices, marcado actual, último disparo y prueba de transiciones."))
    s.append(figura(NUEVAS / "inspector-arbol.png",
                    "Pestaña Árbol: explora los marcados alcanzables desde el marcado actual y señala los muertos.", max_height=260))
    s.append(small_table_box(
        "Más herramientas de Petri",
        [
            "<b>Mesa de Tokens</b> (botón en la pantalla de título): laboratorio con una red independiente para mover fichas, "
            "probar disparos y resolver tres retos (liberar vapor, hacer espacio en el cuarto frío y cerrar la espera circular).",
            "<b>Autopsia del turno</b> (en Resultados): rebobina la línea de tiempo, compara la planta con la red y prueba una rama "
            "alternativa de hasta tres disparos con el botón <b>¿Y si…?</b>.",
        ],
        bg=SOFT_TEAL, border=TEAL, title_color=TEAL_DARK,
    ))
    s.append(callout(
        "Para tu exposición:",
        "el juego nunca cambia los tokens «a mano»: cada acción del jugador dispara una transición y "
        "luego actualiza el autómata del tanque. Esa es la conexión entre la red de Petri y los autómatas.",
        "info"))


    # 8. Puntaje, logros y final ---------------------------------------------
    s += section(8, "Puntaje, logros y pantalla final")
    s.append(tabla(
        ["Acción", "Puntos"],
        [
            ("Embotellar un lote", "<b>+12</b>"),
            ("CIP válido al primer intento", "<b>+20</b>"),
            ("CIP válido después de un intento fallido", "<b>+10</b>"),
            ("CIP inválido", "<b>−8</b>"),
            ("Pedir ayuda de la expresión regular", "<b>−5</b>"),
            ("Desborde del silo (por token extra)", "<b>−10</b>"),
            ("Intento bloqueado", "<b>−15</b>"),
            ("Fallo de máquina (contaminación o pérdida de temperatura)", "<b>−25</b>"),
            ("Logro desbloqueado", "<b>+15</b>"),
            ("Deadlock evitado (activar Cupo con radar amarillo)", "<b>+30</b>"),
            ("Game over por deadlock", "<b>−100</b>"),
        ],
        [CONTENT_W - 80, 80], small=False, center_cols=(1,), title="Puntaje",
    ))
    logros = [
        ("Primer lote", "Embotella tu primer lote."),
        ("Línea completa", "Ten los 3 tanques en Llenando, Pasteurizando y Enfriando a la vez."),
        ("CIP perfecto", "Valida una reparación CIP al primer intento."),
        ("Guardián del frío", "Activa Cupo_frio antes de llenar el cuarto frío."),
        ("Sin derrames", "Termina el turno sin desbordar el silo."),
        ("Deadlock evitado", "Activa la prevención cuando el radar está amarillo."),
    ]
    s.append(tabla(["Logro", "Cómo se consigue"], logros, [150, CONTENT_W - 150], small=True, first_bold=True, title="Logros"))
    s.append(Paragraph("¿Cómo termina el turno?", H2))
    s += bullets([
        "<b>Victoria:</b> termina el tiempo (03:00) con <b>6 o más lotes</b> embotellados y sin deadlock.",
        "<b>Turno sin victoria:</b> el tiempo llega a 00:00 con menos de 6 lotes.",
        "<b>Derrota por deadlock:</b> el marcado actual no habilita ninguna transición; se aplica −100 y se muestra la pantalla de game over.",
    ])
    s.append(Paragraph(
        "En la pantalla final verás el puntaje, los lotes, fallos, reparaciones, bloqueos, desbordes, "
        "deadlocks evitados, tiempo de simulación, logros y (si perdiste por interbloqueo) el marcado "
        "muerto con la secuencia de disparos. Desde allí puedes jugar otro turno, abrir la <b>Autopsia del turno</b>, "
        "ver la <b>Red de Petri</b>, volver al título o <b>reintentar desde el verde</b> tras un deadlock.", BODY_J))
    s.append(figura(NUEVAS / "resultados.png",
                    "Pantalla de resultados: resume el turno, los logros y permite abrir la Autopsia o la red de Petri."))


    # 9. Preguntas frecuentes y glosario -------------------------------------
    s += section(9, "Preguntas frecuentes y glosario")
    s.append(Paragraph("Si algo no sale, empieza por aquí", H2))
    faq = [
        ("<b>¿Por qué el botón p está rojo?</b>", "Porque el lote aún no terminó los 2,5 s de llenado, o falta algún recurso (leche, tanque, vapor o cupo). El texto del HUD indica qué falta."),
        ("<b>¿Por qué no puedo descargar el lote?</b>", "Puede que falten los 6 s de enfriamiento o que <b>Cuarto_frio</b> esté en 4/4. Si está lleno, espera a que la embotelladora saque un lote o enciéndela si está detenida."),
        ("<b>¿Por qué no arranca la embotelladora?</b>", "Para arrancarla se necesita un token de <b>Vapor_disp</b>. Si todo el vapor está siendo usado por una pasteurización, espera o termina ese proceso."),
        ("<b>¿Por qué el botón de CIP está rojo en otro tanque?</b>", "El supervisor solo permite un lavado CIP a la vez. Termina el CIP que ya está en curso."),
        ("<b>La consola dice «Esperado: E» y no entiendo.</b>", "La receta debe respetar <font name=\"Mono\">P(SE)+AEZ</font>. Después de A siempre va una E y luego Z. Prueba con <font name=\"Mono\">P S E A E Z</font>."),
        ("<b>¿Por qué pierdo puntos sin tocar nada?</b>", "Puede ser un fallo automático (−25), un desborde del silo (−10 por token extra) o un intento bloqueado (−15). Revisa el panel de alertas."),
        ("<b>¿Dónde veo la red de Petri?</b>", "Pulsa el botón <b>Red de Petri</b> (arriba a la izquierda) o la tecla <b>R</b> durante el turno. Para ver matrices y árbol, pulsa <b>I</b> o <b>Inspector</b>."),
        ("<b>¿Cómo cambio entre 3D y 2.5D?</b>", "Pulsa <b>V</b> o el botón <b>Vista 2D / Vista 3D</b>. También puedes abrir el juego con <font name=\"Mono\">?vista=2d</font>."),
        ("<b>El juego no carga o va lento.</b>", "Comprueba la conexión a internet: Phaser 4.2.1 se carga desde un CDN. Usa un navegador actualizado con WebGL y, si hace falta, cambia a la vista 2.5D con V."),
        ("<b>¿Cómo uso el juego en el celular?</b>", "Abre el enlace en pantalla horizontal. Tocar equivale a hacer clic; los mismos botones del HUD funcionan en táctil."),
    ]
    for q, a in faq:
        s.append(Paragraph(q, H3))
        s.append(Paragraph(a, BODY_SMALL))

    glos = [
        ("Autómata", "Modelo de estados y eventos. Cada tanque tiene 6 estados y 8 eventos; el estado actual se ilumina en el HUD."),
        ("Evento", "Acción o suceso que cambia el estado (por ejemplo, <font name=\"Mono\">a</font> abrir válvula o <font name=\"Mono\">p</font> iniciar pasteurización)."),
        ("Red de Petri", "Modelo de recursos y procesos formado por lugares, tokens y transiciones."),
        ("Token", "Ficha que representa un recurso, un lote o un cupo."),
        ("Marcado", "Cantidad de tokens en cada lugar en un momento dado."),
        ("Deadlock", "Estado en el que ninguna transición puede dispararse: la planta queda atascada."),
        ("Invariante", "Propiedad que siempre se cumple; por ejemplo, con Cupo activo el circuito nunca supera 4 lotes."),
        ("DFA", "Autómata finito determinista que valida la receta CIP letra por letra."),
    ]
    s.append(tabla(["Término", "Explicación en palabras sencillas"], [(f"<b>{k}</b>", v) for k, v in glos],
                   [86, CONTENT_W - 86], small=True, title="Glosario mínimo"))
    s.append(callout(
        "Recuerda:",
        "si quieres volver a la versión publicada de esta entrega, abre "
        f'<link href="{URL_JUEGO}" color="#1F3A68"><b>{URL_JUEGO}</b></link>. '
        "Esta versión corresponde a la entrega con autómatas y redes de Petri, sin cadenas de Markov ni minería de procesos.",
        "warn"))
    return s


# ---------------------------------------------------------------------------
# TUTORIAL PASO A PASO
# ---------------------------------------------------------------------------


def portada_tutorial():
    return portada(
        "TUTORIAL PASO A PASO",
        "Aprende jugando: de tu primer lote al deadlock",
        "Versión Autómatas + Redes de Petri",
    )


def story_tutorial():
    s = []
    s.append(NextPageTemplate("content"))
    s.append(PageBreak())

    # Presentación -----------------------------------------------------------
    s += section(1, "Cómo usar este tutorial")
    s.append(Paragraph(
        "Este tutorial te lleva de la mano. No necesitas saber teoría de autómatas ni de redes de "
        "Petri para empezar: primero juegas, después entiendes por qué funciona. Dedícale entre "
        "<b>15 y 20 minutos</b> y habrás completado las cuatro prácticas y el reto final.", LEAD))
    s.append(Paragraph("Lo que necesitas", H2))
    s += bullets([
        f'Un navegador actualizado (Chrome, Edge o Firefox) y conexión a internet. Abre <link href="{URL_JUEGO}" color="#1F3A68"><b>{URL_JUEGO}</b></link>.',
        "Pantalla horizontal si juegas desde celular o tableta.",
        "Este tutorial abierto al lado (o impreso) para seguir los pasos.",
    ])
    s.append(tabla(
        ["Práctica", "Qué vas a lograr", "Tiempo"],
        [
            ("<b>1. Tu primer lote</b>", "Llenar, pasteurizar, enfriar, descargar y embotellar un lote.", "5 min"),
            ("<b>2. Reparación CIP</b>", "Forzar un fallo, repararlo con la receta correcta y probar el supervisor.", "5 min"),
            ("<b>3. Deadlock</b>", "Provocar el interbloqueo, entenderlo y prevenirlo con Cupo: ON.", "7 min"),
            ("<b>4. Red de Petri</b>", "Ver la red en vivo, sus matrices, el árbol y la autopsia del turno.", "4 min"),
            ("<b>5. Reto final</b>", "Completar un turno con 6 lotes en 3 minutos.", "3 min"),
        ],
        [122, CONTENT_W - 187, 65], small=True, title="Plan de prácticas",
    ))
    s.append(small_table_box(
        "Vista 3D o 2.5D",
        [
            "La planta se ve en 3D por defecto. Pulsa <b>V</b> o el botón <b>Vista 2D</b> para cambiar a la vista isométrica 2.5D; "
            "la red de Petri, el inspector y el HUD funcionan igual en ambas vistas.",
        ],
        bg=SOFT_GOLD, border=GOLD, title_color=GOLD_DARK,
    ))
    s.append(callout(
        "Regla de oro:",
        "si un botón está rojo, no lo pulses a ciegas. Pasa el mouse por encima o mira el texto "
        "debajo del autómata: el juego te dice qué falta. Cada intento bloqueado cuesta −15 puntos.",
        "tip"))
    s.append(small_table_box(
        "Al terminar podrás explicar…",
        [
            "• Qué es un estado, un evento y una transición de un autómata.",
            "• Por qué la receta CIP válida es <font name=\"Mono\">PSESEAEZ</font> y no <font name=\"Mono\">PSAEZ</font>.",
            "• Qué es un token, una transición habilitada y un deadlock en una red de Petri.",
            "• Cómo leer la Red de Petri en vivo (R) y el inspector (I).",
            "• Cómo el monitor <font name=\"Mono\">Cupo_frio</font> evita el interbloqueo.",
        ],
        bg=SOFT, border=BORDER,
    ))
    s.append(tabla(
        ["Acción", "Cómo se hace"],
        [
            ("Iniciar el turno", "Botón <b>▶ Iniciar turno</b> o tecla <b>Enter</b> en el título."),
            ("Abrir el HUD de un tanque", "Clic o toque en el tanque."),
            ("Ver la Red de Petri en vivo", "Botón <b>Red de Petri</b> o tecla <b>R</b>."),
            ("Abrir el inspector", "Botón <b>Inspector</b> o tecla <b>I</b>."),
            ("Pausar / reanudar", "Botón <b>Pausa / Seguir</b> o tecla <b>P</b>."),
            ("Cambiar velocidad", "Botones <b>1× / 2× / 4×</b> o teclas <b>1</b>, <b>2</b>, <b>4</b>."),
            ("Alternar vista 3D / 2D", "Botón <b>Vista 2D / Vista 3D</b> o tecla <b>V</b>."),
            ("Cerrar un panel", "Botón <b>×</b> o tecla <b>Esc</b>."),
            ("Mover / acercar la planta", "Arrastrar el fondo; rueda del mouse o pinza."),
        ],
        [150, CONTENT_W - 150], small=True, first_bold=True, title="Controles básicos",
    ))
    s.append(small_table_box(
        "Antes de empezar: mira la pantalla",
        [
            "En la página siguiente verás una captura real del juego. Arriba está el turno, el puntaje, la Red de Petri y el radar; "
            "abajo, los tokens por lugar y las alertas; al centro, la planta con los 3 tanques, la caldera, la bomba de frío, "
            "la embotelladora y el cuarto frío.",
        ],
        bg=SOFT, border=BORDER,
    ))


    # Práctica 1 -------------------------------------------------------------
    s += section(2, "Práctica 1 · Tu primer lote")
    s.append(Paragraph(
        "<b>Objetivo:</b> producir tu primer lote de leche pasteurizada y embotellada. "
        "Al terminar deberías ver <b>Lotes 1/6</b> y un aviso de <b>+12</b> puntos.", BODY))
    s.append(figura(NUEVAS / "planta-3d.png",
                    "Pantalla principal al iniciar un turno. Arriba: turno, puntaje, Red de Petri y radar; abajo: tokens y alertas.",
                    width=CONTENT_W * 0.78, max_height=235))
    s += steps([
        ("Abre el juego y pulsa <b>▶ Iniciar turno</b>.",
         "El reloj empieza en 03:00. Si quieres ir más rápido, pulsa <b>2×</b> o <b>4×</b> arriba; para aprender, empieza en <b>1×</b>."),
        ("Haz clic en el <b>Tanque 1</b>.",
         "Se abre el panel derecho con el autómata del tanque. El estado <b>Vacio</b> está iluminado en verde."),
        ("Pulsa el botón verde <b>a · Abrir válvula</b>.",
         "El tanque pasa a <b>Llenando</b>. Espera <b>2,5 s</b> mientras se llena."),
        ("Cuando aparezca habilitado, pulsa <b>p · Iniciar pasteurización</b>.",
         "Se consumen leche, un tanque libre y vapor. El tanque pasa a <b>Pasteurizando</b> durante <b>8 s</b>."),
        ("Espera sin pulsar nada.",
         "A los 8 s el evento automático <b>f</b> pasa el tanque a <b>Enfriando</b>. El vapor vuelve a la caldera, pero el frío queda retenido."),
        ("Espera <b>6 s</b> y pulsa <b>d · Descargar al cuarto frío</b>.",
         "El lote pasa al <b>Cuarto_frio</b>. El tanque vuelve a <b>Vacio</b> y el frío se libera."),
        ("Espera hasta 4 s y mira el marcador.",
         "La embotelladora toma el lote del cuarto frío: <b>Botellas</b> sube a 1, ganas <b>+12 puntos</b> y se desbloquea el logro <b>Primer lote</b>."),
    ])
    s.append(figura(NUEVAS / "hud-automata.png",
                    "El HUD del tanque en estado Enfriando: el estado actual se ilumina y el botón d se habilita tras 6 s."))
    s.append(checklist("¿Lo lograste?", [
        "El contador superior dice <b>Lotes 1/6</b>.",
        "En «Tokens por lugar» aparece <b>Botellas 1/999</b>.",
        "Aparece el aviso <b>Logro: Primer lote</b> y el marcador sube 12 puntos.",
    ]))
    s.append(callout(
        "Observa mientras juegas:",
        "el tanque cambia de estado solo cuando su autómata lo permite. El botón <b>p</b> no se "
        "habilita hasta que pasan los 2,5 s de llenado; <b>d</b> no se habilita hasta que pasan los 6 s "
        "de enfriamiento. Eso es el autómata trabajando en tiempo real.",
        "info"))


    # Práctica 2 -------------------------------------------------------------
    s += section(3, "Práctica 2 · Reparación CIP")
    s.append(Paragraph(
        "<b>Objetivo:</b> provocar un fallo en un tanque, repararlo con la consola CIP y comprobar "
        "que el supervisor impide dos lavados a la vez.", BODY))
    s += steps([
        ("Abre un tanque que esté en <b>Vacio</b> y pulsa <b>a · Abrir válvula</b>.",
         "El tanque queda en <b>Llenando</b>. No esperes a que termine."),
        ("Pulsa el botón naranja <b>t · Forzar pérdida de temperatura</b>.",
         "El tanque pasa a <b>Fallo</b> y pierdes 25 puntos. Es la forma manual de provocar el fallo."),
        ("Pulsa el botón verde <b>i · Iniciar lavado CIP</b>.",
         "Se abre la <b>CONSOLA CIP</b> en la parte inferior del HUD. El DFA empieza en <font name=\"Mono\">q0</font>."),
        ("Escribe la receta <b>P S E A Z</b> para ver el error a propósito.",
         "Al llegar a <b>Z</b>, la consola muestra «Desde q4 no hay transición con Z. Esperado: E.» y el DFA se queda en <font name=\"Mono\">q4</font>."),
        ("Corrige escribiendo <b>E</b> y luego <b>Z</b> (o pulsa Borrar y escribe la receta completa).",
         "Cuando el DFA muestre <b>DFA: q6 ✓</b> en verde, pulsa <b>Validar</b> o <b>Enter</b>."),
        ("Comprueba el resultado.",
         "El tanque vuelve a <b>Vacio</b>, ganas <b>+20 puntos</b> (primer intento) y el logro <b>CIP perfecto</b>."),
    ])
    s.append(figura(NUEVAS / "cip-error.png",
                    "La consola CIP en el momento del error: el DFA está en q4 y espera E; todavía no has validado la palabra."))
    s.append(Paragraph("La receta, explicada en una línea", H2))
    s.append(small_table_box(
        "L = P(SE)+AEZ",
        [
            f"{code('P')} preenjuague → una o más veces {code('S')} soda + {code('E')} enjuague → {code('A')} ácido → {code('E')} enjuague → {code('Z')} sanitizar.",
            f"Válidas: {code('P S E A E Z')} y {code('P S E S E A E Z')}. Inválida: {code('P S E A Z')} (falta la E después de A).",
        ],
        bg=SOFT_GOLD, border=GOLD, title_color=GOLD_DARK,
    ))
    s.append(Paragraph("Extra: prueba el supervisor", H2))
    s.append(Paragraph(
        "Con un tanque en <b>Lavado_CIP</b> (sin validar todavía la receta), abre otro tanque que "
        "esté en <b>Fallo</b> e intenta pulsar <b>i · Iniciar lavado CIP</b>. El botón estará rojo y "
        "el HUD dirá que el circuito CIP está ocupado por el otro tanque. El supervisor solo permite "
        "un CIP a la vez. Si insistes, pierdes 15 puntos; si esperas, no pierdes nada.", BODY))
    s.append(checklist("¿Lo lograste?", [
        "Viste el mensaje «Esperado: E» al escribir P S E A Z.",
        "Completaste el DFA hasta q6 ✓ y validaste la palabra.",
        "El tanque volvió a Vacio y el logro CIP perfecto apareció.",
        "Comprobaste que no se puede iniciar un segundo CIP al mismo tiempo.",
    ]))


    # Práctica 3 -------------------------------------------------------------
    s += section(4, "Práctica 3 · Provocar y prevenir el deadlock")
    s.append(Paragraph(
        "<b>Objetivo:</b> entender qué es un deadlock viéndolo ocurrir y comprobar que el monitor "
        "<b>Cupo_frio</b> lo hace imposible. Esta práctica puede terminar en game over: es parte del ejercicio.", BODY))
    s.append(Paragraph("Parte A · Provocarlo (Cupo: OFF)", H2))
    s += steps([
        ("Comprueba que el botón diga <b>Cupo: OFF</b> y pulsa <b>Embot: ON</b> para detener la embotelladora.",
         "El botón cambia a <b>Embot: OFF</b> en rojo. La embotelladora ya no saca lotes del cuarto frío."),
        ("Produce y descarga lotes hasta llenar el cuarto frío: <b>Cuarto_frio 4/4</b>.",
         "Usa los tanques con calma; con la embotelladora detenida los lotes se acumulan."),
        ("Deja un lote en <b>Pasteurizando</b> y otro en <b>Enfriando</b>.",
         "El de Pasteurizando espera frío; el de Enfriando espera un hueco en el cuarto frío. La embotelladora está detenida y no hay vapor para arrancarla."),
        ("Mira el radar mientras ocurre.",
         "Pasa de <b>VERDE</b> a <b>AMARILLO</b> (hay un deadlock a ≤3 disparos) y finalmente a <b>ROJO</b>."),
        ("Cuando aparezca <b>GAME OVER POR INTERBLOQUEO</b>, lee la pantalla.",
         "Verás el marcado muerto, la secuencia de disparos y el recordatorio del invariante de prevención."),
    ])
    s.append(figura(NUEVAS / "deadlock.png",
                    "Game over por interbloqueo: el marcado actual no habilita ninguna transición, con el marcado muerto y la secuencia.", max_height=235))

    s.append(Paragraph("Parte B · Prevenirlo (Cupo: ON)", H2))
    s += steps([
        ("Si estás en game over, pulsa <b>Reintentar desde el último verde</b> o <b>Jugar otro turno</b>.",
         "Vuelves a un estado seguro del turno o empiezas de nuevo."),
        ("Activa <b>Cupo: ON</b> antes de llenar el cuarto frío.",
         "El botón se pone verde y el lugar <font name=\"Mono\">Cupo_frio</font> empieza a trabajar."),
        ("Repite la producción y observa el cuarto frío y el radar.",
         "Aunque el cuarto frío llegue a 4/4, el monitor limita el circuito a 4 lotes: el deadlock ya no es alcanzable y el radar permanece en <b>VERDE</b>."),
    ])
    s.append(figura(NUEVAS / "cupo-on.png",
                    "Con Cupo: ON, el radar permanece en VERDE y el monitor reserva los 4 cupos del circuito.", max_height=240))
    s.append(small_table_box(
        "La idea en una frase",
        [
            "Cada lote que entra al circuito (desde que inicia la pasteurización hasta que se embotella) "
            "gasta un cupo. Como solo hay 4 cupos, nunca puede haber 4 lotes en el cuarto frío más otros "
            "2 esperando recursos: el deadlock necesita 6 lotes en el circuito y es inalcanzable.",
            "Invariante: <font name=\"Mono\">Cupo_frio + Lote_past + Lote_enfr + Cuarto_frio = 4</font>.",
        ],
        bg=SOFT_TEAL, border=TEAL, title_color=TEAL_DARK,
    ))
    s.append(checklist("¿Lo lograste?", [
        "Viste el radar pasar a AMARILLO y luego a ROJO.",
        "Llegaste al game over por interbloqueo con Cupo: OFF.",
        "Con Cupo: ON el radar se mantuvo VERDE con el cuarto frío lleno.",
        "Puedes explicar el invariante de 4 cupos con tus propias palabras.",
    ]))


    # Práctica 4 -------------------------------------------------------------
    s += section(5, "Práctica 4 · Explora la red de Petri")
    s.append(Paragraph(
        "<b>Objetivo:</b> ver la red de Petri en vivo, abrir el inspector y relacionar lo que ves en "
        "pantalla con el modelo. No necesitas memorizar matrices: solo entender qué mirar.", BODY))
    s += steps([
        ("Durante un turno, pulsa el botón <b>Red de Petri</b> (arriba a la izquierda) o la tecla <b>R</b>.",
         "La red se superpone a la planta sin detener el turno. Cada círculo es un lugar con sus tokens/capacidad; las casillas verdes son transiciones habilitadas y el borde dorado marca el último disparo."),
        ("Lee los indicadores de la parte superior.",
         "Verás «Marcado en vivo», cuántas transiciones están habilitadas (por ejemplo 2/6) y si <b>Cupo_frio</b> está ON u OFF."),
        ("Toca o haz clic en una transición.",
         "La barra inferior explica si está habilitada por el marcado o qué lugar le falta. Tocar la transición no la dispara."),
        ("Cierra con <b>R</b>, <b>Esc</b> o <b>×</b> y continúa el turno.",
         "La planta sigue exactamente en el mismo punto."),
        ("Pulsa <b>I</b> o el botón <b>Inspector</b>.",
         "La simulación se pausa y se abre el inspector. En la pestaña <b>Matriz</b>, recorre <b>Pre</b>, <b>Post</b> y <b>A = Post − Pre</b>; cada fila es una transición y cada columna un lugar."),
        ("Busca <b>M actual</b>, el <b>último disparo</b> y prueba <b>Probar disparo</b>.",
         "M muestra los tokens como m/k; el último disparo es el vector u. Probar disparo calcula el marcado resultante sin cambiar el juego."),
        ("Cambia a la pestaña <b>Árbol</b> y luego cierra con <b>Esc</b>.",
         "Verás los marcados alcanzables desde el estado actual y los muertos en rojo; arriba se indica el total desde M0 (146 con Cupo ON, 160 con Cupo OFF)."),
    ])
    s.append(figura(NUEVAS / "red-petri.png",
                    "Red de Petri en vivo: lugares con tokens/capacidad, transiciones verdes habilitadas y último disparo en dorado.", max_height=250))
    s.append(figura(NUEVAS / "inspector.png",
                    "Inspector, pestaña Matriz: Pre, Post, A, M actual, último disparo y prueba de transiciones.", max_height=240))
    s.append(figura(NUEVAS / "inspector-arbol.png",
                    "Inspector, pestaña Árbol: marcados alcanzables y marcados muertos en rojo.", max_height=250))
    s.append(small_table_box(
        "Dos laboratorios extra",
        [
            "<b>Mesa de Tokens</b> (botón en el título): mueve fichas, consulta Pre/Post y prueba transiciones en una red independiente.",
            "<b>Autopsia del turno</b> (en Resultados): rebobina la línea de tiempo, mira la planta o la red y prueba una rama de hasta tres disparos con <b>¿Y si…?</b>",
        ],
        bg=SOFT_TEAL, border=TEAL, title_color=TEAL_DARK,
    ))
    s.append(tabla(
        ["Concepto", "En el juego", "En el inspector"],
        [
            ("Lugar", "Cada recurso: leche, vapor, frío, tanque, cuarto frío…", "Cada columna de la matriz y cada token de M actual."),
            ("Transición", "Cada acción que mueve recursos (pasteurizar, descargar, embotellar…)", "Cada fila de Pre/Post y cada botón de Probar disparo."),
            ("Token", "Las fichas que ves en la planta y en la Red de Petri.", "Los números de M actual (m/k)."),
            ("Habilitada", "Botón verde o transición verde: el modelo permite la acción.", "Aparece en «Habilitadas» y se puede probar sin error."),
            ("Deadlock", "La planta se queda atascada.", "Marcado muerto en rojo en el Árbol; radar rojo."),
        ],
        [66, 220, CONTENT_W - 286], small=True, title="Para fijar ideas",
    ))
    s.append(checklist("¿Lo lograste?", [
        "Abriste la Red de Petri en vivo con el botón o con R y leíste una transición.",
        "Identificaste una transición y sus lugares de entrada y salida en el inspector.",
        "Probaste un disparo sin aplicarlo y leíste el marcado resultante.",
        "Encontraste la diferencia entre 146 marcados (Cupo ON) y 160 (Cupo OFF).",
    ]))


    # Reto final -------------------------------------------------------------
    s += section(6, "Reto final · Turno completo")
    s.append(Paragraph(
        "<b>Objetivo:</b> embotellar <b>6 lotes</b> antes de que el reloj marque 00:00, sin deadlock. "
        "Ya conoces todas las piezas; ahora se trata de organizar tu producción.", BODY))
    s.append(Paragraph("Estrategia recomendada", H2))
    s += steps([
        ("Empieza activando <b>Cupo: ON</b>.",
         "Así el deadlock es imposible desde el primer segundo. No pierdas puntos por intentos bloqueados."),
        ("Mantén la embotelladora en <b>ON</b>.",
         "Cada 4 s saca un lote del cuarto frío y suma +12 puntos. Si la detienes, acuérdate de que para arrancarla necesitas vapor."),
        ("Trabaja con los 3 tanques en cadena.",
         "Mientras un tanque se pasteuriza (8 s), abre y llena otro; mientras uno se enfría (6 s), descarga y vuelve a llenar. El logro <b>Línea completa</b> premia tener los tres en etapas distintas."),
        ("Descarga en cuanto puedas, pero mira el cuarto frío.",
         "Si el cuarto está lleno (4/4), espera a que la embotelladora saque un lote antes de intentar descargar: evitas −15 puntos."),
        ("Repara los fallos de inmediato.",
         "Si un tanque falla, no lo abandones: es un tanque menos. Escribe la receta correcta y valida al primer intento para ganar +20."),
        ("Si ya te sientes cómodo, sube a <b>2×</b> o <b>4×</b>.",
         "La velocidad solo acelera el reloj; las reglas y los puntos son los mismos."),
    ])
    s.append(tabla(
        ["Si haces esto…", "Qué pasa", "Cómo evitarlo"],
        [
            ("Pulsar <b>p</b> antes de 2,5 s de llenado", "Intento bloqueado: −15", "Mira que el botón esté verde."),
            ("Intentar descargar antes de 6 s de enfriamiento", "Intento bloqueado: −15", "Espera a que <b>d</b> se habilite."),
            ("Dejar que el silo pase de 10/10", "Desborde: −10 por token extra", "Pasteuriza con regularidad; no dejes los tanques parados."),
            ("Insistir en un segundo CIP", "Intento bloqueado: −15", "Termina el CIP que ya está en curso."),
            ("Arrancar la embotelladora sin vapor", "Intento bloqueado: −15", "Espera a que termine la pasteurización o usa otro orden."),
            ("Provocar el deadlock", "−100 y fin del turno", "Mantén <b>Cupo: ON</b>."),
        ],
        [185, 135, CONTENT_W - 320], small=True, title="Errores comunes que te restan puntos",
    ))
    s.append(small_table_box(
        "Tu marcador ideal",
        [
            "6 lotes embotellados = 72 puntos base. Añade 30 por cada logro (hasta 6 logros) y las "
            "reparaciones CIP perfectas (+20 cada una). Si terminas sin desbordes y con Cupo activo, "
            "también te llevas los logros <b>Sin derrames</b> y <b>Guardián del frío</b>.",
        ],
        bg=SOFT_GOLD, border=GOLD, title_color=GOLD_DARK,
    ))
    s.append(checklist("¿Ganaste el reto?", [
        "Terminaste el turno con <b>Lotes 6/6</b> o más.",
        "El radar terminó en VERDE y no hubo deadlock.",
        "Revisaste la pantalla de resultados y tus logros.",
    ]))


    # Explica lo que aprendiste ----------------------------------------------
    s += section(7, "Explica lo que aprendiste")
    s.append(Paragraph(
        "Esta parte te sirve para la sustentación o para comprobar que entendiste el modelo. "
        "Puedes responder con tus propias palabras; lo importante es relacionar cada idea con algo que viste en el juego.", BODY))
    s.append(Paragraph("El autómata del tanque", H2))
    s.append(Paragraph(
        "Cada tanque es un autómata finito determinista con <b>6 estados</b> y <b>8 eventos</b>. "
        "Su estado inicial y de aceptación es <b>Vacio</b>. Los eventos controlables los provocas tú "
        "(<font name=\"Mono\">a</font>, <font name=\"Mono\">p</font>, <font name=\"Mono\">d</font>, "
        "<font name=\"Mono\">i</font>); los no controlables ocurren por el reloj o por el modelo "
        "(<font name=\"Mono\">f</font>, <font name=\"Mono\">x</font>, <font name=\"Mono\">t</font>, <font name=\"Mono\">c</font>).", BODY_J))
    s.append(tabla(
        ["Estado", "Qué significa", "Eventos que puede recibir"],
        [
            ("<b>Vacio</b>", "Tanque disponible.", f"{code('a')} → Llenando"),
            ("<b>Llenando</b>", "Entrando leche; dura 2,5 s.", f"{code('p')} → Pasteurizando · {code('x')} / {code('t')} → Fallo"),
            ("<b>Pasteurizando</b>", "Pasteurización; dura 8 s.", f"{code('f')} automático → Enfriando"),
            ("<b>Enfriando</b>", "Enfriamiento; dura 6 s.", f"{code('d')} → Vacio"),
            ("<b>Fallo</b>", "Tanque averiado; requiere CIP.", f"{code('i')} → Lavado_CIP"),
            ("<b>Lavado_CIP</b>", "Esperando receta CIP válida.", f"{code('c')} (CIP_ok) → Vacio"),
        ],
        [86, 180, CONTENT_W - 266], small=True,
    ))
    s.append(Paragraph("La red de Petri y el deadlock", H2))
    s += bullets([
        "La red tiene <b>11 lugares</b> y <b>6 transiciones</b>. Una transición se habilita si hay tokens suficientes en sus lugares de entrada y no se supera la capacidad de los de salida.",
        "La ecuación de estado es <font name=\"Mono\">M_k = M_(k−1) + A^T · u_k</font>, donde <b>A = Post − Pre</b> y <b>u_k</b> marca la transición disparada.",
        "<b>t_iniciar_past</b> es un AND-join: necesita leche, tanque libre, vapor y cupo al mismo tiempo. <b>Vapor_disp</b> es un recurso compartido (conflicto) entre pasteurizar y arrancar la embotelladora.",
        "El deadlock aparece cuando el cuarto frío está lleno (4/4), la embotelladora está detenida y hay lotes esperando frío y hueco. El monitor <b>Cupo_frio</b> lo evita con el invariante <font name=\"Mono\">Cupo_frio + Lote_past + Lote_enfr + Cuarto_frio = 4</font>.",
    ])
    s.append(Paragraph("Preguntas para autoevaluarte", H2))
    preguntas = [
        ("¿Por qué el botón <b>p</b> no está disponible nada más abrir la válvula?",
         "Porque el autómata está en Llenando y el llenado dura 2,5 s; además la red debe tener leche, tanque, vapor y cupo."),
        ("¿Por qué <font name=\"Mono\">P S E A Z</font> no es una palabra válida?",
         "Porque el lenguaje es <font name=\"Mono\">P(SE)+AEZ</font>: después de A siempre viene E antes de Z. El DFA se queda en q4 esperando E."),
        ("¿Qué diferencia hay entre un evento controlable y uno no controlable?",
         "El controlable lo decides tú desde el HUD (a, p, d, i). El no controlable ocurre solo: f al terminar la pasteurización, x o t cuando hay un fallo, c al validar el CIP."),
        ("¿Qué significa que una transición esté habilitada?",
         "Que hay tokens suficientes en sus lugares de entrada y las capacidades de salida no se superan. En el juego se refleja en un botón verde."),
        ("¿Por qué con Cupo ON el radar nunca llega a rojo?",
         "Porque el monitor limita a 4 los lotes del circuito; el marcado muerto necesitaría 6 lotes y por eso es inalcanzable."),
        ("¿Cuántos marcados alcanzables hay con y sin monitor?",
         "Con monitor: 146 marcados y 0 deadlocks. Sin monitor: 160 marcados y 1 deadlock."),
        ("¿Qué hace el supervisor CIP?",
         "Impide que dos tanques estén en Lavado_CIP al mismo tiempo: permite un solo circuito CIP activo."),
        ("¿Cómo se calcula el marcado siguiente?",
         "Con la ecuación de estado: M_k = M_(k−1) + A^T · u_k. El inspector muestra las matrices y la cuenta numérica."),
    ]
    for i, (q, a) in enumerate(preguntas, 1):
        s.append(Paragraph(f"<b>{i}.</b> {q}", H3))
        s.append(Paragraph(f"<b>Respuesta breve:</b> {a}", BODY_SMALL))
    s.append(callout(
        "¡Listo!",
        "Completaste el tutorial. Vuelve al juego y prueba el reto final sin mirar la guía. "
        "Recuerda que esta versión corresponde a la entrega con autómatas y redes de Petri, "
        f'sin cadenas de Markov ni minería de procesos: <link href="{URL_JUEGO}" color="#1F3A68"><b>{URL_JUEGO}</b></link>.',
        "tip"))
    return s


# ---------------------------------------------------------------------------
# Construcción
# ---------------------------------------------------------------------------


def construir_manual():
    out = SALIDA / "Manual_Usuario_DairyCraft_Automatas_Petri.pdf"
    story = portada_manual() + story_manual()
    doc = DairyDoc(out, "Manual de usuario", title="Manual de usuario · DairyCraft 2.5D")
    doc.build(story)
    return out


def construir_tutorial():
    out = SALIDA / "Tutorial_DairyCraft_Automatas_Petri.pdf"
    story = portada_tutorial() + story_tutorial()
    doc = DairyDoc(out, "Tutorial paso a paso", title="Tutorial paso a paso · DairyCraft 2.5D")
    doc.build(story)
    return out


if __name__ == "__main__":
    manual = construir_manual()
    tutorial = construir_tutorial()
    print(manual)
    print(tutorial)
