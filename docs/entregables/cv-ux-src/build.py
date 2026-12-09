import sys, copy
from docx.shared import Pt, Cm
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
import helpers as H
from content import ES, EN

def set_lang(d, lang):
    # idioma por defecto del documento y de cada run (LibreOffice lo usa para /Lang del PDF)
    styles = d.styles.element
    dd = styles.find(qn('w:docDefaults'))
    rpr = dd.find(qn('w:rPrDefault')).find(qn('w:rPr'))
    for l in rpr.findall(qn('w:lang')): rpr.remove(l)
    e = OxmlElement('w:lang'); e.set(qn('w:val'), lang); e.set(qn('w:eastAsia'), lang); e.set(qn('w:bidi'), 'ar-SA'); rpr.append(e)
    for r in d.element.body.iter(qn('w:r')):
        rp = r.find(qn('w:rPr'))
        if rp is None:
            rp = OxmlElement('w:rPr'); r.insert(0, rp)
        for l in rp.findall(qn('w:lang')): rp.remove(l)
        e = OxmlElement('w:lang'); e.set(qn('w:val'), lang); rp.append(e)
    d.core_properties.language = lang

def link(p, text, url, size=9.5):
    H.add_hyperlink(p, text, url, size)

def build(c, ats=False):
    d = H.new_doc()
    d.core_properties.title = c['title']; d.core_properties.subject = c['subject']; d.core_properties.keywords = c['keywords']
    p = d.add_paragraph(style='Heading 1'); H.fmt(p, 0, 0); H.run(p, "Rodrigo Gaete Gaona", 20, True)
    p = d.add_paragraph(); H.fmt(p, 1, 2); H.run(p, c['headline'], 11.5, False, color=H.GREY)
    p = d.add_paragraph(); H.fmt(p, 0, 1)
    H.run(p, c['place'] + " · ", 9.5, color=H.GREY)
    link(p, "gaete.gaona@gmail.com", "mailto:gaete.gaona@gmail.com"); H.run(p, " · ", 9.5, color=H.GREY)
    link(p, "linkedin.com/in/rodrigo-gaete-ux", "https://www.linkedin.com/in/rodrigo-gaete-ux/"); H.run(p, " · ", 9.5, color=H.GREY)
    link(p, "ro.vientonorte.io", "https://ro.vientonorte.io/")
    p = d.add_paragraph(); H.fmt(p, 0, 6); H.run(p, c['current'], 9.5, True); H.border(p, H.ORANGE, 12, 4)
    for name, items in c['sections']:
        p = d.add_paragraph(style='Heading 2'); H.fmt(p, 6, 2)
        r = H.run(p, name, 10.5, True); r.font.all_caps = True
        H.border(p, "BBBBBB", 4, 1)
        for it in items:
            k = it[0]
            if k == 'para':
                H.para(d, it[1])
            elif k == 'results':
                for b in it[1]: H.bullet(d, b)
            elif k == 'kv':
                H.skills(d, it[1])
            elif k == 'entry':
                _, org, role, dates, bullets = it
                p = d.add_paragraph(); H.fmt(p, 4, 1); p.paragraph_format.keep_with_next = True
                first, second = (role, org) if (ats and role) else (org, role)
                H.run(p, first, 10.5, True)
                if second: H.run(p, " · " + second, 10.5)
                if dates: H.run(p, "  |  " + dates, 9.5, color=H.GREY)
                for i, b in enumerate(bullets):
                    H.bullet(d, b)
                    if i < min(2, len(bullets) - 1): d.paragraphs[-1].paragraph_format.keep_with_next = True
            elif k == 'line':
                _, title, det, dates = it
                p = d.add_paragraph(); H.fmt(p, 0, 2, 1.05)
                H.run(p, title, 9.8, True)
                if det: H.run(p, " · " + det, 9.8)
                if dates: H.run(p, "  |  " + dates, 9.5, color=H.GREY)
    import datetime as _dt
    _fixed = _dt.datetime(2026, 12, 9, 12, 0, 0)
    d.core_properties.created = _fixed; d.core_properties.modified = _fixed
    set_lang(d, c['lang'])
    return d

if __name__ == '__main__':
    out = sys.argv[1]
    import os; os.makedirs(out, exist_ok=True)
    for c in (ES, EN):
        build(c).save(f"{out}/CV_UX_Product_{c['tag']}.docx")
        build(c, ats=True).save(f"{out}/CV_UX_Product_{c['tag']}_ATS.docx")
