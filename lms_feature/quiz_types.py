"""Question types for the SSB Live Quiz.

Each question is stored as a Live Quiz Question row and, when a session starts,
turned into a plain dict (the "snapshot") that the session plays from:

    {
        "type": "single" | "truefalse" | "multi" | "short" | "order" | "poll",
        "text", "image", "time_limit", "points",
        "options": [{"key": "A", "text": ...}, ...],   # empty for "short"
        "correct": "B" | ["A", "C"] | ["C", "A", "B"] | ["teks", ...] | None,
        "display": "what to show as the right answer",
    }
"""

import random
import re
import unicodedata

import frappe
from frappe import _

KEYS = ("A", "B", "C", "D")

# Stored value in the doctype -> short code used by the screens.
TYPES = {
	"Single Choice": "single",
	"True or False": "truefalse",
	"Multiple Answers": "multi",
	"Short Answer": "short",
	"Ordering": "order",
	"Poll": "poll",
}
TRUE_FALSE = ("Benar", "Salah")
SHORT_MAX = 80


def type_code(row) -> str:
	return TYPES.get(row.get("question_type") or "Single Choice", "single")


def _options(row) -> list[str]:
	return [(row.get(f"option_{k.lower()}") or "").strip() for k in KEYS]


def validate_row(row, idx) -> None:
	"""Check one question and tidy it up. `row` is a Live Quiz Question."""
	kind = type_code(row)
	label = _("Question {0}").format(idx)
	if not (row.get("question") or "").strip():
		frappe.throw(_("{0}: write the question.").format(label))

	row.time_limit = min(max(int(row.get("time_limit") or 20), 5), 240)
	points = row.get("points")
	row.points = min(max(int(points if points is not None else 1000), 0), 5000)

	if kind == "truefalse":
		row.option_a, row.option_b, row.option_c, row.option_d = TRUE_FALSE[0], TRUE_FALSE[1], "", ""
		if row.get("correct_option") not in ("A", "B"):
			frappe.throw(_("{0}: choose whether the statement is true or false.").format(label))
		return

	if kind == "short":
		answers = [a.strip() for a in (row.get("accepted_answers") or "").splitlines() if a.strip()]
		if not answers:
			frappe.throw(_("{0}: add at least one accepted answer.").format(label))
		row.accepted_answers = "\n".join(a[:SHORT_MAX] for a in answers)
		return

	opts = _options(row)
	filled = [o for o in opts if o]
	# No gaps: A and B first, then C, then D.
	if any(not opts[i] and any(opts[i + 1 :]) for i in range(len(opts))):
		frappe.throw(_("{0}: fill the answers in order, without gaps.").format(label))
	need = 3 if kind == "order" else 2
	if len(filled) < need:
		frappe.throw(_("{0}: add at least {1} answers.").format(label, need))
	if len(set(o.lower() for o in filled)) != len(filled):
		frappe.throw(_("{0}: two answers have the same text.").format(label))

	if kind == "single":
		key = row.get("correct_option")
		if key not in KEYS or not opts[KEYS.index(key)]:
			frappe.throw(_("{0}: mark the correct answer.").format(label))
	elif kind == "multi":
		marked = [k for i, k in enumerate(KEYS) if opts[i] and row.get(f"correct_{k.lower()}")]
		if not marked:
			frappe.throw(_("{0}: mark at least one correct answer.").format(label))
	elif kind == "poll":
		row.points = 0


def snapshot(row, shuffle_answers: bool = False) -> dict:
	"""The question as the session plays it."""
	kind = type_code(row)
	base = {
		"type": kind,
		"text": row.get("question"),
		"image": row.get("image") or None,
		"time_limit": int(row.get("time_limit") or 20),
		"points": 0 if kind == "poll" else int(row.get("points") if row.get("points") is not None else 1000),
	}

	if kind == "short":
		answers = [a.strip() for a in (row.get("accepted_answers") or "").splitlines() if a.strip()]
		return {**base, "options": [], "correct": answers, "display": answers[0] if answers else ""}

	texts = [t for t in _options(row) if t]
	if kind == "truefalse":
		texts = list(TRUE_FALSE)
	items = list(enumerate(texts))  # (original position, text)

	if kind == "order" or (shuffle_answers and kind in ("single", "multi", "poll")):
		random.shuffle(items)
		if kind == "order" and len(items) > 1 and [i for i, _t in items] == sorted(i for i, _t in items):
			# Never show an ordering question already in the right order.
			items = items[1:] + items[:1]

	options = [{"key": KEYS[n], "text": t} for n, (_i, t) in enumerate(items)]
	key_of = {orig: KEYS[n] for n, (orig, _t) in enumerate(items)}

	if kind in ("single", "truefalse"):
		orig = KEYS.index(row.get("correct_option") or "A")
		correct = key_of.get(orig, "A")
		display = texts[orig] if orig < len(texts) else ""
	elif kind == "multi":
		origs = [i for i, k in enumerate(KEYS) if i < len(texts) and row.get(f"correct_{k.lower()}")]
		correct = sorted(key_of[i] for i in origs)
		display = ", ".join(texts[i] for i in origs)
	elif kind == "order":
		correct = [key_of[i] for i in range(len(texts))]
		display = " → ".join(texts)
	else:  # poll
		correct, display = None, ""

	return {**base, "options": options, "correct": correct, "display": display}


# ------------------------------------------------------------------ answers


def normalize(text: str) -> str:
	text = unicodedata.normalize("NFKD", text or "")
	text = "".join(c for c in text if not unicodedata.combining(c)).lower()
	text = re.sub(r"[^\w\s]", " ", text)
	return re.sub(r"\s+", " ", text).strip()


def _distance(a: str, b: str, cap: int) -> int:
	"""Levenshtein distance, giving up past `cap`."""
	if abs(len(a) - len(b)) > cap:
		return cap + 1
	prev = list(range(len(b) + 1))
	for i, ca in enumerate(a, 1):
		cur = [i]
		for j, cb in enumerate(b, 1):
			cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
		if min(cur) > cap:
			return cap + 1
		prev = cur
	return prev[-1]


def short_matches(given: str, accepted: list[str]) -> bool:
	g = normalize(given)
	if not g:
		return False
	for a in accepted:
		n = normalize(a)
		if g == n:
			return True
		# Forgive a typo in longer answers: 1 letter from 5 letters, 2 from 9.
		cap = 2 if len(n) >= 9 else 1 if len(n) >= 5 else 0
		if cap and _distance(g, n, cap) <= cap:
			return True
	return False


def read_answer(q: dict, raw) -> tuple[str, bool | None]:
	"""Validate what a player sent. Returns (value to store, correct?).
	`correct` is None for a poll, which has no right answer."""
	kind = q["type"]
	keys = [o["key"] for o in q["options"]]
	raw = raw if isinstance(raw, str) else ",".join(raw or []) if isinstance(raw, list) else str(raw or "")

	if kind == "short":
		text = re.sub(r"\s+", " ", re.sub(r"[<>]", "", raw)).strip()[:SHORT_MAX]
		if not text:
			frappe.throw(_("Type an answer first."))
		return text, short_matches(text, q["correct"])

	parts = [p for p in re.split(r"[,\s]+", raw.upper()) if p]
	if len(parts) == 1 and len(parts[0]) > 1 and kind in ("multi", "order"):
		parts = list(parts[0])  # "CABD" is the same as "C,A,B,D"
	if kind in ("single", "truefalse", "poll"):
		if len(parts) != 1 or parts[0] not in keys:
			frappe.throw(_("Unknown answer."))
		return parts[0], (None if kind == "poll" else parts[0] == q["correct"])
	if kind == "multi":
		chosen = sorted(set(parts))
		if not chosen or any(p not in keys for p in chosen):
			frappe.throw(_("Unknown answer."))
		return ",".join(chosen), chosen == sorted(q["correct"])
	if kind == "order":
		if sorted(parts) != sorted(keys):
			frappe.throw(_("Put every item in order first."))
		return ",".join(parts), parts == q["correct"]
	frappe.throw(_("Unknown answer."))


def review(q: dict, answers: list, avatar_of: dict) -> dict:
	"""What the host shows once the answer is revealed. `answers` are rows with
	player, nickname, choice, is_correct, in answer order."""
	kind = q["type"]
	face = lambda a: {"nickname": a.nickname, "avatar": avatar_of.get(a.player)}  # noqa: E731

	if kind in ("single", "truefalse", "poll", "multi"):
		dist, who = {o["key"]: 0 for o in q["options"]}, {o["key"]: [] for o in q["options"]}
		for a in answers:
			for k in (a.choice or "").split(","):
				if k in dist:
					dist[k] += 1
					who[k].append(face(a))
		return {"distribution": dist, "by_option": who}

	if kind == "order":
		right = [face(a) for a in answers if a.is_correct]
		wrong = [face(a) for a in answers if not a.is_correct]
		return {"distribution": {"right": len(right), "wrong": len(wrong)}, "by_option": {"right": right, "wrong": wrong}}

	# short answer: group the same answers together
	groups: dict[str, dict] = {}
	for a in answers:
		key = normalize(a.choice)
		g = groups.setdefault(key, {"text": a.choice, "count": 0, "correct": bool(a.is_correct), "players": []})
		g["count"] += 1
		g["players"].append(face(a))
	top = sorted(groups.values(), key=lambda g: (-g["count"], not g["correct"]))[:8]
	right = sum(1 for a in answers if a.is_correct)
	return {"groups": top, "distribution": {"right": right, "wrong": len(answers) - right}}
