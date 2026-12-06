"""Report charts from the API dumps (Times New Roman, print-friendly)."""
import json
from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

W = Path(__file__).resolve().parent.parent / 'work'
F = W / 'fig'
EV = json.loads((W / 'evaluation.json').read_text(encoding='utf8'))
SUM = json.loads((W / 'summary.json').read_text(encoding='utf8'))
plt.rcParams.update({'font.family': 'Times New Roman', 'font.size': 12, 'axes.spines.top': False, 'axes.spines.right': False,
                     'axes.edgecolor': '#9aa1a8', 'axes.labelcolor': '#191919', 'xtick.color': '#444', 'ytick.color': '#444'})
BLUE, LIGHT, RED, ORANGE, GREEN, PURPLE = '#1A6FC4', '#9CC9F0', '#C5221F', '#C25E00', '#1E7E34', '#8E3CB8'

# ablation
ab = EV['ablation']
fig, ax = plt.subplots(figsize=(7.5, 3.6), dpi=200)
names = [a['variant'] for a in ab][::-1]; vals = [a['pr_auc'] for a in ab][::-1]
bars = ax.barh(names, vals, color=[BLUE] + [LIGHT] * (len(vals) - 1), height=0.62)
for b, v in zip(bars, vals):
    ax.text(v + 0.004, b.get_y() + b.get_height() / 2, f'{v:.3f}', va='center', fontsize=11)
ax.set_xlim(0.5, 1.04); ax.set_xlabel('PR-AUC (day level)'); ax.grid(axis='x', color='#e5e7ea'); ax.set_axisbelow(True)
fig.tight_layout(); fig.savefig(F / 'ablation.png'); plt.close(fig)

# per type
pt = EV['per_type']
fig, ax = plt.subplots(figsize=(7.5, 3.4), dpi=200)
x = range(len(pt)); w = 0.36
m = [p['detected_medium'] for p in pt]; h = [p['detected_high'] for p in pt]
b1 = ax.bar([i - w / 2 for i in x], m, w, color=BLUE, label='Detected at Medium or above')
b2 = ax.bar([i + w / 2 for i in x], h, w, color=RED, label='Detected at High')
for bs in (b1, b2):
    for b in bs:
        ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 0.02, f'{b.get_height():.0%}', ha='center', fontsize=11)
ax.set_xticks(list(x), [f"{p['type'].capitalize()} ({p['days']} days)" for p in pt])
ax.set_ylim(0, 1.15); ax.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1.0)); ax.set_ylabel('Share of threat days')
ax.legend(frameon=False, loc='upper right'); ax.grid(axis='y', color='#e5e7ea'); ax.set_axisbelow(True)
fig.tight_layout(); fig.savefig(F / 'per_type.png'); plt.close(fig)

# daily trend
d = SUM['daily']
fig, ax = plt.subplots(figsize=(7.5, 3.0), dpi=200)
days = [r['date'][5:] for r in d]
ax.plot(days, [r['avg'] for r in d], color=BLUE, lw=2, label='Average score')
ax2 = ax.twinx(); ax2.spines['right'].set_visible(True)
ax2.bar(days, [r['high'] for r in d], color=RED, alpha=0.35, label='Users at High')
ax.set_ylabel('Average HCRS'); ax2.set_ylabel('Users at High')
ax.set_xticks(days[::4]); ax.grid(axis='y', color='#e5e7ea'); ax.set_zorder(ax2.get_zorder() + 1); ax.patch.set_visible(False)
h1, l1 = ax.get_legend_handles_labels(); h2, l2 = ax2.get_legend_handles_labels()
ax.legend(h1 + h2, l1 + l2, frameon=False, loc='upper left')
fig.tight_layout(); fig.savefig(F / 'daily.png'); plt.close(fig)

# confusion matrix
cm = EV['user_level']['diagnosis_confusion']
rows = ['compromised', 'insider', 'careless']; cols = rows + ['none']
fig, ax = plt.subplots(figsize=(5.4, 3.0), dpi=200)
data = [[cm[r][c] for c in cols] for r in rows]
ax.imshow(data, cmap='Blues', vmin=0, vmax=4)
for i, r in enumerate(data):
    for j, v in enumerate(r):
        ax.text(j, i, v, ha='center', va='center', fontsize=13, color='white' if v >= 2 else '#191919')
ax.set_xticks(range(4), ['Compromised', 'Insider', 'Careless', 'Not flagged']); ax.set_yticks(range(3), ['Compromised', 'Insider', 'Careless'])
ax.set_xlabel('Diagnosed as'); ax.set_ylabel('Ground truth'); [s.set_visible(False) for s in ax.spines.values()]
fig.tight_layout(); fig.savefig(F / 'confusion.png'); plt.close(fig)
print('ok')
