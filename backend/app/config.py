"""Central configuration for the HCRS engine.

Every number here is a documented *project setting*, not an empirically
validated optimum. The evaluation module measures how well they perform on
the simulated organisation.
"""
from datetime import date
import math
import os

SEED = int(os.getenv("HCRS_SEED", "42"))
N_DAYS = 30                      # length of the simulated history
START_DATE = date(2026, 11, 7)   # day 0 of the simulation
ROLLING_WINDOW = 14              # days of history used for the personal baseline
REFERENCE_DAYS = 14              # frozen reference baseline = first N days
MIN_HISTORY = 5                  # below this, fall back to the peer-group baseline

# Hybrid score weights (project settings from the synopsis)
WEIGHTS = {"rules": 0.55, "baseline": 0.25, "anomaly": 0.20}

# Baseline guard: also compare against the frozen reference baseline so that
# slow "train the baseline" drift cannot silently become the new normal.
BASELINE_GUARD = True

# A user's current score is the max of recent daily scores, decayed by age.
DECAY = 0.85
DECAY_WINDOW = 7

LOW_MAX = 29
MEDIUM_MAX = 59


def band_for(score: float) -> str:
    """Map a 0-100 score to Low (0-29), Medium (30-59) or High (60-100)."""
    s = int(math.floor(float(score) + 0.5))   # half-up rounding (Python's round() is banker's)
    if s > MEDIUM_MAX:
        return "High"
    if s > LOW_MAX:
        return "Medium"
    return "Low"
