"""Builds the HCRS final presentation on the team's UPES synopsis template.

Keeps the template's title and thank-you slides, its master (UPES logo + border) and its Times New Roman style,
and replaces the synopsis content with the final-review deck. Numbers come from the live API dumps in ../work.
Usage: python build_ppt.py <template.pptx> <out.pptx>
"""
import copy
import json
import sys
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / 'work'
SHOTS = ROOT / 'work' / 'shots_jpg'
EV = json.loads((WORK / 'evaluation.json').read_text(encoding='utf8'))
SUM = json.loads((WORK / 'summary.json').read_text(encoding='utf8'))

FONT = 'Times New Roman'
INK = RGBColor(0x19, 0x19, 0x19)
MUTED = RGBColor(0x55, 0x5B, 0x63)
BLUE = RGBColor(0x1A, 0x6F, 0xC4)        # readable text blue
SKY = RGBColor(0x46, 0xB0, 0xFA)         # the template's border blue
CARD = RGBColor(0xF1, 0xF7, 0xFD)
CARD_LINE = RGBColor(0xC9, 0xE3, 0xF8)
FRAME = RGBColor(0xD0, 0xD7, 0xDE)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
RED, ORANGE, GREEN = RGBColor(0xC5, 0x22, 0x1F), RGBColor(0xC2, 0x5E, 0x00), RGBColor(0x1E, 0x7E, 0x34)
PURPLE, TEAL = RGBColor(0x8E, 0x3C, 0xB8), RGBColor(0x00, 0x7C, 0x91)
SOFT = {RED: 'FDECEA', ORANGE: 'FFF1E0', GREEN: 'E8F5EC', PURPLE: 'F5ECFA', TEAL: 'E3F4F7', BLUE: 'EAF3FC'}

prs = Presentation(sys.argv[1])
LAYOUT = prs.slide_layouts[1]          # "Title and Content": master border + UPES logo, no placeholders


# ---------- helpers ----------
def rgb(hex_):
    return RGBColor.from_string(hex_)


def set_font(run, size, bold=False, color=INK, italic=False):
    f = run.font
    f.name, f.size, f.bold, f.italic = FONT, Pt(size), bold, italic
    f.color.rgb = color
    rpr = run._r.get_or_add_rPr()
    for tag in ('a:cs', 'a:ea'):
        el = rpr.find(qn(tag))
        if el is None:
            el = etree.SubElement(rpr, qn(tag))
        el.set('typeface', FONT)


def bullet(p, char='•', indent=0.28, level=0):
    pPr = p._p.get_or_add_pPr()
    pPr.set('marL', str(int(Inches(indent * (level + 1)))))
    pPr.set('indent', str(-int(Inches(indent))))
    for t in ('a:buNone', 'a:buChar', 'a:buAutoNum', 'a:buFont', 'a:buClr'):
        for el in pPr.findall(qn(t)):
            pPr.remove(el)
    clr = etree.SubElement(pPr, qn('a:buClr'))
    etree.SubElement(clr, qn('a:srgbClr')).set('val', '1A6FC4')
    etree.SubElement(pPr, qn('a:buFont')).set('typeface', 'Arial')
    etree.SubElement(pPr, qn('a:buChar')).set('char', char)


def text(slide, x, y, w, h, paras, size=18, color=INK, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP,
         space=6, name=None, margin=0.05, line=None):
    """paras: list of items. Item = str | dict(t=str|list[runs], b, i, c, s, bullet, align, after).
    A run = (text, {b, i, c, s})."""
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        tb.name = name
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    for side in ('left', 'right', 'top', 'bottom'):
        setattr(tf, f'margin_{side}', Inches(margin))
    first = True
    for item in paras:
        if isinstance(item, str):
            item = {'t': item}
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.alignment = item.get('align', align)
        p.space_after = Pt(item.get('after', space))
        if line:
            p.line_spacing = line
        runs = item['t'] if isinstance(item['t'], list) else [(item['t'], {})]
        for rt, ro in runs:
            r = p.add_run()
            r.text = rt
            set_font(r, ro.get('s', item.get('s', size)), ro.get('b', item.get('b', False)),
                     ro.get('c', item.get('c', color)), ro.get('i', item.get('i', False)))
        if item.get('bullet'):
            bullet(p, item['bullet'] if isinstance(item['bullet'], str) else '•', level=item.get('level', 0))
    return tb


def box(slide, x, y, w, h, fill=CARD, line=CARD_LINE, radius=0.08, shape=MSO_SHAPE.ROUNDED_RECTANGLE, name=None, lw=0.75):
    s = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        s.name = name
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        s.adjustments[0] = min(0.5, radius / min(w, h))
    if fill is None:
        s.fill.background()
    else:
        s.fill.solid()
        s.fill.fore_color.rgb = fill
    if line is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = line
        s.line.width = Pt(lw)
    s.shadow.inherit = False
    s.text_frame.text = ''
    return s


def circle_num(slide, x, y, d, label, fill=BLUE, size=14):
    c = box(slide, x, y, d, d, fill=fill, line=None, shape=MSO_SHAPE.OVAL)
    tf = c.text_frame
    for side in ('left', 'right', 'top', 'bottom'):
        setattr(tf, f'margin_{side}', 0)
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    set_font(r, size, True, WHITE)
    return c


def arrow(slide, x1, y1, x2, y2, color=MUTED, w=1.5):
    c = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = color
    c.line.width = Pt(w)
    ln = c.line._get_or_add_ln()
    tail = etree.SubElement(ln, qn('a:tailEnd'))
    tail.set('type', 'triangle')
    tail.set('w', 'med')
    tail.set('len', 'med')
    return c


def picture(slide, path, x, y, w=None, h=None, crop=None, caption=None, name=None):
    from PIL import Image
    im = Image.open(path)
    iw, ih = im.size
    l, t, r, b = crop or (0, 0, 0, 0)          # fractions to crop
    vis_w, vis_h = iw * (1 - l - r), ih * (1 - t - b)
    if w and not h:
        h = w * vis_h / vis_w
    elif h and not w:
        w = h * vis_w / vis_h
    pic = slide.shapes.add_picture(str(path), Inches(x), Inches(y), Inches(w), Inches(h))
    pic.crop_left, pic.crop_top, pic.crop_right, pic.crop_bottom = l, t, r, b
    pic.line.color.rgb = FRAME
    pic.line.width = Pt(0.75)
    if name:
        pic.name = name
    if caption:
        text(slide, x, y + h + 0.06, w, 0.32, [{'t': caption, 'i': True}], size=12, color=MUTED, margin=0)
    return pic, w, h


def new_slide(title, notes=None):
    s = prs.slides.add_slide(LAYOUT)
    text(s, 0.36, 0.30, 10.6, 0.75, [{'t': title, 'b': True}], size=32, name='Title', margin=0.05)
    if notes:
        s.notes_slide.notes_text_frame.text = notes
    return s


def stat(slide, x, y, w, value, label, color=BLUE, h=1.25, vsize=34):
    box(slide, x, y, w, h)
    text(slide, x + 0.15, y + 0.12, w - 0.3, 0.62, [{'t': value, 'b': True, 'c': color}], size=vsize, margin=0)
    text(slide, x + 0.15, y + h - 0.5, w - 0.3, 0.42, [label], size=13, color=MUTED, margin=0)


def style_chart(chart, size=12):
    chart.font.name = FONT
    chart.font.size = Pt(size)
    chart.font.color.rgb = INK


# ---------- remove synopsis content slides (keep 1 = title, 12 = thank you) ----------
sld_ids = prs.slides._sldIdLst
ids = list(sld_ids)
for el in ids[1:11]:
    rid = el.get(qn('r:id'))
    prs.part.drop_rel(rid)
    sld_ids.remove(el)
thank_you = list(sld_ids)[1]
from pptx.opc.packuri import PackURI
prs.slides[1].part.partname = PackURI('/ppt/slides/slide2.xml')   # free slide12.xml for new slides

# ---------- title slide tweaks ----------
title_slide = prs.slides[0]
for sh in title_slide.shapes:
    if sh.has_text_frame:
        for p in sh.text_frame.paragraphs:
            for r in p.runs:
                if r.text == 'Arpit Dwivedi (ID to be confirmed)':
                    r.text = 'Arpit Dwivedi (500120647)'
                elif r.text == 'Project Mentor: To be confirmed':
                    r.text = 'Project Mentor: Dr. Rochak Bajpai'
title_slide.notes_slide.notes_text_frame.text = (
    'Introduce the team and the project in one line: HCRS scores human cyber risk from behaviour, '
    'then says what kind of threat it is and how much damage it could do.')

ev, day, usr = EV, EV['day_level'], EV['user_level']
med = day['at_medium']

# 2 ---------- contents ----------
s = new_slide('Contents')
items = ['Abstract', 'Introduction', 'Literature Review', 'Problem Statement', 'Objectives', 'What HCRS Adds',
         'System Architecture', 'Methodology', 'Implementation', 'Results & Evaluation', 'Privacy & Ethics',
         'Project Timeline', 'Limitations & Future Scope', 'Conclusion', 'References']
text(s, 0.6, 1.3, 3.0, 5.6, [{'t': [(f'{i + 1:>2}.  ', {'c': BLUE, 'b': True}), (t, {})]} for i, t in enumerate(items[:8])],
     size=20, space=10)
text(s, 3.5, 1.3, 3.8, 5.6, [{'t': [(f'{i + 9}.  ', {'c': BLUE, 'b': True}), (t, {})]} for i, t in enumerate(items[8:])],
     size=20, space=10)
picture(s, SHOTS / 'light' / 'overview.jpg', 7.35, 1.45, w=5.45,
        caption='The finished HCRS dashboard: organisation overview')

# 3 ---------- abstract ----------
s = new_slide('1. Abstract', 'Read the first sentence, then point at the four numbers. Stress that the score is a prompt for review, never proof.')
text(s, 0.55, 1.25, 12.2, 3.2, [
    'Human Cyber Risk Score (HCRS) is an explainable behavioural risk-scoring system. It turns everyday '
    'security-relevant activity into a 0–100 score that blends transparent rules (55%), deviation from a '
    'personal baseline (25%) and an Isolation Forest anomaly signal (20%).',
    'Beyond how risky someone is, HCRS diagnoses what kind of threat the evidence points to (compromised '
    'account, insider exfiltration or careless behaviour) and how much damage the account could do, then ranks '
    'alerts by risk × impact. A React dashboard and a FastAPI backend show every score with its reasons.',
    {'t': 'A score is a prompt for human review, never proof of intent.', 'i': True, 'c': BLUE},
], size=19, space=10)
for i, (v, l) in enumerate([('44', 'simulated employees · 7 departments'), (f"{SUM['events_total']:,}", 'events over 30 days'),
                            (f"{day['pr_auc']:.3f}", 'PR-AUC (day level)'), (f"{med['fp']} / {med['fp'] + med['tn']:,}", 'false alarms on normal days')]):
    stat(s, 0.55 + i * 3.08, 5.2, 2.85, v, l)

# 4 ---------- introduction ----------
s = new_slide('2. Introduction', 'Security tools watch machines. HCRS watches the behaviour around them. Walk through the three signal families.')
text(s, 0.55, 1.25, 5.6, 5.5, [
    'Many security incidents start with a person: a stolen password, an approved MFA prompt, a careless '
    'paste into a chatbot, or a trusted employee moving data out.',
    'Traditional monitoring looks at malware, networks and vulnerabilities. It rarely gives an analyst a clear, '
    'ranked view of risky human behaviour, or tells them what to do next.',
    'HCRS fills that gap. It reads sign-in, MFA, file, download, USB, e-mail and AI-tool activity, scores it, '
    'explains it and suggests a response.',
    {'t': 'Users: security analysts, employees (self-view), project evaluators.', 'c': MUTED, 'i': True},
], size=18, space=12)
groups = [('Identity', BLUE, 'Failed sign-ins · MFA push bombing · MFA fatigue approvals · impossible travel · new devices abroad'),
          ('Data movement', PURPLE, 'Bulk sensitive-file access · large downloads · USB copies · external e-mail attachments'),
          ('AI-era', ORANGE, 'Unapproved AI tools (shadow AI) · sensitive pastes into chatbots · deepfake-call simulations'),
          ('Awareness', GREEN, 'Phishing-simulation clicks · ignored security warnings · recurring risky habits')]
for i, (t, c, d) in enumerate(groups):
    y = 1.3 + i * 1.38
    box(s, 6.55, y, 6.25, 1.2, fill=rgb(SOFT[c]), line=None)
    text(s, 6.75, y + 0.1, 5.9, 0.4, [{'t': t, 'b': True, 'c': c}], size=18, margin=0)
    text(s, 6.75, y + 0.5, 5.9, 0.65, [d], size=14, color=INK, margin=0)

# 5 ---------- literature review ----------
s = new_slide('3. Literature Review', 'Each existing approach has a known weakness. The last column is how HCRS answers it.')
rows = [('Approach', 'Strength', 'Limitation', 'HCRS response'),
        ('Rule-based correlation (SIEM)', 'Transparent and auditable', 'Misses new patterns; alert fatigue', '18 rules, each with a reason code, are one of three signals'),
        ('User behaviour analytics (UEBA)', 'Compares with each user\'s own normal', 'Slow drift can retrain the baseline', 'Frozen reference baseline (baseline guard)'),
        ('Isolation Forest (Liu et al., 2008)', 'Finds unknown, unlabelled outliers', 'Unusual ≠ malicious; hard to explain', 'Per-feature explanations; capped at 20% weight'),
        ('Single risk scores', 'Easy to rank', 'Say nothing about threat type or damage', 'Threat-type diagnosis + blast radius'),
        ('Insider-threat research (CERT)', 'Real behavioural indicators', 'Privacy and fairness concerns', 'Pseudonyms, audited reveal, fairness check')]
tbl = s.shapes.add_table(len(rows), 4, Inches(0.55), Inches(1.3), Inches(12.25), Inches(4.6)).table
for j, wdt in enumerate([2.9, 2.75, 3.05, 3.55]):
    tbl.columns[j].width = Inches(wdt)
for i, row in enumerate(rows):
    for j, val in enumerate(row):
        cell = tbl.cell(i, j)
        cell.fill.solid()
        cell.fill.fore_color.rgb = BLUE if i == 0 else (CARD if i % 2 == 0 else WHITE)
        cell.margin_left = cell.margin_right = Inches(0.1)
        tf = cell.text_frame
        tf.word_wrap = True
        r = tf.paragraphs[0].add_run()
        r.text = val
        set_font(r, 15, i == 0 or j == 0, WHITE if i == 0 else (BLUE if j == 3 else INK))
text(s, 0.55, 6.25, 12.2, 0.7, [{'t': [('Gap: ', {'b': True, 'c': BLUE}),
     ('no single tool combines explainable scoring, threat-type diagnosis, damage potential and privacy safeguards in one workflow.', {})]}], size=17)

# 6 ---------- problem statement ----------
s = new_slide('4. Problem Statement', 'One event alone (a late login, a large download) is usually innocent. Risk only means something in context.')
box(s, 0.55, 1.3, 12.25, 1.75, fill=rgb('EAF3FC'), line=None)
text(s, 0.85, 1.42, 11.7, 1.5, [{'t': 'How can many weak behavioural signals be combined into one explainable risk score that tells an analyst '
     'how risky a person is, what kind of threat it looks like and how much damage it could cause, without treating '
     'an anomaly as proof and without exposing employees\' identities?', 'i': True}], size=20, anchor=MSO_ANCHOR.MIDDLE)
probs = [('Explainability', 'Analysts cannot act on a black-box number. Every point of the score must trace back to a reason.'),
         ('Prioritisation', 'A careless intern and a database admin with the same score are not equally urgent. Impact must count.'),
         ('Adaptive attackers', 'A slow insider can “train” a rolling baseline until data theft looks normal.'),
         ('Privacy & fairness', 'Monitoring people needs pseudonyms, audit trails and checks that no group is flagged unfairly.')]
for i, (t, d) in enumerate(probs):
    x = 0.55 + i * 3.1
    box(s, x, 3.4, 2.9, 3.35, fill=WHITE, line=CARD_LINE)
    circle_num(s, x + 0.2, 3.6, 0.5, str(i + 1))
    text(s, x + 0.2, 4.25, 2.55, 0.45, [{'t': t, 'b': True}], size=18, margin=0)
    text(s, x + 0.2, 4.75, 2.55, 1.9, [d], size=15, color=MUTED, margin=0)

# 7 ---------- objectives ----------
s = new_slide('5. Objectives', 'All six objectives were met. The tick marks are backed by the evaluation section.')
objs = ['Combine rules (55%), personal baseline (25%) and Isolation Forest (20%) into one 0–100 score with Low / Medium / High bands',
        'Generate a realistic simulated organisation with injected, labelled attack and benign scenarios',
        'Explain every score: reason codes, baseline deviations, model features and “what would change the score”',
        'Diagnose the threat type and estimate damage potential, then rank alerts by risk × impact',
        'Build a responsive, accessible analyst dashboard with a live scenario lab and an employee self-view',
        'Measure accuracy, ablations, fairness and robustness, and protect privacy with pseudonyms and an audit log']
for i, o in enumerate(objs):
    col, row = i % 2, i // 2
    x, y = 0.55 + col * 6.2, 1.3 + row * 1.85
    box(s, x, y, 6.0, 1.65)
    circle_num(s, x + 0.2, y + 0.22, 0.5, str(i + 1))
    text(s, x + 0.85, y + 0.15, 4.65, 1.4, [o], size=16, anchor=MSO_ANCHOR.MIDDLE, margin=0)
    text(s, x + 5.45, y + 0.2, 0.45, 0.45, [{'t': '✓', 'b': True, 'c': GREEN}], size=20, margin=0)

# 8 ---------- what HCRS adds ----------
s = new_slide('6. What HCRS Adds', 'These are the parts that make HCRS different from a plain risk score. Demo the Scenario Lab live if time allows.')
feats = [('Threat-type diagnosis', PURPLE, 'Says whether an alert looks like a compromised account, insider exfiltration or careless behaviour, each with its own response playbook.'),
         ('Blast radius', RED, 'Damage potential from privilege, data sensitivity and lateral reach. Alerts are ranked by risk × impact on a 2-D matrix.'),
         ('AI-era signals', ORANGE, 'Shadow-AI use, sensitive pastes into chatbots, MFA-fatigue approvals and deepfake-call simulations.'),
         ('Baseline guard', TEAL, 'A frozen reference baseline stops a slow insider from training the system to accept data theft as normal.'),
         ('Scenario Lab', BLUE, 'Inject a live attack into any employee and watch the rules, baseline, model, diagnosis and priority react.'),
         ('People-first design', GREEN, 'Pseudonyms by default, audited identity reveal, counterfactual tips and an employee self-view.')]
for i, (t, c, d) in enumerate(feats):
    col, row = i % 3, i // 3
    x, y = 0.55 + col * 4.12, 1.3 + row * 2.8
    box(s, x, y, 3.92, 2.6, fill=rgb(SOFT[c]), line=None)
    box(s, x + 0.22, y + 0.25, 0.42, 0.42, fill=c, line=None, shape=MSO_SHAPE.OVAL)
    text(s, x + 0.8, y + 0.2, 3.0, 0.5, [{'t': t, 'b': True, 'c': c}], size=19, margin=0, anchor=MSO_ANCHOR.MIDDLE)
    text(s, x + 0.22, y + 0.85, 3.5, 1.7, [d], size=15, margin=0)

# 9 ---------- architecture ----------
s = new_slide('7. System Architecture', 'Follow the arrows left to right. Everything right of the hybrid score is what v2 adds.')
def node(x, y, w, h, title, sub, c=BLUE, fill=None):
    box(s, x, y, w, h, fill=fill or rgb(SOFT.get(c, 'EAF3FC')), line=c, lw=1.25)
    text(s, x + 0.08, y + 0.08, w - 0.16, h - 0.16,
         [{'t': title, 'b': True, 'c': c, 'align': PP_ALIGN.CENTER, 'after': 2}, {'t': sub, 'align': PP_ALIGN.CENTER, 's': 13}],
         size=15, anchor=MSO_ANCHOR.MIDDLE, margin=0)
node(0.5, 2.9, 1.95, 1.5, 'Simulated org', '44 employees, 7 depts, 30 days, 11 injected scenarios', MUTED, rgb('F2F4F6'))
node(2.85, 2.9, 1.85, 1.5, 'Feature extraction', '25 features per user-day', TEAL)
node(5.15, 1.35, 2.2, 1.2, 'Rule engine · 55%', '18 rules with reason codes', BLUE)
node(5.15, 3.05, 2.2, 1.2, 'Baseline · 25%', '14-day personal + frozen guard', BLUE)
node(5.15, 4.75, 2.2, 1.2, 'Isolation Forest · 20%', '300 trees, explained', BLUE)
node(7.8, 2.9, 1.75, 1.5, 'Hybrid score', '0–100, 7-day decay, bands', RED)
node(10.0, 1.35, 2.8, 1.2, 'Threat diagnosis', 'compromised · insider · careless', PURPLE)
node(10.0, 3.05, 2.8, 1.2, 'Impact & priority', 'blast radius, risk × impact', ORANGE)
node(10.0, 4.75, 2.8, 1.2, 'FastAPI + SQLite', 'REST API, feedback, audit log', GREEN)
arrow(s, 2.45, 3.65, 2.85, 3.65)
for yy in (1.95, 3.65, 5.35):
    arrow(s, 4.7, 3.65, 5.15, yy)
    arrow(s, 7.35, yy, 7.8, 3.65)
for yy in (1.95, 3.65):
    arrow(s, 9.55, 3.65, 10.0, yy)
arrow(s, 11.4, 2.55, 11.4, 3.05)
arrow(s, 11.4, 4.25, 11.4, 4.75)
box(s, 0.5, 6.25, 12.3, 0.75, fill=rgb('F2F4F6'), line=None)
text(s, 0.7, 6.3, 11.9, 0.65, [{'t': [('React dashboard  ', {'b': True, 'c': BLUE}),
     ('Overview · Alerts · Investigation · Risk matrix · Blast radius · Scenario Lab · Evaluation · Employee view · Privacy', {})]}],
     size=16, anchor=MSO_ANCHOR.MIDDLE, margin=0)
arrow(s, 11.4, 5.95, 11.4, 6.25)

# 10 ---------- methodology: scoring ----------
s = new_slide('8. Methodology: The Hybrid Score', 'Explain each signal in one sentence. The decay keeps a peak visible for about a week instead of vanishing the next day.')
box(s, 0.55, 1.3, 12.25, 1.05, fill=rgb('EAF3FC'), line=None)
text(s, 0.75, 1.32, 11.85, 1.0, [{'t': 'HCRS = 0.55 × Rules + 0.25 × Baseline + 0.20 × Anomaly', 'b': True, 'align': PP_ALIGN.CENTER, 'after': 2},
     {'t': 'Current score = highest daily score in the last 7 days × 0.85 per day of age', 'align': PP_ALIGN.CENTER, 's': 16, 'c': MUTED}],
     size=21, anchor=MSO_ANCHOR.MIDDLE)
cols = [('Rules (55%)', BLUE, ['18 transparent rules in 6 categories: identity, access, data, context, awareness, AI-era',
                                'Each rule adds points and a reason code, e.g. R02 “MFA push bombing”',
                                'Rule total is capped at 100']),
        ('Personal baseline (25%)', TEAL, ['z-score of 15 features against the user\'s previous 14 days (peer group if under 5 days of history)',
                                           'Only increases count; the first 2σ are treated as normal',
                                           'Guard: also compares with a frozen first-14-day reference']),
        ('Isolation Forest (20%)', PURPLE, ['300 trees on log-scaled features, fitted on all user-days',
                                            'Anomaly score normalised to 0–100',
                                            'Explained by swapping each feature for the user\'s typical value'])]
for i, (t, c, bl) in enumerate(cols):
    x = 0.55 + i * 4.12
    box(s, x, 2.6, 3.92, 3.35, fill=WHITE, line=CARD_LINE)
    text(s, x + 0.2, 2.72, 3.55, 0.45, [{'t': t, 'b': True, 'c': c}], size=19, margin=0)
    text(s, x + 0.2, 3.25, 3.6, 2.65, [{'t': b, 'bullet': True} for b in bl], size=15, space=6, margin=0)
for i, (b, rng, c) in enumerate([('Low', '0–29', GREEN), ('Medium', '30–59', ORANGE), ('High', '60–100', RED)]):
    x = 0.55 + i * 4.12
    box(s, x, 6.2, 3.92, 0.75, fill=rgb(SOFT[c]), line=None)
    text(s, x, 6.2, 3.92, 0.75, [{'t': [(b + '  ', {'b': True, 'c': c}), (rng, {})], 'align': PP_ALIGN.CENTER}], size=18, anchor=MSO_ANCHOR.MIDDLE)

# 11 ---------- methodology: diagnosis ----------
s = new_slide('8. Methodology: Threat-Type Diagnosis', 'The diagnosis reuses the evidence the score already has. No extra model, so it stays explainable.')
text(s, 0.55, 1.25, 12.2, 1.0, ['Every rule and baseline feature carries archetype weights. Evidence = rule points × weights + baseline excess × weights, '
     'decayed by age. The top archetype wins; if the top two are within 15 points the alert is marked “mixed”.'], size=17)
arch = [('Compromised account', BLUE, 'Someone else is using the account', 'Failed sign-ins, MFA push bombing, impossible travel, new device abroad, systems outside role',
         'Reset password, revoke sessions, re-register MFA'),
        ('Insider exfiltration', PURPLE, 'The owner may be moving data out', 'Bulk sensitive files, large downloads, USB copies, external attachments, notice period',
         'Escalate to security lead + HR, review DLP logs, restrict shares'),
        ('Careless behaviour', ORANGE, 'Risky habits, not malice', 'Phishing clicks, ignored warnings, shadow AI, sensitive pastes into chatbots',
         'Targeted micro-training, coaching nudge, re-check in 2 weeks')]
for i, (t, c, sub, ev_, act) in enumerate(arch):
    x = 0.55 + i * 4.12
    box(s, x, 2.35, 3.92, 4.0, fill=rgb(SOFT[c]), line=None)
    text(s, x + 0.22, 2.5, 3.5, 0.45, [{'t': t, 'b': True, 'c': c}], size=20, margin=0)
    text(s, x + 0.22, 2.95, 3.5, 0.4, [{'t': sub, 'i': True}], size=15, color=MUTED, margin=0)
    text(s, x + 0.22, 3.5, 3.5, 2.8, [{'t': 'Evidence', 'b': True, 'after': 2}, ev_, {'t': 'Response', 'b': True, 'after': 2}, act],
         size=15, space=10, margin=0)
uc = usr['diagnosis_confusion']
correct = sum(uc[k][k] for k in uc)
flagged = sum(v for k in uc for kk, v in uc[k].items() if kk != 'none')
text(s, 0.55, 6.5, 12.2, 0.5, [{'t': [('Result: ', {'b': True, 'c': BLUE}),
     (f'{correct} of {flagged} flagged threat users diagnosed correctly ({usr["diagnosis_accuracy"]:.0%}). The 2 missed careless users never crossed the Medium band.', {})]}], size=16)

# 12 ---------- methodology: impact ----------
s = new_slide('8. Methodology: Blast Radius & Priority', 'Point at the top-right quadrant: these are the people to look at first.')
text(s, 0.55, 1.25, 5.7, 5.7, [
    {'t': 'Damage potential (impact, 0–100)', 'b': True, 'c': BLUE},
    {'t': '40% privilege level (1–5)', 'bullet': True},
    {'t': '35% most sensitive system reachable (1–5)', 'bullet': True},
    {'t': '25% reach: own systems + colleagues reachable through shared sensitive systems (lateral movement)', 'bullet': True, 'after': 14},
    {'t': 'Priority', 'b': True, 'c': BLUE},
    {'t': 'priority = risk × (0.6 + 0.4 × impact / 100)', 'i': True, 'after': 14},
    {'t': 'Quadrants (risk ≥ 30, impact ≥ 50)', 'b': True, 'c': BLUE},
    {'t': [('Act now ', {'b': True, 'c': RED}), (f"{SUM['quadrants']['Act now']}  ·  ", {}), ('Investigate ', {'b': True, 'c': ORANGE}),
           (f"{SUM['quadrants']['Investigate']}  ·  ", {}), ('Watch closely ', {'b': True, 'c': BLUE}), (f"{SUM['quadrants']['Watch closely']}  ·  ", {}),
           ('Routine ', {'b': True, 'c': GREEN}), (str(SUM['quadrants']['Routine']), {})]},
], size=17, space=6)
picture(s, SHOTS / 'light' / 'matrix.jpg', 6.55, 1.35, w=6.25, crop=(0.155, 0.0, 0.0, 0.08),
        caption='Risk × damage matrix in the dashboard: every employee is one dot')

# 13 ---------- tech stack ----------
s = new_slide('9. Implementation: Technology Stack', 'About 1,800 lines of Python and 3,600 lines of TypeScript. 24 automated tests pass.')
stack = [('Backend', BLUE, ['Python 3.12 · FastAPI · Uvicorn', 'pandas · NumPy · scikit-learn', 'SQLite: analyst feedback + audit log', 'pytest: 24 tests']),
         ('Frontend', PURPLE, ['React 19 · TypeScript · Vite', 'Tailwind CSS v4 · Framer Motion', 'Recharts · react-force-graph', 'Lucide icons · lazy-loaded routes']),
         ('Design', ORANGE, ['Glass panels with Apple-style system colours', 'Light, dark and automatic themes', 'Mobile tab bar; works on phones', 'Calm motion, respects reduced-motion']),
         ('Deployment', GREEN, ['API on Render (render.yaml blueprint)', 'Web app on Vercel (vercel.json)', 'Configured by VITE_API_URL and HCRS_CORS', 'Free tiers, no paid services'])]
for i, (t, c, bl) in enumerate(stack):
    x = 0.55 + i * 3.1
    box(s, x, 1.35, 2.9, 4.1, fill=rgb(SOFT[c]), line=None)
    text(s, x + 0.2, 1.5, 2.55, 0.5, [{'t': t, 'b': True, 'c': c}], size=20, margin=0)
    text(s, x + 0.2, 2.1, 2.6, 3.3, [{'t': b, 'bullet': True} for b in bl], size=15, space=8, margin=0)
for i, (v, l) in enumerate([('17', 'REST endpoints'), ('11', 'app screens'), ('24 / 24', 'tests passing'), ('25', 'features per user-day')]):
    stat(s, 0.55 + i * 3.1, 5.7, 2.9, v, l, h=1.2, vsize=30)

# 14 ---------- implementation screens 1 ----------
s = new_slide('9. Implementation: Analyst Workflow', 'Start on the overview, open the top alert, and show the investigation page with its reasons.')
picture(s, SHOTS / 'light' / 'overview.jpg', 0.55, 1.3, w=6.0, caption='Overview: organisation health, threat types and top priorities')
picture(s, SHOTS / 'light' / 'investigation.jpg', 6.8, 1.3, w=6.0, caption='Investigation: score breakdown, diagnosis, 30-day history, damage potential')
text(s, 0.55, 5.6, 12.25, 1.3, [
    {'t': 'Alerts are sorted by priority, score, impact, date, name or status, filtered by threat type and opened one per page, with Previous / Next in the same order.', 'bullet': True},
    {'t': 'Analysts confirm or dismiss each alert (with Undo); the verdict is stored and written to the audit log.', 'bullet': True},
], size=16, space=6)

# 15 ---------- implementation screens 2 ----------
s = new_slide('9. Implementation: Analysis Tools', 'The blast-radius graph is interactive: hover, click to centre, Ctrl + scroll to zoom.')
picture(s, SHOTS / 'dark' / 'blast.jpg', 0.55, 1.3, w=6.0, caption='Blast radius: systems and colleagues an account can reach')
picture(s, SHOTS / 'light' / 'lab.jpg', 6.8, 1.3, w=6.0, caption='Scenario Lab: inject an attack and watch the score react live')
text(s, 0.55, 5.6, 12.25, 1.3, [
    {'t': '7 scenarios in the lab: account takeover, insider exfiltration, shadow-AI leak, MFA fatigue, phishing + deepfake, and two benign controls (business trip, deadline crunch).', 'bullet': True},
    {'t': 'Each run passes through the same pipeline as the real data, so the demo shows the real method, not a mock-up.', 'bullet': True},
], size=16, space=6)

# 16 ---------- implementation screens 3 ----------
s = new_slide('9. Implementation: People-First Screens', 'Show the employee view: the same score, but in coaching language, with tips that lower it.')
picture(s, SHOTS / 'light' / 'employee.jpg', 0.55, 1.3, w=5.1, caption='Employee self-view: own score, reasons and how to lower it')
picture(s, SHOTS / 'light' / 'privacy.jpg', 5.85, 1.3, w=5.1, caption='Privacy & Ethics: principles, DPDP Act mapping, audit log')
picture(s, SHOTS / 'light' / 'mobile.jpg', 11.2, 1.3, h=3.75)
text(s, 11.05, 5.1, 2.0, 0.5, [{'t': 'On a phone', 'i': True, 'align': PP_ALIGN.CENTER}], size=12, color=MUTED, margin=0)
text(s, 0.55, 5.9, 10.8, 1.0, [{'t': 'The interface follows Apple-style system colours with glass panels, a light/dark theme switch and a bottom tab bar on phones.', 'bullet': True}], size=16)

# 17 ---------- results 1 ----------
s = new_slide('10. Results: Detection Accuracy', 'Measured on 1,320 user-days with 99 labelled threat days. These are simulated data, so they show the method works as designed.')
for i, (v, l, c) in enumerate([(f"{day['pr_auc']:.3f}", 'PR-AUC', BLUE), (f"{day['roc_auc']:.3f}", 'ROC-AUC', BLUE),
                               (f"{med['precision']:.1%}", 'precision at Medium', GREEN), (f"{med['recall']:.1%}", 'recall at Medium', GREEN),
                               (f"{med['false_positive_rate']:.2%}", f"false-positive rate ({med['fp']} of {med['fp'] + med['tn']:,})", RED)]):
    stat(s, 0.55 + i * 2.47, 1.3, 2.3, v, l, color=c, h=1.3, vsize=30)
cd = CategoryChartData()
ab = EV['ablation']
cd.categories = [a['variant'].replace('Isolation Forest', 'IF') for a in ab]
cd.add_series('PR-AUC', [a['pr_auc'] for a in ab])
gf = s.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(0.55), Inches(2.85), Inches(7.6), Inches(4.15), cd)
ch = gf.chart
style_chart(ch, 13)
ch.has_title = True
ch.chart_title.text_frame.text = 'Ablation: PR-AUC of each signal combination'
set_font(ch.chart_title.text_frame.paragraphs[0].runs[0], 15, True)
ch.has_legend = False
pl = ch.plots[0]
pl.gap_width = 55
pl.has_data_labels = True
pl.data_labels.number_format = '0.000'
pl.data_labels.number_format_is_linked = False
pl.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
ser = pl.series[0]
ser.format.fill.solid()
ser.format.fill.fore_color.rgb = rgb('9CC9F0')
pt = ser.points[len(ab) - 1]
pt.format.fill.solid()
pt.format.fill.fore_color.rgb = BLUE
va = ch.value_axis
va.minimum_scale, va.maximum_scale = 0.5, 1.05
va.has_major_gridlines = True
va.major_gridlines.format.line.color.rgb = rgb('E3E6EA')
va.format.line.fill.background()
va.tick_labels.font.color.rgb = MUTED
ch.category_axis.format.line.color.rgb = rgb('C8CDD2')
ch.category_axis.reverse_order = True
ch.value_axis.crosses = ch.value_axis.crosses  # keep default
ul = usr['at_medium']
text(s, 8.45, 2.9, 4.4, 4.1, [
    {'t': 'What this shows', 'b': True, 'c': BLUE},
    {'t': 'The full 55 / 25 / 20 blend beats every single signal and every pair.', 'bullet': True},
    {'t': 'The baseline alone is weak (0.569) but adds context the rules miss.', 'bullet': True},
    {'t': f"At user level: {ul['tp']} of {usr['threat_users']} threat users flagged, 0 of {usr['total_users'] - usr['threat_users']} innocent users flagged.", 'bullet': True},
    {'t': f"Benign business traveller stays Low ({usr['benign_traveller']['score']}).", 'bullet': True},
], size=15, space=7)

# 18 ---------- results 2 ----------
s = new_slide('10. Results: Threat Types, Guard & Fairness', 'Careless behaviour is the hardest to catch at High, which is intended: it should get coaching, not escalation.')
cd = CategoryChartData()
pt_ = EV['per_type']
cd.categories = ['Compromised', 'Insider', 'Careless']
cd.add_series('Detected at Medium+', [p['detected_medium'] for p in pt_])
cd.add_series('Detected at High', [p['detected_high'] for p in pt_])
gf = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.55), Inches(1.3), Inches(6.3), Inches(4.3), cd)
ch = gf.chart
style_chart(ch, 13)
ch.has_title = True
ch.chart_title.text_frame.text = 'Share of threat days detected, by type'
set_font(ch.chart_title.text_frame.paragraphs[0].runs[0], 15, True)
ch.has_legend = True
ch.legend.position = XL_LEGEND_POSITION.BOTTOM
ch.legend.include_in_layout = False
pl = ch.plots[0]
pl.gap_width = 70
pl.overlap = -10
pl.has_data_labels = True
pl.data_labels.number_format = '0%'
pl.data_labels.number_format_is_linked = False
pl.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
for ser, c in zip(pl.series, ('1A6FC4', 'C5221F')):
    ser.format.fill.solid()
    ser.format.fill.fore_color.rgb = rgb(c)
va = ch.value_axis
va.minimum_scale, va.maximum_scale = 0, 1.1
va.tick_labels.number_format = '0%'
va.tick_labels.number_format_is_linked = False
va.major_gridlines.format.line.color.rgb = rgb('E3E6EA')
va.format.line.fill.background()
va.tick_labels.font.color.rgb = MUTED
bg = EV['baseline_guard']
box(s, 7.15, 1.3, 5.65, 2.05)
text(s, 7.35, 1.4, 5.3, 1.9, [
    {'t': 'Baseline guard', 'b': True, 'c': TEAL, 's': 19},
    {'t': [('Baseline signal on slow-insider days: ', {}), (f"{bg['baseline_signal_with_guard']}", {'b': True, 'c': TEAL}),
           (' with the guard vs ', {}), (f"{bg['baseline_signal_without_guard']}", {'b': True, 'c': RED}), (' without.', {})]},
    {'t': f"Insider days detected at Medium: {bg['detected_medium_with_guard']:.1%} vs {bg['detected_medium_without_guard']:.1%}.", 'c': MUTED},
], size=15, space=5, margin=0)
fs = EV['fairness']['by_shift']
fd = max(EV['fairness']['by_department'], key=lambda g: g['fpr_medium'])
box(s, 7.15, 3.55, 5.65, 2.05)
text(s, 7.35, 3.65, 5.3, 1.9, [
    {'t': 'Fairness check', 'b': True, 'c': GREEN, 's': 19},
    {'t': f"False alarms by shift: day {fs[0]['fpr_medium']:.2%}, night {fs[1]['fpr_medium']:.2%}. Night workers are not penalised for working at night."},
    {'t': f"Highest by department: {fd['group']} {fd['fpr_medium']:.1%} ({round(fd['fpr_medium'] * fd['days'])} of {fd['days']} days).", 'c': MUTED},
], size=15, space=5, margin=0)
ws = EV['weight_search']
text(s, 0.55, 5.95, 12.25, 1.0, [{'t': [('Weight search: ', {'b': True, 'c': BLUE}),
     (f"the best grid weights ({ws['best']['rules']:.2f} / {ws['best']['baseline']:.2f} / {ws['best']['anomaly']:.2f}) reach PR-AUC {ws['best']['pr_auc']}, "
      f"only 0.001 above the defaults. The defaults were kept, because tuning on the same simulated data would overfit.", {})]}], size=16)

# 19 ---------- privacy ----------
s = new_slide('11. Privacy & Ethics', 'Behavioural monitoring is sensitive. These safeguards are built into the product, not added as a policy document.')
pv = [('Pseudonymous by default', 'Analysts see “Employee 1017”. Revealing a real name needs a written reason and is logged.'),
      ('Metadata, not content', 'Only counts and volumes (sign-ins, MB downloaded); never e-mail or file contents.'),
      ('Human in the loop', 'A score prioritises review. It never triggers automatic disciplinary action.'),
      ('Transparent to employees', 'Everyone can see their own score, why it is what it is, and how to lower it.'),
      ('Fairness checked', 'False-alarm rates are compared across shifts and departments on every run.'),
      ('Audit trail', 'Reveals and analyst verdicts are recorded in an audit log.')]
for i, (t, d) in enumerate(pv):
    col, row = i % 2, i // 2
    x, y = 0.55 + col * 4.05, 1.3 + row * 1.85
    box(s, x, y, 3.85, 1.65)
    text(s, x + 0.2, y + 0.12, 3.5, 0.42, [{'t': t, 'b': True, 'c': BLUE}], size=17, margin=0)
    text(s, x + 0.2, y + 0.55, 3.5, 1.05, [d], size=14, margin=0)
box(s, 8.75, 1.3, 4.05, 5.35, fill=rgb('F2F4F6'), line=None)
text(s, 8.95, 1.42, 3.7, 5.15, [
    {'t': 'India\'s DPDP Act, 2023', 'b': True, 'c': INK, 's': 18},
    {'t': [('Purpose limitation: ', {'b': True}), ('security risk only', {})], 'bullet': True},
    {'t': [('Legitimate use: ', {'b': True}), ('employment-related processing, with notice', {})], 'bullet': True},
    {'t': [('Data minimisation: ', {'b': True}), ('25 behavioural counts per day', {})], 'bullet': True},
    {'t': [('Safeguards: ', {'b': True}), ('pseudonyms, audited reveal, logging', {})], 'bullet': True},
    {'t': [('Retention: ', {'b': True}), ('rolling 30-day analysis window', {})], 'bullet': True},
    {'t': 'Prototype on simulated data; a real deployment would need legal review and a DPIA.', 'i': True, 'c': MUTED, 's': 13},
], size=14, space=7, margin=0)

# 20 ---------- timeline ----------
s = new_slide('12. Project Timeline', 'The synopsis plan held. Every activity is complete, and the system is live at hcrs-tau.vercel.app.')
steps = [('A', 'Requirements & scope', 'Week 1', True), ('B', 'Design & data planning', 'Week 2', True), ('C', 'Features & scoring', 'Weeks 3–4', True),
         ('D', 'ML, diagnosis & impact', 'Weeks 4–5', True), ('E', 'Dashboard & UI/UX', 'Weeks 5–6', True), ('F', 'Testing & evaluation', 'Week 7', True),
         ('G', 'Report, PPT & hosting', 'Week 8', True)]
for i, (k, t, wk, done) in enumerate(steps):
    x = 0.55 + i * 1.78
    c = GREEN if done else ORANGE
    box(s, x, 2.3, 1.6, 2.0, fill=rgb(SOFT[c]), line=c, lw=1.0)
    circle_num(s, x + 0.55, 1.6, 0.5, k, fill=c)
    text(s, x + 0.08, 2.4, 1.44, 1.2, [{'t': t, 'b': True, 'align': PP_ALIGN.CENTER}], size=15, anchor=MSO_ANCHOR.MIDDLE, margin=0)
    text(s, x + 0.08, 3.55, 1.44, 0.35, [{'t': wk, 'align': PP_ALIGN.CENTER, 'c': MUTED}], size=13, margin=0)
    text(s, x + 0.08, 3.85, 1.44, 0.35, [{'t': 'Done ✓' if done else 'In progress', 'align': PP_ALIGN.CENTER, 'b': True, 'c': c}], size=13, margin=0)
    if i < len(steps) - 1:
        arrow(s, x + 1.6, 3.3, x + 1.78, 3.3)
text(s, 0.55, 4.75, 12.25, 2.2, [
    {'t': 'Dependencies: A → B → C → D → E → F → G. C, D and E overlapped, as planned in the synopsis.', 'bullet': True},
    {'t': 'Beyond the synopsis: threat-type diagnosis, blast radius, AI-era signals, baseline guard and the Scenario Lab were added in weeks 4–6.', 'bullet': True},
    {'t': 'The synopsis UI (Streamlit) was replaced with a React web app so it can be hosted and used on phones.', 'bullet': True},
], size=17, space=8)

# 21 ---------- limitations & future ----------
s = new_slide('13. Limitations & Future Scope', 'Be upfront: simulated data is the biggest limitation. The future-scope list shows we know the path to a real deployment.')
box(s, 0.55, 1.3, 5.95, 4.6, fill=rgb('FDF3F2'), line=None)
text(s, 0.8, 1.45, 5.5, 5.35, [
    {'t': 'Limitations', 'b': True, 'c': RED, 's': 21},
    {'t': 'Simulated organisation: results show the method behaves as designed, not real-world accuracy.', 'bullet': True},
    {'t': 'Rule points and archetype weights are expert settings, not learned.', 'bullet': True},
    {'t': 'Careless users are often caught only at Medium (5.6% reach High).', 'bullet': True},
    {'t': 'In-memory engine sized for one organisation; no streaming ingestion yet.', 'bullet': True},
    {'t': 'Free hosting sleeps when idle; the first request takes about a minute.', 'bullet': True},
], size=16, space=9, margin=0)
box(s, 6.85, 1.3, 5.95, 4.6, fill=rgb('EEF7F0'), line=None)
text(s, 7.1, 1.45, 5.5, 5.35, [
    {'t': 'Future scope', 'b': True, 'c': GREEN, 's': 21},
    {'t': 'Validate on public insider-threat data (CERT r4.2) and with a partner organisation.', 'bullet': True},
    {'t': 'Ingest real logs: Microsoft Entra ID sign-ins, DLP, proxy and SaaS audit events.', 'bullet': True},
    {'t': 'Learn weights from analyst verdicts (active learning from confirm / benign feedback).', 'bullet': True},
    {'t': 'Graph-based lateral-movement paths and peer-group clustering.', 'bullet': True},
    {'t': 'SOAR integration: one-click playbooks (reset password, open ticket, assign training).', 'bullet': True},
], size=16, space=9, margin=0)

# 22 ---------- conclusion ----------
s = new_slide('14. Conclusion', 'End on the three questions HCRS answers.')
for i, (q, a, c) in enumerate([('How risky?', 'An explainable 0–100 score from rules, a personal baseline and an Isolation Forest.', BLUE),
                                ('What kind?', 'Compromised account, insider exfiltration or careless behaviour, each with a playbook.', PURPLE),
                                ('How much damage?', 'Blast radius from privilege, data sensitivity and reach; alerts ranked by risk × impact.', RED)]):
    x = 0.55 + i * 4.12
    box(s, x, 1.3, 3.92, 2.5, fill=rgb(SOFT[c]), line=None)
    text(s, x + 0.25, 1.45, 3.45, 0.55, [{'t': q, 'b': True, 'c': c}], size=24, margin=0)
    text(s, x + 0.25, 2.1, 3.45, 1.6, [a], size=16, margin=0)
text(s, 0.55, 4.1, 12.25, 2.9, [
    {'t': f"On the simulated organisation, HCRS reaches PR-AUC {day['pr_auc']:.3f} with {med['fp']} false alarms in {med['fp'] + med['tn']:,} normal user-days, and diagnoses every flagged threat user correctly.", 'bullet': True},
    {'t': 'The baseline guard nearly doubles the baseline signal on slow-insider days (94.7 vs 52.3).', 'bullet': True},
    {'t': 'Privacy is built in: pseudonyms, an audited reveal, metadata only, an employee self-view and a fairness check.', 'bullet': True},
    {'t': 'A high score is a reason to look, not proof of wrongdoing. Human review stays in charge.', 'i': True, 'c': BLUE},
    {'t': [('Live: ', {'b': True}), ('hcrs-tau.vercel.app', {'c': BLUE}), ('    Code: ', {'b': True}), ('github.com/Tarsh81/hcrs', {'c': BLUE})]},
], size=17, space=9)

# 23 ---------- references ----------
s = new_slide('15. References')
refs = ['F. T. Liu, K. M. Ting and Z.-H. Zhou, “Isolation Forest,” in Proc. 8th IEEE Int. Conf. on Data Mining (ICDM), 2008, pp. 413–422.',
        'F. Pedregosa et al., “Scikit-learn: Machine Learning in Python,” Journal of Machine Learning Research, vol. 12, pp. 2825–2830, 2011.',
        'Verizon, “2024 Data Breach Investigations Report,” Verizon Business, 2024.',
        'J. Glasser and B. Lindauer, “Bridging the Gap: A Pragmatic Approach to Generating Insider Threat Data,” IEEE Security and Privacy Workshops, 2013.',
        'D. Cappelli, A. Moore and R. Trzeciak, The CERT Guide to Insider Threats. Addison-Wesley, 2012.',
        'MITRE ATT&CK, “T1621: Multi-Factor Authentication Request Generation,” attack.mitre.org.',
        'Government of India, The Digital Personal Data Protection Act, 2023 (No. 22 of 2023).',
        'FastAPI documentation, fastapi.tiangolo.com; React documentation, react.dev.',
        'HCRS team, “Human Cyber Risk Score: Software Requirements Specification,” v1.0, UPES, 2026.']
text(s, 0.55, 1.25, 12.25, 5.8, [{'t': [(f'[{i + 1}]  ', {'b': True, 'c': BLUE}), (r, {})]} for i, r in enumerate(refs)], size=15, space=8)

# ---------- move "Thank you" to the end ----------
sld_ids.remove(thank_you)
sld_ids.append(thank_you)
prs.slides[-1].notes_slide.notes_text_frame.text = 'Invite questions. Keep the live site (https://hcrs-tau.vercel.app) open on the Scenario Lab for a demo; open it a minute early so the free API server wakes up.'

prs.save(sys.argv[2])
print('slides:', len(prs.slides))
