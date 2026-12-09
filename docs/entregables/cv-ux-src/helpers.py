from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ORANGE = "FF931E"
DARK = RGBColor(0x22, 0x22, 0x22)
GREY = RGBColor(0x55, 0x55, 0x55)
FONT = "Calibri"

def border(p, color, sz=8, space=1):
    pPr = p._p.get_or_add_pPr()
    b = OxmlElement('w:pBdr')
    bot = OxmlElement('w:bottom')
    for k, v in (('w:val', 'single'), ('w:sz', str(sz)), ('w:space', str(space)), ('w:color', color)):
        bot.set(qn(k), v)
    b.append(bot); pPr.append(b)

def fmt(p, before=0, after=0, line=1.0):
    pf = p.paragraph_format
    pf.space_before = Pt(before); pf.space_after = Pt(after); pf.line_spacing = line

def run(p, text, size=10, bold=False, italic=False, color=DARK):
    r = p.add_run(text); r.font.size = Pt(size); r.bold = bold; r.italic = italic
    r.font.color.rgb = color; r.font.name = FONT
    return r

def new_doc():
    d = Document()
    s = d.sections[0]
    s.page_height = Cm(27.94); s.page_width = Cm(21.59)
    s.top_margin = s.bottom_margin = Cm(1.6); s.left_margin = s.right_margin = Cm(1.9)
    st = d.styles['Normal']; st.font.name = FONT; st.font.size = Pt(10)
    st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
    for name in ('Heading 1', 'Heading 2'):
        h = d.styles[name]; h.font.name = FONT
        rpr = h.element.get_or_add_rPr(); rf = rpr.find(qn('w:rFonts'))
        if rf is None: rf = OxmlElement('w:rFonts'); rpr.append(rf)
        for a in ('w:ascii', 'w:hAnsi', 'w:eastAsia', 'w:cs'): rf.set(qn(a), FONT)
        for a in ('w:asciiTheme', 'w:hAnsiTheme', 'w:eastAsiaTheme', 'w:cstheme'):
            if rf.get(qn(a)) is not None: del rf.attrib[qn(a)]
    d.core_properties.author = "Rodrigo Gaete Gaona"
    return d

def add_hyperlink(p, text, url, size=9.5, color="555555"):
    from docx.opc.constants import RELATIONSHIP_TYPE as RT
    r_id = p.part.relate_to(url, RT.HYPERLINK, is_external=True)
    h = OxmlElement('w:hyperlink'); h.set(qn('r:id'), r_id)
    r = OxmlElement('w:r'); rPr = OxmlElement('w:rPr')
    f = OxmlElement('w:rFonts')
    for a in ('w:ascii', 'w:hAnsi', 'w:eastAsia', 'w:cs'): f.set(qn(a), FONT)
    rPr.append(f)
    c = OxmlElement('w:color'); c.set(qn('w:val'), color); rPr.append(c)
    u = OxmlElement('w:u'); u.set(qn('w:val'), 'single'); rPr.append(u)
    sz = OxmlElement('w:sz'); sz.set(qn('w:val'), str(int(size * 2))); rPr.append(sz)
    r.append(rPr); t = OxmlElement('w:t'); t.text = text; t.set(qn('xml:space'), 'preserve'); r.append(t)
    h.append(r); p._p.append(h)

def header(d, headline, title):
    d.core_properties.title = title
    p = d.add_paragraph(style='Heading 1'); fmt(p, 0, 0)
    run(p, "Rodrigo Gaete Gaona", 20, True)
    p = d.add_paragraph(); fmt(p, 1, 2); run(p, headline, 11.5, False, color=GREY)
    p = d.add_paragraph(); fmt(p, 0, 1)
    run(p, "Recoleta, Santiago · gaete.gaona@gmail.com · linkedin.com/in/rodrigo-gaete-ux · ", 9.5, color=GREY)
    add_hyperlink(p, "ro.vientonorte.io", "https://ro.vientonorte.io/", 9.5)
    p = d.add_paragraph(); fmt(p, 0, 6)
    run(p, "Currently: UX Manager at Viento Norte (since Mar 2019) · AI Trainer at micro1 (since Jul 2026)", 9.5, True, color=DARK)
    border(p, ORANGE, 12, 4)

def section(d, text):
    p = d.add_paragraph(style='Heading 2'); fmt(p, 7, 3)
    run(p, text.upper(), 10.5, True, color=DARK)
    border(p, "BBBBBB", 4, 1)

def para(d, text, size=10, after=2):
    p = d.add_paragraph(); fmt(p, 0, after, 1.05); run(p, text, size)
    return p

def entry(d, org, role=None, dates=None, bullets=()):
    p = d.add_paragraph(); fmt(p, 4, 1); p.paragraph_format.keep_with_next = True
    run(p, org, 10.5, True)
    if role: run(p, " · " + role, 10.5)
    if dates: run(p, "  |  " + dates, 9.5, color=GREY)
    for b in bullets: bullet(d, b)

def bullet(d, text):
    p = d.add_paragraph(style='List Bullet'); fmt(p, 0, 1, 1.03)
    p.paragraph_format.left_indent = Cm(0.55); p.paragraph_format.first_line_indent = Cm(-0.35)
    if isinstance(text, tuple):
        run(p, text[0], 9.8, True); run(p, text[1], 9.8)
    else:
        run(p, text, 9.8)

def skills(d, rows):
    for k, v in rows:
        p = d.add_paragraph(); fmt(p, 0, 2, 1.05); run(p, k + ": ", 9.8, True); run(p, v, 9.8)


