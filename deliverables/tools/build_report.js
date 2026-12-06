// Builds the HCRS major-project report (UPES style: A4, Times New Roman 12 pt, 1.5 line spacing).
// Usage: node build_report.js <out.docx>
const fs = require('fs')
const path = require('path')
const d = require('C:/Users/ytars/ass/work/node_modules/docx')
const {
  Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType,
  BorderStyle, AlignmentType, LevelFormat, PageBreak, Footer, PageNumber, TableOfContents, NumberFormat, VerticalAlign,
} = d

const ROOT = path.resolve(__dirname, '..')
const WORK = path.join(ROOT, 'work')
const FIG = path.join(WORK, 'fig')
const SHOT = path.join(ROOT, 'work', 'shots_jpg')
const JPG_SIZES = JSON.parse(fs.readFileSync(path.join(SHOT, 'sizes.json'), 'utf8'))
const EV = JSON.parse(fs.readFileSync(path.join(WORK, 'evaluation.json'), 'utf8'))
const SUM = JSON.parse(fs.readFileSync(path.join(WORK, 'summary.json'), 'utf8'))
const OUT = process.argv[2]

const FONT = 'Times New Roman'
const CW = 9360            // content width (DXA): A4 11906 - left 1440*1.25 - right 1440*0.75... see page margins below
const BLUE = '1A6FC4'

// ---------- inline markup: **bold**, *italic*, `code` ----------
function runs(t, base = {}) {
  if (Array.isArray(t)) return t
  const out = []
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  let last = 0, m
  while ((m = re.exec(t))) {
    if (m.index > last) out.push(new TextRun({ text: t.slice(last, m.index), ...base }))
    const s = m[0]
    if (s.startsWith('**')) out.push(new TextRun({ text: s.slice(2, -2), bold: true, ...base }))
    else if (s.startsWith('`')) out.push(new TextRun({ text: s.slice(1, -1), font: 'Consolas', size: 21, ...base }))
    else out.push(new TextRun({ text: s.slice(1, -1), italics: true, ...base }))
    last = m.index + s.length
  }
  if (last < t.length) out.push(new TextRun({ text: t.slice(last), ...base }))
  return out
}
const P = (t, o = {}) => new Paragraph({ children: runs(t, o.run), alignment: o.align ?? AlignmentType.JUSTIFIED, spacing: { after: 160, line: 360 }, ...(o.p || {}) })
const C = (t, o = {}) => P(t, { ...o, align: AlignmentType.CENTER })
const H1 = (num, t) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: true, children: [new TextRun(num ? `${num}. ${t}` : t)] })
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] })
const H3 = t => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] })
const Bul = items => items.map(t => new Paragraph({ numbering: { reference: 'bul', level: 0 }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 336 } }))
let numInst = 0
const Num = items => { numInst++; return items.map(t => new Paragraph({ numbering: { reference: 'num', level: 0, instance: numInst }, children: runs(t), alignment: AlignmentType.JUSTIFIED, spacing: { after: 80, line: 336 } })) }
const Gap = (n = 1) => Array.from({ length: n }, () => new Paragraph({ children: [] }))
const Break = () => new Paragraph({ children: [new PageBreak()] })

let figN = {}, tabN = {}
function figNo(ch) { figN[ch] = (figN[ch] || 0) + 1; return `${ch}.${figN[ch]}` }
function tabNo(ch) { tabN[ch] = (tabN[ch] || 0) + 1; return `${ch}.${tabN[ch]}` }

function pngSize(file) {
  const b = fs.readFileSync(file)
  if (file.endsWith('.jpg')) { const [w, h] = JPG_SIZES[path.resolve(file)]; return { w, h, buf: b, type: 'jpg' } }
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), buf: b, type: 'png' }
}
// Figure with caption below. widthIn = printed width in inches.
function Fig(ch, file, caption, widthIn = 6.2, crop) {
  let { w, h, buf, type } = pngSize(file)
  if (crop) { // crop = [x0,y0,x1,y1] fractions → pre-cropped file path expected instead
    void crop
  }
  const px = widthIn * 96
  const n = figNo(ch)
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({ type, data: buf, transformation: { width: px, height: px * h / w },
        altText: { title: `Figure ${n}`, description: caption, name: `fig${n}` } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 },
      children: [new TextRun({ text: `Figure ${n}: `, bold: true, size: 22 }), new TextRun({ text: caption, italics: true, size: 22 })] }),
  ]
}

const border = { style: BorderStyle.SINGLE, size: 4, color: 'A8B3BD' }
const borders = { top: border, bottom: border, left: border, right: border }
// Table with caption above. widths in DXA, summing to CW.
function Tbl(ch, caption, header, rows, widths, opts = {}) {
  const n = opts.nocap ? null : tabNo(ch)
  const cell = (t, i, head, shade) => new TableCell({
    borders, width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    shading: head ? { type: ShadingType.CLEAR, fill: 'DCEBFA', color: 'auto' } : shade ? { type: ShadingType.CLEAR, fill: 'F6F9FC', color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ alignment: opts.align?.[i] ?? AlignmentType.LEFT, spacing: { after: 0, line: 264 },
      children: runs(String(t), { size: opts.size ?? 21, bold: head || undefined }) })],
  })
  return [
    n === null ? new Paragraph({ children: [] }) : new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 80 },
      children: [new TextRun({ text: `Table ${n}: `, bold: true, size: 22 }), new TextRun({ text: caption, italics: true, size: 22 })] }),
    new Table({
      width: { size: CW, type: WidthType.DXA }, columnWidths: widths,
      rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => cell(h, i, true)) }),
        ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, i, false, k % 2 === 1)) }))],
    }),
    new Paragraph({ spacing: { after: 160 }, children: [] }),
  ]
}
const Eq = t => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 200 },
  children: [new TextRun({ text: t, italics: true, size: 24 })] })

// ---------- numbers ----------
const day = EV.day_level, med = day.at_medium, hi = day.at_high, usr = EV.user_level, um = usr.at_medium
const bg = EV.baseline_guard, ws = EV.weight_search
const pct = (x, k = 1) => (x * 100).toFixed(k) + '%'
const TEAM = [['Tarshit Yadav', '500127198'], ['Manya Arora', '500122836'], ['Suhani Saini', '500125410'], ['Arpit Dwivedi', '500120647']]

// ================= FRONT MATTER =================
const logo = fs.readFileSync(path.join(WORK, 'syn_x', 'ppt', 'media', 'image1.jpg'))
const cover = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [new ImageRun({ type: 'jpg', data: logo,
    transformation: { width: 260, height: 112 }, altText: { title: 'UPES logo', description: 'UPES, University of Tomorrow', name: 'logo' } })] }),
  C('A Major Project Report on', { run: { size: 28 } }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 80 }, children: [new TextRun({ text: 'HUMAN CYBER RISK SCORE (HCRS)', bold: true, size: 40, color: BLUE })] }),
  C('An Explainable Behavioural Framework for Cybersecurity Risk Assessment, with Threat-Type Diagnosis and Blast-Radius Prioritisation', { run: { size: 26, italics: true } }),
  ...Gap(1),
  C('Submitted in partial fulfilment of the requirements for the award of the degree of', { run: { size: 24 } }),
  C('**BACHELOR OF TECHNOLOGY**', { run: { size: 26 } }),
  C('in Computer Science and Engineering (Cybersecurity and Forensics)', { run: { size: 24 } }),
  ...Gap(1),
  C('**Submitted by**', { run: { size: 24 } }),
  ...TEAM.map(([n, id]) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [new TextRun({ text: `${n}  (${id})`, size: 24 })] })),
  ...Gap(1),
  C('**Under the guidance of**', { run: { size: 24 } }),
  C('Project Mentor: Dr. Rochak Bajpai', { run: { size: 24 } }),
  ...Gap(2),
  C('**School of Computer Science**', { run: { size: 26 } }),
  C('UPES, Dehradun, Uttarakhand, India', { run: { size: 24 } }),
  C('December 2026', { run: { size: 24 } }),
]

const sign = (left, right) => new Table({
  width: { size: CW, type: WidthType.DXA }, columnWidths: [CW / 2, CW / 2],
  borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } },
  rows: [new TableRow({ children: [left, right].map((lines, i) => new TableCell({ width: { size: CW / 2, type: WidthType.DXA },
    borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
    children: lines.map(l => new Paragraph({ alignment: i ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { after: 40 }, children: runs(l) })) })) })],
})

const declaration = [
  H1(null, 'Candidate\'s Declaration'),
  P('We hereby certify that the project work entitled **“Human Cyber Risk Score (HCRS): An Explainable Behavioural Framework for Cybersecurity Risk Assessment”**, in partial fulfilment of the requirements for the award of the degree of Bachelor of Technology in Computer Science and Engineering (Cybersecurity and Forensics), submitted to the School of Computer Science, UPES, Dehradun, is an authentic record of our work carried out during the academic year 2026–27 under the guidance of our project mentor.'),
  P('The matter presented in this report has not been submitted by us for the award of any other degree of this or any other university. All data used in the project is simulated; no personal data of real individuals was collected or processed.'),
  ...Gap(2),
  ...TEAM.map(([n, id]) => P(`${n} (${id})          Signature: ____________________`, { align: AlignmentType.LEFT })),
  ...Gap(1),
  P('Date: ____________          Place: Dehradun', { align: AlignmentType.LEFT }),
]

const certificate = [
  H1(null, 'Certificate'),
  P('This is to certify that the above statement made by the candidates is correct to the best of my knowledge, and that the project entitled **“Human Cyber Risk Score (HCRS)”** has been carried out by Tarshit Yadav, Manya Arora, Suhani Saini and Arpit Dwivedi under my supervision.'),
  ...Gap(4),
  sign(['____________________', '**Project Mentor**', 'Dr. Rochak Bajpai', 'School of Computer Science, UPES'],
       ['____________________', '**Head of Department**', '[Name]', 'School of Computer Science, UPES']),
]

const ack = [
  H1(null, 'Acknowledgement'),
  P('We would like to thank our project mentor, Dr. Rochak Bajpai, for the guidance, encouragement and timely feedback at every stage of this project. Their questions about explainability and privacy shaped many of the design decisions described in this report.'),
  P('We are grateful to the Head of Department and the faculty of the School of Computer Science, UPES, for providing the opportunity, facilities and academic environment to carry out this work, and to the project review panel for their suggestions during the synopsis presentation.'),
  P('We also thank the open-source communities behind Python, FastAPI, scikit-learn, React and the other libraries listed in this report. Finally, we thank our families and friends for their constant support.'),
  ...Gap(2),
  P('Tarshit Yadav · Manya Arora · Suhani Saini · Arpit Dwivedi', { align: AlignmentType.RIGHT, run: { italics: true } }),
]

const abstract = [
  H1(null, 'Abstract'),
  P('A large share of security incidents begins with a person: a reused password, an MFA prompt approved to make it stop, a careless paste into an AI chatbot, or a trusted employee quietly moving data out. Conventional monitoring focuses on machines and networks and rarely gives an analyst a ranked, explained view of risky human behaviour.'),
  P('This project presents the **Human Cyber Risk Score (HCRS)**, an explainable behavioural risk-scoring system. HCRS converts everyday security-relevant activity (sign-ins, MFA prompts, file access, downloads, USB transfers, external e-mail, AI-tool use and security simulations) into 25 daily features per user and a 0–100 score. The score blends three signals: 18 transparent rules (55%), deviation from a 14-day personal baseline (25%) and an Isolation Forest anomaly score (20%). Scores are decayed over seven days and banded as Low (0–29), Medium (30–59) or High (60–100).'),
  P('HCRS extends a plain risk score in three ways. A **threat-type diagnosis** classifies each alert as a compromised account, insider exfiltration or careless behaviour, each with its own response playbook. A **blast-radius** model estimates the damage an account could cause from privilege, data sensitivity and lateral reach, and alerts are ranked by risk × impact. **AI-era signals** cover shadow-AI use, sensitive pastes into chatbots, MFA-fatigue approvals and deepfake-call simulations. A **baseline guard** compares behaviour with a frozen reference so a slow insider cannot retrain the baseline.'),
  P(`The system is implemented as a FastAPI backend and a React/TypeScript web application with an analyst dashboard, an interactive Scenario Lab and an employee self-view. On a simulated organisation of 44 employees over 30 days (${SUM.events_total.toLocaleString('en-IN')} events, 11 injected scenarios), HCRS achieves a day-level PR-AUC of ${day.pr_auc} and ROC-AUC of ${day.roc_auc}. At the Medium threshold it reaches ${pct(med.precision)} precision and ${pct(med.recall)} recall with ${med.fp} false alarms in ${(med.fp + med.tn).toLocaleString('en-IN')} normal user-days, and every flagged threat user is diagnosed with the correct threat type. Privacy is built in through pseudonymisation, an audited identity reveal, metadata-only features and a fairness check.`),
  P('**Keywords:** behavioural analytics, insider threat, user and entity behaviour analytics (UEBA), Isolation Forest, explainable risk scoring, blast radius, shadow AI, DPDP Act 2023.', { align: AlignmentType.LEFT }),
]

const toc = [
  H1(null, 'Table of Contents'),
  new TableOfContents('Table of Contents', { hyperlink: true, headingStyleRange: '1-2' }),
]

const abbrev = [
  H1(null, 'List of Abbreviations'),
  ...Tbl('A', 'Abbreviations used in this report', ['Abbreviation', 'Meaning'], [
    ['API', 'Application Programming Interface'], ['AUC', 'Area Under the Curve'], ['DLP', 'Data Loss Prevention'],
    ['DPDP', 'Digital Personal Data Protection (Act, 2023)'], ['DPIA', 'Data Protection Impact Assessment'], ['FPR', 'False-Positive Rate'],
    ['HCRS', 'Human Cyber Risk Score'], ['IF', 'Isolation Forest'], ['MFA', 'Multi-Factor Authentication'], ['PR-AUC', 'Area under the Precision–Recall curve'],
    ['REST', 'Representational State Transfer'], ['ROC', 'Receiver Operating Characteristic'], ['SIEM', 'Security Information and Event Management'],
    ['SOAR', 'Security Orchestration, Automation and Response'], ['UEBA', 'User and Entity Behaviour Analytics'], ['UI / UX', 'User Interface / User Experience'],
  ], [2400, CW - 2400], { nocap: true }),
]

// ================= CHAPTER 1 =================
const ch1 = [
  H1(1, 'Introduction'),
  H2('1.1 Background'),
  P('Cybersecurity programmes have traditionally concentrated on technical controls: firewalls, endpoint protection, vulnerability management and network intrusion detection. These controls are essential, but many incidents begin with a human action rather than a technical flaw. Industry reports such as the Verizon Data Breach Investigations Report consistently attribute a large share of breaches to a human element, including stolen credentials, phishing, misuse of privilege and simple errors [3].'),
  P('Human behaviour leaves a trail in ordinary security telemetry. A stolen account produces failed sign-ins, bursts of MFA prompts and sign-ins from unusual places. An insider preparing to leave may open far more sensitive files than usual, copy data to USB drives or e-mail attachments to personal addresses. A careless user clicks phishing simulations, ignores browser warnings and, increasingly, pastes confidential data into unapproved generative-AI tools. Each event on its own is usually innocent; together and in context they can indicate real risk.'),
  H2('1.2 Motivation'),
  P('Security analysts are overwhelmed by alerts that are either too numerous or too opaque to act on. A single unexplained “risk score” does not tell the analyst why a person was flagged, what kind of threat the evidence suggests, or how much damage could follow. Two people with the same score — a careless intern and a database administrator with access to production systems — are not equally urgent.'),
  P('At the same time, monitoring employees raises legitimate privacy and fairness concerns, especially under India\'s Digital Personal Data Protection Act, 2023 [7]. A useful system must therefore be explainable, prioritised and privacy-preserving by design. These three requirements motivate HCRS.'),
  H2('1.3 Problem Statement'),
  P('*How can many weak behavioural signals be combined into one explainable risk score that tells an analyst how risky a person is, what kind of threat it looks like and how much damage it could cause — without treating an anomaly as proof of wrongdoing and without exposing employees\' identities unnecessarily?*'),
  P('The problem has four parts: (i) **explainability** — every point of the score must trace back to a reason; (ii) **prioritisation** — impact must count, not only behaviour; (iii) **robustness** — a slow insider must not be able to “train” a rolling baseline until data theft looks normal; and (iv) **privacy and fairness** — pseudonyms, audit trails and checks that no group is flagged unfairly.'),
  H2('1.4 Objectives'),
  ...Num([
    'Combine rule-based scoring (55%), personalised baseline deviation (25%) and Isolation Forest anomaly detection (20%) into a single 0–100 score with Low, Medium and High bands.',
    'Generate a realistic simulated organisation with injected, labelled attack and benign scenarios to develop and evaluate the method.',
    'Explain every score through reason codes, baseline deviations, model feature attributions and counterfactual “what would change the score” statements.',
    'Diagnose the threat type behind each alert and estimate the damage potential of the account, then rank alerts by risk × impact.',
    'Build a responsive, accessible web dashboard with an alert workflow, a live Scenario Lab and an employee self-view.',
    'Evaluate accuracy, ablations, robustness and fairness, and protect privacy with pseudonymisation and an audit log.',
  ]),
  H2('1.5 Scope'),
  P('HCRS is an academic prototype. It runs on a simulated organisation rather than live enterprise logs, so the evaluation demonstrates that the method behaves as designed, not its real-world accuracy. The system supports a single organisation, processes daily aggregates (not real-time streams) and is intended as a decision-support tool for human analysts. It does not take automated enforcement actions.'),
  H2('1.6 Organisation of the Report'),
  P('Chapter 2 reviews related work. Chapter 3 analyses requirements and feasibility. Chapter 4 presents the system design. Chapter 5 describes the methodology and implementation of each module. Chapter 6 reports testing and evaluation results. Chapter 7 discusses privacy, ethics and legal considerations. Chapter 8 concludes the report and outlines future work. Appendices give the API reference, the deployment guide and the project timeline.'),
]

// ================= CHAPTER 2 =================
const ch2 = [
  H1(2, 'Literature Review'),
  H2('2.1 Rule-Based Detection and SIEM Correlation'),
  P('Security Information and Event Management (SIEM) platforms correlate log events against predefined rules, such as “more than five failed sign-ins in ten minutes”. Rules are transparent, auditable and easy to explain to non-specialists, which is why they remain the backbone of most security operations centres. Their limitation is coverage: a rule detects only what its author anticipated, and broad rules generate alert fatigue. HCRS keeps rules as its largest component (55%) because of their transparency, but complements them with signals that can detect what the rules miss.'),
  H2('2.2 User and Entity Behaviour Analytics'),
  P('User and Entity Behaviour Analytics (UEBA) compares current behaviour with a learned baseline for each user or peer group. Context matters: downloading 2 GB may be normal for a data engineer and highly unusual for an HR executive. Personal baselines reduce false positives caused by legitimate differences between roles and shifts. A known weakness is **baseline poisoning** or drift: if an attacker or insider increases activity gradually, a rolling baseline adapts and the abnormal behaviour becomes the new normal. HCRS addresses this with a *baseline guard* that also compares behaviour with a frozen reference period.'),
  H2('2.3 Unsupervised Anomaly Detection'),
  P('Isolation Forest, introduced by Liu, Ting and Zhou [1], isolates observations by random recursive partitioning; anomalies require fewer splits to isolate and therefore have shorter average path lengths. It needs no labels, scales well and is available in scikit-learn [2]. However, an anomaly is not necessarily malicious, and tree ensembles are hard to explain. HCRS limits the model to 20% of the score and explains each anomaly by measuring how much the score falls when each feature is replaced with the user\'s typical value.'),
  H2('2.4 Insider-Threat Research'),
  P('The CERT Insider Threat Center has documented behavioural indicators of insider threats, such as data movement around resignation, access outside role and policy violations [5]. The CERT synthetic insider-threat datasets [4] showed that realistic simulated data can support research when real logs cannot be shared. HCRS follows the same approach: it simulates an organisation with injected ground-truth scenarios, and its rules encode CERT-style indicators such as data movement during a notice period.'),
  H2('2.5 Identity Attacks and the AI Era'),
  P('Recent attacks increasingly target identity rather than infrastructure. MFA fatigue (or “push bombing”) floods a user with authentication prompts until one is approved, and is catalogued by MITRE ATT&CK as technique T1621 [6]. Generative AI has added two new human risks: employees pasting confidential data into unapproved AI tools (“shadow AI”), and deepfake voice or video calls that impersonate executives. Most published behavioural scores predate these risks; HCRS includes explicit features and rules for them.'),
  H2('2.6 Summary and Research Gap'),
  ...Tbl(2, 'Comparison of existing approaches and the HCRS response', ['Approach', 'Strength', 'Limitation', 'HCRS response'], [
    ['Rule-based correlation (SIEM)', 'Transparent, auditable', 'Misses new patterns; alert fatigue', '18 rules with reason codes, one of three signals'],
    ['UEBA / personal baselines', 'Context-aware', 'Slow drift retrains the baseline', 'Frozen reference baseline (guard)'],
    ['Isolation Forest', 'Finds unknown outliers without labels', 'Unusual ≠ malicious; opaque', 'Feature-level explanations; 20% weight'],
    ['Single risk scores', 'Easy to rank', 'No threat type or impact', 'Threat-type diagnosis and blast radius'],
    ['Insider-threat programmes', 'Real behavioural indicators', 'Privacy and fairness concerns', 'Pseudonyms, audited reveal, fairness check'],
  ], [2200, 2100, 2400, 2660]),
  P('The review shows that existing approaches each solve part of the problem. No single, openly documented tool combines an explainable hybrid score, a diagnosis of the threat type, an estimate of damage potential, AI-era signals and built-in privacy safeguards in one analyst workflow. HCRS is designed to fill this gap.'),
]

// ================= CHAPTER 3 =================
const ch3 = [
  H1(3, 'System Requirements and Analysis'),
  H2('3.1 Stakeholders'),
  ...Bul(['**Security analyst:** reviews ranked alerts, investigates evidence, records verdicts and, with a logged reason, reveals an identity.',
    '**Employee:** sees their own score, the behaviours behind it and how to lower it.',
    '**Project evaluator / demonstrator:** runs scenarios in the Scenario Lab and inspects the evaluation page.',
    '**Developer / administrator:** deploys the system and configures weights and bands.']),
  H2('3.2 Functional Requirements'),
  ...Tbl(3, 'Functional requirements', ['ID', 'Requirement'], [
    ['FR1', 'Generate a simulated organisation (employees, roles, systems) and 30 days of activity with injected labelled scenarios.'],
    ['FR2', 'Extract 25 behavioural features per user per day.'],
    ['FR3', 'Compute rule, baseline and anomaly scores and combine them into a 0–100 HCRS with Low / Medium / High bands.'],
    ['FR4', 'Attach reasons to every score: rule reason codes, baseline deviations and model feature attributions.'],
    ['FR5', 'Diagnose the threat type (compromised, insider, careless) with confidence and a response playbook.'],
    ['FR6', 'Compute damage potential (impact), a risk × impact quadrant and a priority for every user.'],
    ['FR7', 'Show an alert queue that can be filtered and sorted, with one page per alert and analyst verdicts with undo.'],
    ['FR8', 'Reveal a real identity only with a written reason, and record every reveal and verdict in an audit log.'],
    ['FR9', 'Inject attack or benign scenarios into any employee at a chosen intensity and recompute live.'],
    ['FR10', 'Report evaluation metrics, ablations, weight search, baseline-guard test and fairness by group.'],
    ['FR11', 'Provide an employee self-view with personal tips.'],
  ], [900, CW - 900]),
  H2('3.3 Non-Functional Requirements'),
  ...Bul(['**Explainability:** no score is shown without its reasons.',
    '**Performance:** the full pipeline (44 users × 30 days) recomputes in a few seconds; API responses are interactive.',
    '**Usability and accessibility:** responsive layout for desktop and phones, keyboard navigation, readable contrast, light and dark themes, reduced-motion support.',
    '**Privacy:** pseudonyms by default; only behavioural metadata is processed.',
    '**Portability:** runs on Windows, macOS and Linux; deployable on free hosting tiers.',
    '**Maintainability:** modular backend packages and an automated test suite.']),
  H2('3.4 Hardware and Software Requirements'),
  ...Tbl(3, 'Development and runtime environment', ['Item', 'Requirement'], [
    ['Processor / memory', 'Any modern x64 or ARM CPU; 4 GB RAM or more'],
    ['Operating system', 'Windows 10/11, macOS or Linux'],
    ['Backend', 'Python 3.11+ (tested on 3.12 and 3.14), FastAPI, Uvicorn, pandas, NumPy, scikit-learn, SQLite'],
    ['Frontend', 'Node.js 20+, React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Recharts, react-force-graph'],
    ['Testing', 'pytest, FastAPI TestClient; TypeScript compiler checks'],
    ['Hosting', 'Render (API) and Vercel (web app), free tiers'],
    ['Client', 'Any modern browser (Chrome, Edge, Safari, Firefox), desktop or mobile'],
  ], [2600, CW - 2600]),
  H2('3.5 Feasibility'),
  P('**Technical feasibility:** every component uses mature open-source libraries; the team had prior experience with Python and web development. **Economic feasibility:** the project needs no paid software or services; hosting uses free tiers. **Operational feasibility:** the analyst workflow mirrors familiar alert-triage tools, and the employee view turns monitoring into coaching, which supports acceptance. **Legal feasibility:** using simulated data avoids processing personal data during development; Chapter 7 discusses what a real deployment would require.'),
]

// ================= CHAPTER 4 =================
const ch4 = [
  H1(4, 'System Design'),
  H2('4.1 Architecture'),
  P('HCRS follows a three-tier architecture: a data and analytics engine, a REST API and a single-page web application. Figure 4.1 shows the data flow. The engine generates (or, in a real deployment, ingests) events, aggregates them into daily features, runs the three scorers, combines them, and derives the diagnosis, impact and priority. The FastAPI layer exposes the results and stores analyst feedback and audit records in SQLite. The React application renders all views.'),
  ...Fig(4, path.join(FIG, 'architecture.png'), 'HCRS architecture and data flow', 6.3),
  H2('4.2 Backend Modules'),
  ...Tbl(4, 'Backend package structure', ['Module', 'Responsibility'], [
    ['`data/`', 'Simulated organisation: departments, roles, systems and their sensitivity, personas and attack scenarios'],
    ['`features/`', 'Raw events → 25 features per user-day'],
    ['`scoring/rules.py`', '18 rules with points, reason codes, archetype weights and employee tips'],
    ['`scoring/baseline.py`', 'Rolling personal / peer baseline, frozen reference guard, deviation score'],
    ['`scoring/anomaly.py`', 'Isolation Forest model, normalisation and feature attributions'],
    ['`diagnosis/`', 'Threat-type classifier and response playbooks'],
    ['`impact/`', 'Blast radius, quadrant and priority'],
    ['`evaluation/`', 'Metrics, ablation, weight search, guard test and fairness'],
    ['`engine.py`', 'Runs the pipeline, keeps the current state and answers queries; simulation and reset'],
    ['`store.py`', 'SQLite persistence for analyst feedback and the audit log'],
    ['`main.py`', 'FastAPI application: 17 REST endpoints, validation and CORS'],
  ], [2500, CW - 2500]),
  H2('4.3 Data Model'),
  P('The simulated organisation has 44 employees in seven departments (Engineering, IT Operations, Finance, HR, Sales, Support and Analytics). Each employee has a role, a privilege level from 1 to 5, a shift (day or night), a home city, known devices and a set of systems. The organisation has 19 systems rated for sensitivity from 1 (Internal Wiki) to 5 (Active Directory, Production Database, Firewall Console, Payroll, HR Information System).'),
  P('Events are generated per user per day and aggregated into one feature row per user-day (44 × 30 = 1,320 rows). The SQLite store has two tables: `feedback` (alert ID, verdict, note, timestamp) and `audit` (action, target, reason, timestamp).'),
  H2('4.4 API Design'),
  P('The API is resource-oriented and read-mostly. Read endpoints return pre-computed JSON for the dashboard; write endpoints record verdicts, reveals and simulations. Inputs are validated with Pydantic models; a reveal is rejected unless the reason has at least ten characters. The complete endpoint list is given in Appendix A.'),
  H2('4.5 User Interface Design'),
  P('The interface was designed around the analyst\'s three questions — *how risky, what kind, how much damage* — and follows Apple-style system colours with translucent “glass” panels, a light/dark/automatic theme and calm, purposeful motion. Navigation is grouped into **Monitor** (Overview, Alerts, People), **Analyse** (Risk Matrix, Blast Radius, Scenario Lab, Evaluation) and **People first** (Employee View, Privacy & Ethics). On phones the sidebar becomes a bottom tab bar. Design decisions include:'),
  ...Bul(['**Risk rings:** a concentric ring chart shows the total score and its three components at a glance.',
    '**Progressive disclosure:** alerts open on their own page; evidence is grouped into Summary, Evidence and Activity tabs.',
    '**Calm motion:** spring-based transitions, no flashing; respects the operating system\'s reduced-motion setting.',
    '**Accessibility:** semantic roles, keyboard-operable pickers and tabs, visible focus states and sufficient contrast in both themes.',
    '**Trust signals:** every page that shows a score repeats that a score is a prompt for review, not proof.']),
]

// ================= CHAPTER 5 =================
const rulesRows = [
  ['R01', 'Repeated failed sign-ins', 'Identity', '≥ 5 failed (≥ 10 → 25 pts)', '15–25'],
  ['R02', 'MFA push bombing', 'Identity', '≥ 3 MFA prompts denied', '15'],
  ['R03', 'MFA fatigue approval', 'Identity', 'Approval after repeated denials', '25'],
  ['R04', 'Impossible travel', 'Identity', 'India and abroad on the same day', '25'],
  ['R05', 'New device sign-in from abroad', 'Identity', 'New device and foreign sign-in', '20'],
  ['R06', 'Off-hours activity', 'Access', '≥ 3 off-shift sign-ins / file actions', '8'],
  ['R07', 'Access outside role', 'Access', '≥ 1 system not used by the role', '15–25'],
  ['R08', 'Bulk sensitive-file access', 'Data', '≥ 25 sensitive files', '12'],
  ['R09', 'Large download volume', 'Data', '≥ 1,000 MB (≥ 3,000 → 22)', '12–22'],
  ['R10', 'USB data transfer', 'Data', '≥ 100 MB to removable media', '15'],
  ['R11', 'External e-mail with attachments', 'Data', '≥ 6 external attachments', '10'],
  ['R12', 'Data movement during notice period', 'Context', 'Data movement while serving notice', '10'],
  ['R13', 'Phishing simulation clicked', 'Awareness', '≥ 1 click', '15'],
  ['R14', 'Security warnings ignored', 'Awareness', '≥ 2 warnings clicked through', '12'],
  ['R15', 'Deepfake simulation failed', 'AI-era', 'Acted on a deepfake request', '15'],
  ['R16', 'Unapproved AI tool (shadow AI)', 'AI-era', '≥ 1 use (≥ 3 → 12)', '8–12'],
  ['R17', 'Sensitive data pasted into AI', 'AI-era', '≥ 1 sensitive paste', '18'],
  ['R18', 'Recurring risky habits', 'Awareness', 'Risky actions on ≥ 3 of 14 days', '20–30'],
]
const ch5 = [
  H1(5, 'Methodology and Implementation'),
  H2('5.1 Simulated Organisation and Scenarios'),
  P(`A seeded generator (seed 42) produces 30 days of activity for 44 employees: ${SUM.events_total.toLocaleString('en-IN')} events in total. Normal behaviour depends on role, privilege, shift and personal habits, with random day-to-day variation, so the baseline has genuine noise to cope with. Eleven ground-truth scenarios are injected:`),
  ...Bul(['**3 account takeovers:** password spraying from abroad, MFA push bombing, then access to systems outside the role.',
    '**3 slow insider exfiltrations:** sensitive-file access, downloads, USB copies and external attachments that grow gradually, some during a notice period — the case the baseline guard is designed for.',
    '**4 careless users:** phishing clicks, ignored warnings, shadow-AI use and sensitive pastes into chatbots.',
    '**1 benign business traveller:** sign-ins from another Indian city on a known device, which should stay Low.']),
  P('In total the labels mark 99 threat user-days and 1,221 normal user-days.'),
  H2('5.2 Feature Extraction'),
  P('Events are aggregated into 25 features per user-day, grouped as identity (sign-ins, failed sign-ins, off-hours, new-device and foreign sign-ins, impossible travel, MFA denials and fatigue approvals), access (files, sensitive files, systems used, systems outside role, off-hours file activity), data movement (MB downloaded, USB writes and MB, external e-mails and attachments), awareness (phishing clicks, warnings ignored, deepfake failures, risky-habit days in the last 14) and AI-era (AI uses, unapproved AI uses, sensitive pastes). Only counts and volumes are kept; no content is processed.'),
  H2('5.3 Rule Engine (55%)'),
  P('Eighteen rules encode known risky behaviours (Table 5.1). Each rule returns points, a human-readable reason (for example “7 MFA prompts denied”), a tip for the employee and archetype weights used by the diagnosis. The rule score is the sum of points, capped at 100.'),
  ...Tbl(5, 'The 18 HCRS rules', ['Code', 'Rule', 'Category', 'Condition (per day)', 'Points'], rulesRows, [800, 2900, 1200, 3460, 1000], { size: 20 }),
  H2('5.4 Personal Baseline and Baseline Guard (25%)'),
  P('For each user-day and each of 15 baseline features, HCRS computes a z-score against the user\'s previous 14 days. If the user has fewer than five days of history, the department peer group is used instead. Standard deviations are floored (at 1, or 25 MB for volumes, and at 15% of the mean) so that a perfectly regular user does not produce infinite z-scores. Only increases count as risk, and the first two standard deviations are treated as normal variation:'),
  Eq('excessᵢ = clip(zᵢ − 2, 0, 10)          baseline = 100 × (1 − e^(−S/6)),  S = sum of the three largest excesses'),
  P('**Baseline guard.** A rolling baseline adapts to slow change: an insider who increases downloads a little each day can make exfiltration look normal. The guard also computes deviations against a frozen reference baseline from the first 14 days and uses whichever deviation is larger. It records the drift between the rolling and reference means, which is shown on the investigation page.'),
  H2('5.5 Isolation Forest (20%)'),
  P('An Isolation Forest with 300 trees and 256 samples per tree is fitted on log-transformed features from all user-days. The raw anomaly score is normalised to 0–100 using the range observed in training. To explain a flagged day, each feature is replaced in turn by the user\'s typical value and the drop in anomaly score is measured; the largest drops are reported as “what the model noticed”.'),
  H2('5.6 Hybrid Score, Decay and Bands'),
  Eq('HCRS = 0.55 × Rules + 0.25 × Baseline + 0.20 × Anomaly        (clipped to 0–100)'),
  P('A person\'s current score is the highest daily score in the last seven days, multiplied by 0.85 for each day of age. This keeps a serious event visible for about a week while letting old events fade. Scores are banded Low (0–29), Medium (30–59) and High (60–100) using half-up rounding. The weights 55/25/20 are project settings from the synopsis; Section 6.4 tests them against alternatives.'),
  H2('5.7 Threat-Type Diagnosis'),
  P('Every rule and baseline feature carries weights for three archetypes (for example, MFA push bombing is 100% *compromised*; large downloads are 70% *insider* and 30% *compromised*). Over the last seven days, evidence for each archetype is accumulated as rule points × archetype weight plus baseline excess × feature weight, with the same 0.85 daily decay. The evidence is normalised into confidences. If the user is in the Low band there is no diagnosis; if the top two archetypes are within 15 percentage points the alert is labelled *mixed*; otherwise it is *clear*.'),
  ...Tbl(5, 'Threat archetypes and response playbooks', ['Archetype', 'Typical evidence', 'Recommended response'], [
    ['Compromised account', 'Failed sign-ins, MFA push bombing, impossible travel, new device abroad, systems outside role', 'Force password reset and revoke sessions; re-register MFA; review systems accessed'],
    ['Insider exfiltration', 'Bulk sensitive files, large downloads, USB copies, external attachments, notice period', 'Escalate to security lead and HR (do not confront); review DLP logs; restrict sensitive shares'],
    ['Careless behaviour', 'Phishing clicks, ignored warnings, shadow AI, sensitive pastes into AI', 'Targeted micro-training; coaching nudge naming the behaviours; re-check in two weeks'],
  ], [2000, 3700, 3660]),
  H2('5.8 Blast Radius, Quadrant and Priority'),
  P('Damage potential (impact) estimates how bad it would be if the account were misused:'),
  Eq('impact = 100 × (0.40 × privilege′ + 0.35 × max sensitivity′ + 0.25 × reach)'),
  P('where privilege′ and sensitivity′ rescale the 1–5 levels to 0–1, and reach = min(1, (systems + lateral colleagues / 5) / 9). Lateral colleagues are other employees who share at least one sensitive system (sensitivity ≥ 4) with the user, representing lateral-movement potential. Each user is placed in a quadrant using risk ≥ 30 and impact ≥ 50: **Act now** (high risk, high impact), **Investigate** (high risk), **Watch closely** (high impact) and **Routine**. Alerts are ranked by:'),
  Eq('priority = risk × (0.6 + 0.4 × impact / 100)'),
  P(`On the simulated organisation today, ${SUM.quadrants['Act now']} employees fall in Act now, ${SUM.quadrants.Investigate} in Investigate, ${SUM.quadrants['Watch closely']} in Watch closely and ${SUM.quadrants.Routine} in Routine.`),
  H2('5.9 Counterfactual Explanations'),
  P('For the peak day, HCRS removes the points of each fired rule in turn and recomputes the hybrid score, producing statements such as “Without the USB transfer, the score would drop from 83 to 71 (still High)”. These counterfactuals are shown to analysts and, in coaching language, to employees.'),
  H2('5.10 Backend Implementation'),
  P('The backend is a FastAPI application (about 1,800 lines of Python). On start-up the engine generates the organisation, extracts features, fits the model and computes all scores, then serves requests from memory. Simulation requests clone the affected user\'s events, inject the scenario at the chosen intensity, and recompute the pipeline; a reset restores the original state. Analyst verdicts and identity reveals are written to SQLite. Configuration (seed, CORS origins) comes from environment variables so the same code runs locally and on Render.'),
  H2('5.11 Frontend Implementation'),
  P('The frontend is a React 19 single-page application written in TypeScript (about 3,600 lines) and built with Vite. Tailwind CSS v4 provides styling with custom design tokens for the light and dark themes; Framer Motion provides transitions; Recharts draws trend and evaluation charts; react-force-graph renders the blast-radius graph. Routes are lazy-loaded so the first page loads quickly. Each page fetches from the API through a small typed client, and a data-version context refreshes all views after a simulation or reset.'),
  P('Notable components include a searchable, grouped picker with keyboard navigation; a segmented control; a toast system with undo; the risk-ring chart; a hover list on the risk matrix that opens at the pointer; and an interactive force graph with padded hit areas, click-to-centre and Ctrl/⌘ + scroll zoom. Figures 5.1 to 5.10 show the main screens.'),
  ...Fig(5, path.join(SHOT, 'light', 'landing.jpg'), 'Landing page: the three questions HCRS answers, with a link to the dashboard and the live Scenario Lab', 6.2),
  ...Fig(5, path.join(SHOT, 'light', 'overview.jpg'), 'Overview dashboard: organisation health, threat types, risk trend and top priorities', 6.2),
  P('Every screen has a light and a dark theme. The theme follows the device setting by default and can be switched from the header; the choice is remembered on the device (Figure 5.3).'),
  ...Fig(5, path.join(SHOT, 'extra', 'themes.jpg'), 'The same Overview screen in the light theme (left) and the dark theme (right)', 6.3),
  ...Fig(5, path.join(SHOT, 'light', 'investigation.jpg'), 'Investigation page: score breakdown, diagnosis, 30-day history and damage potential', 6.2),
  ...Fig(5, path.join(SHOT, 'light', 'evidence.jpg'), 'Evidence tab of the investigation page: the rules that fired, with points and the events behind each one', 6.2),
  ...Fig(5, path.join(SHOT, 'light', 'alerts.jpg'), 'Alert queue sorted by priority, with filters and one page per alert', 6.2),
  ...Fig(5, path.join(SHOT, 'light', 'matrix.jpg'), 'Risk × damage matrix: every employee as one dot, coloured by threat type', 6.2),
  ...Fig(5, path.join(SHOT, 'dark', 'blast.jpg'), 'Blast-radius graph (dark theme): systems and colleagues reachable from the selected account', 6.2),
  ...Fig(5, path.join(SHOT, 'light', 'lab.jpg'), 'Scenario Lab: choose a scenario, a target and an intensity, then run it live', 6.2),
  P('On phones the side bar becomes a bottom tab bar and tables become cards, so analysts can triage alerts away from a desk (Figure 5.10).'),
  ...Fig(5, path.join(SHOT, 'extra', 'mobile3.jpg'), 'Phone layout: Overview in the light and dark themes, and the Alerts queue', 6.0),
  H2('5.12 Deployment'),
  P('The system is hosted on free cloud tiers. The FastAPI backend runs on Render from the `render.yaml` blueprint, and the React app is built and served by Vercel from the `frontend` folder, with `VITE_API_URL` pointing it at the backend. Both redeploy automatically when the GitHub repository is updated. The live addresses are listed in Appendix B. Figure 5.11 shows the hosted site.'),
  ...Fig(5, path.join(SHOT, 'extra', 'live.jpg'), 'The live deployment at https://hcrs-tau.vercel.app', 6.2),
]

// ================= CHAPTER 6 =================
const ch6 = [
  H1(6, 'Testing and Results'),
  H2('6.1 Testing Strategy'),
  P('Testing combined automated unit and integration tests, type checking and manual end-to-end testing in desktop and mobile browsers. The backend suite (pytest, 24 test cases) runs the full pipeline and the API in about 12 seconds. All 24 tests pass.'),
  ...Tbl(6, 'Automated test cases', ['Area', 'What is tested'], [
    ['Bands', 'Boundary values 0, 29, 29.5, 30, 59, 59.5, 60 and 100 map to the correct band'],
    ['Score combination', 'Weights are applied and the result is clipped to 0–100'],
    ['Rules', 'A clean day fires no rules; failed-sign-in tiers; AI-era rules and reason codes; rule cap at 100'],
    ['Baseline', 'Deviation score increases monotonically with excess'],
    ['Pipeline', 'All scores in range; every threat scenario detected and correctly diagnosed; benign traveller stays Low'],
    ['Simulation', 'An injected attack raises the score and reset restores it; benign scenarios never reach High'],
    ['Evaluation', 'The evaluation report has the expected structure'],
    ['API', 'All endpoints respond; validation rejects short reveal reasons; reveals are audited; feedback round-trip'],
  ], [2200, CW - 2200]),
  P('The frontend is checked with the TypeScript compiler and a production build. Manual testing covered every page in light and dark themes, at desktop, tablet and phone widths, with keyboard-only navigation, and with the operating system\'s reduced-motion setting enabled.'),
  H2('6.2 Evaluation Method'),
  P('Because the scenarios are injected, every user-day has a ground-truth label. Day-level metrics treat each of the 1,320 user-days as a sample (99 positive). User-level metrics treat each of the 44 employees as a sample (10 threat users). PR-AUC is the primary metric because positives are rare (7.5% of days). Results are reported at the Medium (≥ 29.5) and High (≥ 59.5) thresholds.'),
  H2('6.3 Detection Accuracy'),
  ...Tbl(6, 'Day-level detection results', ['Metric', 'At Medium (≥ 30)', 'At High (≥ 60)'], [
    ['Precision', pct(med.precision), pct(hi.precision)], ['Recall', pct(med.recall), pct(hi.recall)], ['F1 score', med.f1.toFixed(3), hi.f1.toFixed(3)],
    ['False-positive rate', pct(med.false_positive_rate, 2), pct(hi.false_positive_rate, 2)],
    ['True / false positives', `${med.tp} / ${med.fp}`, `${hi.tp} / ${hi.fp}`], ['False negatives', String(med.fn), String(hi.fn)],
  ], [3360, 3000, 3000], { align: [AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER] }),
  P(`Threshold-free, HCRS reaches a PR-AUC of **${day.pr_auc}** and a ROC-AUC of **${day.roc_auc}**. At the Medium threshold only ${med.fp} of ${(med.fp + med.tn).toLocaleString('en-IN')} normal days are flagged. The High band is deliberately conservative: it has no false positives, and most of the days it misses are careless-behaviour days that are better handled by coaching than escalation. At user level, ${um.tp} of ${usr.threat_users} threat users reach Medium and none of the ${usr.total_users - usr.threat_users} innocent users do (precision ${pct(um.precision, 0)}, recall ${pct(um.recall, 0)}). The benign business traveller scores ${usr.benign_traveller.score} (Low).`),
  ...Fig(6, path.join(FIG, 'per_type.png'), 'Share of threat days detected, by threat type', 5.8),
  P('Compromised accounts are always detected, and at High, because identity rules are strong and specific. Slow insiders are detected at Medium on 97% of days. Careless behaviour is caught at Medium on 72% of days but rarely reaches High, which matches its intended response.'),
  H2('6.4 Ablation and Weight Search'),
  P('To test whether each signal earns its weight, the evaluation recomputes PR-AUC for every subset of signals (Figure 6.2). The full 55/25/20 blend scores higher than any single signal or pair. The baseline is weak on its own (0.569) because normal day-to-day variation is large, but it adds context that the rules miss.'),
  ...Fig(6, path.join(FIG, 'ablation.png'), 'Ablation study: PR-AUC of each combination of signals', 5.8),
  P(`A grid search over weights found the best combination at ${ws.best.rules} / ${ws.best.baseline} / ${ws.best.anomaly} with PR-AUC ${ws.best.pr_auc}, only 0.001 above the defaults (${ws.current.pr_auc}). Because the search is tuned on the same simulated data, the improvement is not meaningful, and the documented defaults were kept.`),
  H2('6.5 Threat-Type Diagnosis'),
  ...Fig(6, path.join(FIG, 'confusion.png'), 'Diagnosis confusion matrix at user level', 4.6),
  P(`All ${usr.diagnosis_confusion.compromised.compromised + usr.diagnosis_confusion.insider.insider + usr.diagnosis_confusion.careless.careless} threat users who were flagged received the correct diagnosis (accuracy ${pct(usr.diagnosis_accuracy, 0)}). The two careless users who were not flagged never crossed the Medium band, so no diagnosis was produced for them.`),
  H2('6.6 Baseline Guard'),
  P(`On the ${bg.insider_days} slow-insider days, the baseline component averages **${bg.baseline_signal_with_guard}** with the guard and only **${bg.baseline_signal_without_guard}** without it, showing that the rolling baseline had absorbed much of the gradual increase. Detection at Medium improves from ${pct(bg.detected_medium_without_guard)} to ${pct(bg.detected_medium_with_guard)}. The guard therefore does what it was designed for: it stops slow drift from becoming the new normal.`),
  H2('6.7 Fairness'),
  ...Tbl(6, 'False-alarm rate at Medium by group', ['Group', 'Normal days', 'False-alarm rate'],
    [...EV.fairness.by_shift.map(g => [`${g.group[0].toUpperCase() + g.group.slice(1)} shift`, String(g.days), pct(g.fpr_medium, 2)]),
     ...EV.fairness.by_department.map(g => [g.group, String(g.days), pct(g.fpr_medium, 2)])],
    [3800, 2600, 2960], { align: [AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.CENTER] }),
  P('Night-shift workers are not penalised for working at night, because off-hours rules are evaluated against each person\'s own shift. The only department with any false alarm is Analytics (2 of 90 days), whose role involves legitimately large data access; this is a known trade-off and a candidate for a role-specific threshold.'),
  H2('6.8 Organisation Trend'),
  ...Fig(6, path.join(FIG, 'daily.png'), 'Average score and number of High-risk employees over the 30 simulated days', 6.0),
  P('Scores are near zero in the first days while baselines form, then rise as injected scenarios begin. The number of High-risk employees grows towards the end of the window as the slow insiders escalate, matching the scenario design.'),
  H2('6.9 Evaluation in the Application'),
  P('All the results in this chapter are computed by the backend evaluation module and shown on the Evaluation page of the application (Figure 6.5), so examiners can check them on the live site.'),
  ...Fig(6, path.join(SHOT, 'light', 'evaluation.jpg'), 'Evaluation page: headline metrics, ablation study, detection by threat type and fairness', 6.2),
  H2('6.10 Discussion'),
  P('The results show that the hybrid design works as intended on data with known ground truth: rules provide precision and explanations, the baseline adds personal context, and the anomaly model catches combinations that no single rule covers. The numbers should not be read as real-world accuracy. The simulated organisation was designed by the same team that designed the rules, so real deployments would see more varied behaviour and lower scores. Chapter 8 lists how this would be validated.'),
]

// ================= CHAPTER 7 =================
const ch7 = [
  H1(7, 'Privacy, Ethics and Legal Considerations'),
  P('Behavioural monitoring affects people\'s working lives. HCRS therefore treats privacy and fairness as product features, not as a policy appendix.'),
  H2('7.1 Privacy by Design'),
  ...Bul(['**Pseudonymous by default:** analysts see “Employee 1017”, not names. Revealing a real identity requires a written reason of at least ten characters and is recorded in the audit log.',
    '**Metadata, not content:** only counts and volumes are processed; e-mail bodies, file contents and AI prompts are never read.',
    '**Human in the loop:** a score prioritises human review. HCRS never triggers automatic disciplinary action.',
    '**Transparency to employees:** the Employee View shows each person their own score, its reasons and how to lower it, in coaching language.',
    '**Fairness checked:** false-alarm rates are compared across shifts and departments on every run.',
    '**Audit trail:** identity reveals and analyst verdicts are logged with time and reason.']),
  P('Figures 7.1 and 7.2 show how these principles appear in the application.'),
  ...Fig(7, path.join(SHOT, 'light', 'employee.jpg'), 'Employee View: each person sees their own score, its reasons and coaching on how to lower it', 6.2),
  ...Fig(7, path.join(SHOT, 'light', 'privacy.jpg'), 'Privacy page: what is collected, what is never collected, and how identities are protected', 6.2),
  H2('7.2 Digital Personal Data Protection Act, 2023'),
  ...Tbl(7, 'Mapping of DPDP Act principles to HCRS', ['Principle', 'How HCRS addresses it'], [
    ['Purpose limitation', 'Data is used only to assess security risk.'],
    ['Lawful processing / legitimate use', 'Employment-related security processing, with notice to employees.'],
    ['Data minimisation', 'Only 25 daily behavioural counts are kept, not content.'],
    ['Accuracy and transparency', 'Every score is explained; employees can see their own score and reasons.'],
    ['Security safeguards', 'Pseudonyms, audited identity reveal; the API can be limited to the web app address (HCRS_CORS).'],
    ['Storage limitation', 'Analysis uses a rolling 30-day window.'],
  ], [3200, CW - 3200]),
  P('This prototype processes only simulated data. A real deployment would additionally need a legal review, a Data Protection Impact Assessment, an employee notice, role-based access control and a defined retention period.'),
  H2('7.3 Ethical Risks'),
  P('The main ethical risks are false positives that damage trust, chilling effects on legitimate work, and bias against groups whose normal work looks unusual (for example, night-shift staff or data analysts). HCRS mitigates these with personal baselines, shift-aware rules, conservative High thresholds, explanations for every score, an employee view and a fairness report — and by stating on every score page that a high score is a reason to look, not proof of wrongdoing.'),
]

// ================= CHAPTER 8 =================
const ch8 = [
  H1(8, 'Conclusion and Future Scope'),
  H2('8.1 Conclusion'),
  P('This project designed, built and evaluated the Human Cyber Risk Score, an explainable behavioural risk-scoring system that answers three questions an analyst needs answered: *how risky is this person, what kind of threat does it look like, and how much damage could it cause?* The hybrid score combines transparent rules, a personal baseline protected by a baseline guard, and an Isolation Forest. The threat-type diagnosis and the blast-radius model turn the score into a prioritised, actionable alert with a recommended response.'),
  P(`On a simulated organisation with known ground truth, HCRS reaches a PR-AUC of ${day.pr_auc} with ${med.fp} false alarms in ${(med.fp + med.tn).toLocaleString('en-IN')} normal days, diagnoses every flagged threat user correctly, keeps a benign traveller in the Low band and nearly doubles the baseline signal on slow-insider days through the guard. The full-stack implementation — a FastAPI backend with 24 passing tests and a responsive React dashboard with a live Scenario Lab, deployed at https://hcrs-tau.vercel.app with source code at https://github.com/Tarsh81/hcrs — shows that explainability, prioritisation and privacy can be delivered together in a usable product.`),
  H2('8.2 Limitations'),
  ...Bul(['Evaluation uses a simulated organisation, so results show that the method behaves as designed, not its real-world accuracy.',
    'Rule points and archetype weights are expert settings rather than learned parameters.',
    'Careless users often reach only the Medium band (5.6% of careless days reach High).',
    'The in-memory engine is sized for one organisation and processes daily aggregates, not streams.',
    'Free hosting tiers sleep when idle, so the first request after a pause is slow.']),
  H2('8.3 Future Scope'),
  ...Bul(['Validate on the public CERT insider-threat datasets and, with consent, on logs from a partner organisation.',
    'Ingest real telemetry: Microsoft Entra ID sign-ins, MFA logs, DLP, web proxy and SaaS audit events.',
    'Learn rule weights and thresholds from analyst verdicts (active learning from confirm / benign feedback).',
    'Model lateral-movement paths on the access graph and cluster peer groups automatically.',
    'Integrate with SOAR tools for one-click playbooks: reset password, open a ticket, assign training.',
    'Add role-based access control and per-department thresholds for production use.']),
]

// ================= REFERENCES & APPENDICES =================
const refs = [
  'F. T. Liu, K. M. Ting and Z.-H. Zhou, “Isolation Forest,” in *Proc. 8th IEEE Int. Conf. on Data Mining (ICDM)*, Pisa, Italy, 2008, pp. 413–422.',
  'F. Pedregosa *et al.*, “Scikit-learn: Machine Learning in Python,” *Journal of Machine Learning Research*, vol. 12, pp. 2825–2830, 2011.',
  'Verizon, *2024 Data Breach Investigations Report*, Verizon Business, 2024.',
  'J. Glasser and B. Lindauer, “Bridging the Gap: A Pragmatic Approach to Generating Insider Threat Data,” in *Proc. IEEE Security and Privacy Workshops*, 2013, pp. 98–104.',
  'D. Cappelli, A. Moore and R. Trzeciak, *The CERT Guide to Insider Threats*. Upper Saddle River, NJ: Addison-Wesley, 2012.',
  'MITRE ATT&CK, “T1621: Multi-Factor Authentication Request Generation.” [Online]. Available: https://attack.mitre.org/techniques/T1621/',
  'Government of India, *The Digital Personal Data Protection Act, 2023* (No. 22 of 2023), Ministry of Law and Justice, 2023.',
  'S. Ramírez, “FastAPI.” [Online]. Available: https://fastapi.tiangolo.com/',
  'Meta Open Source, “React.” [Online]. Available: https://react.dev/',
  'HCRS team, “Human Cyber Risk Score: Software Requirements Specification,” v1.0, School of Computer Science, UPES, 2026.',
]
const references = [
  H1(null, 'References'),
  ...refs.map((r, i) => new Paragraph({ spacing: { after: 120, line: 300 }, indent: { left: 567, hanging: 567 },
    children: [new TextRun({ text: `[${i + 1}]\t` }), ...runs(r)], tabStops: [{ type: 'left', position: 567 }] })),
]

const appA = [
  H1(null, 'Appendix A: API Reference'),
  ...Tbl('A', 'REST API endpoints', ['Method', 'Path', 'Purpose'], [
    ['GET', '/api/health', 'Health check used by the host'], ['GET', '/api/summary', 'KPIs, trend, threat types, quadrants, top priorities'],
    ['GET', '/api/users', 'Ranked list of employees'], ['GET', '/api/users/{id}', 'Full investigation: breakdown, reasons, diagnosis, impact, trend, what-if, events'],
    ['POST', '/api/users/{id}/reveal', 'Reveal real identity (reason required, audited)'], ['GET', '/api/audit', 'Audit log'],
    ['GET', '/api/alerts', 'Alert queue (one per user at Medium or above)'], ['POST', '/api/alerts/{id}/feedback', 'Analyst verdict: confirmed, benign or open'],
    ['GET', '/api/matrix', 'Risk × impact points'], ['GET', '/api/graph', 'Access graph for the blast-radius view'],
    ['GET', '/api/events/recent', 'Today\'s activity stream'], ['GET', '/api/scenarios', 'Available simulation scenarios'],
    ['POST', '/api/simulate', 'Inject a scenario into a user at an intensity'], ['POST', '/api/simulate/reset', 'Remove all simulations'],
    ['GET', '/api/evaluation', 'Metrics, ablation, weight search, guard test, fairness'], ['GET', '/api/me/{id}', 'Employee self-view'],
    ['GET', '/api/config', 'Weights, bands, rules and feature labels'],
  ], [1100, 3300, CW - 4400], { size: 20 }),
]
const appB = [
  H1(null, 'Appendix B: Installation and Deployment'),
  H3('Run locally'),
  ...Num(['Install Python 3.11+ and Node.js 20+.',
    'Backend: in `backend/`, run `pip install -r requirements-dev.txt`, then `uvicorn app.main:app --port 8000`. Interactive API documentation is served at `/docs`.',
    'Frontend: in `frontend/`, run `npm install`, then `npm run dev` and open http://localhost:5173. The development server forwards `/api` to the backend.',
    'Tests: in `backend/`, run `python -m pytest -q`.']),
  H3('Live deployment'),
  ...Tbl('B', 'Hosted system', ['Component', 'Address'], [
    ['Web application (Vercel)', 'https://hcrs-tau.vercel.app'],
    ['API (Render)', 'https://hcrs-api-h4vw.onrender.com'],
    ['API documentation', 'https://hcrs-api-h4vw.onrender.com/docs'],
    ['Source code (GitHub)', 'https://github.com/Tarsh81/hcrs'],
  ], [3000, CW - 3000]),
  H3('Deploy (free tiers)'),
  ...Num(['Push the `hcrs/` folder to a GitHub repository.',
    'Backend on Render: New → Blueprint → select the repository. Render reads `render.yaml` and starts the API with a health check on `/api/health`.',
    'Frontend on Vercel: New Project → import the repository → Root Directory `frontend` → set `VITE_API_URL` to the Render URL → Deploy. `vercel.json` rewrites all routes to the single-page app.',
    'On Render, set `HCRS_CORS` to the Vercel URL to restrict cross-origin access.',
    'Render\'s free plan sleeps when idle; open the site about a minute before a demonstration.']),
]
const appC = [
  H1(null, 'Appendix C: Project Timeline'),
  ...Fig('C', path.join(FIG, 'timeline.png'), 'Project activities and status (8 weeks)', 6.3),
  ...Tbl('C', 'Project activities', ['Activity', 'Duration', 'Depends on', 'Output'], [
    ['A. Requirements and scope', 'Week 1', '—', 'SRS, synopsis'],
    ['B. Design and data planning', 'Week 2', 'A', 'Architecture, organisation model, scenarios'],
    ['C. Features and scoring', 'Weeks 3–4', 'B', 'Feature extraction, rules, baseline'],
    ['D. ML, diagnosis and impact', 'Weeks 4–5', 'C', 'Isolation Forest, diagnosis, blast radius'],
    ['E. Dashboard and UI/UX', 'Weeks 5–6', 'C, D', 'React application'],
    ['F. Testing and evaluation', 'Week 7', 'D, E', 'Test suite, evaluation module'],
    ['G. Report, PPT and hosting', 'Week 8', 'F', 'This report, final presentation, live site'],
  ], [2900, 1400, 1500, 3560]),
]

// ================= DOCUMENT =================
const footer = new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 22 })] })] })
const page = { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1584, right: 962 } }   // A4; left 1.1", right 0.67" → CW 9360

const doc = new Document({
  creator: 'HCRS team', title: 'Human Cyber Risk Score (HCRS) – Major Project Report', description: 'B.Tech major project report, UPES',
  features: { updateFields: true },
  styles: {
    default: { document: { run: { font: FONT, size: 24 } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 32, bold: true, color: '000000' }, paragraph: { spacing: { before: 0, after: 360 }, alignment: AlignmentType.CENTER, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: '000000' }, paragraph: { spacing: { before: 280, after: 140 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 24, bold: true, color: '000000' }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] },
    { reference: 'num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 400 } } } }] },
  ] },
  sections: [
    { properties: { page }, children: cover },
    { properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN } } }, footers: { default: footer },
      children: [...declaration, ...certificate, ...ack, ...abstract, ...toc, ...abbrev] },
    { properties: { page: { ...page, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } }, footers: { default: footer },
      children: [...ch1, ...ch2, ...ch3, ...ch4, ...ch5, ...ch6, ...ch7, ...ch8, ...references, ...appA, ...appB, ...appC] },
  ],
})

Packer.toBuffer(doc).then(b => { fs.writeFileSync(OUT, b); console.log('wrote', OUT) })
