"""Live Quiz pages inside the LMS: the quiz list, the question editor, session
history and results. The play and host screens live in live_quiz.py."""

import json
from io import BytesIO

import frappe
from frappe import _
from frappe.utils import cint, format_datetime, get_fullname

from lms_feature.live_quiz import _can_host, _session
from lms_feature.quiz_types import TYPES

KEYS = ("a", "b", "c", "d")
QUESTION_FIELDS = (
	["question_type", "question", "image", "time_limit", "points", "correct_option", "accepted_answers"]
	+ [f"option_{k}" for k in KEYS]
	+ [f"correct_{k}" for k in KEYS]
)
QUIZ_FIELDS = ["title", "description", "allow_guests", "shuffle_questions", "shuffle_answers", "mode"]


def _is_admin() -> bool:
	return frappe.session.user == "Administrator" or bool(
		set(frappe.get_roles()) & {"System Manager", "Moderator"}
	)


def _require_host():
	if not _can_host():
		frappe.throw(_("Only quiz hosts can do this."), frappe.PermissionError)


def _quiz_filters() -> dict:
	return {} if _is_admin() else {"owner": frappe.session.user}


def _session_filters() -> dict:
	return {} if _is_admin() else {"host": frappe.session.user}


def _sessions(filters: dict, limit: int) -> list[dict]:
	rows = frappe.get_all(
		"Live Quiz Session",
		filters,
		["name", "quiz", "quiz_title", "status", "pin", "creation", "ended_on", "host", "mode"],
		order_by="creation desc",
		limit=limit,
	)
	for r in rows:
		r.players = frappe.db.count("Live Quiz Player", {"session": r.name})
		top = frappe.get_all(
			"Live Quiz Player",
			{"session": r.name},
			["nickname", "avatar", "score"],
			order_by="score desc, creation asc",
			limit=1,
		)
		r.winner = top[0] if top and r.status == "Finished" else None
		r.active = r.status != "Finished"
		r.when = format_datetime(r.creation, "dd MMM yyyy HH:mm")
	return rows


@frappe.whitelist()
def get_overview() -> dict:
	"""Everything the Live Quiz page needs for the viewer."""
	out = {"can_host": _can_host(), "history": []}
	if out["can_host"]:
		quizzes = frappe.get_all(
			"Live Quiz",
			_quiz_filters(),
			["name", "title", "description", "modified", "owner", "allow_guests", "mode"],
			order_by="modified desc",
		)
		names = [q.name for q in quizzes]
		rows = (
			frappe.get_all(
				"Live Quiz Question",
				{"parenttype": "Live Quiz", "parent": ("in", names)},
				["parent", "question_type"],
			)
			if names
			else []
		)
		for q in quizzes:
			mine = [r for r in rows if r.parent == q.name]
			q.questions = len(mine)
			q.types = sorted({TYPES.get(r.question_type or "Single Choice", "single") for r in mine})
			q.sessions = frappe.db.count("Live Quiz Session", {"quiz": q.name})
			q.owner_name = get_fullname(q.owner)
		out["quizzes"] = quizzes
		out["sessions"] = _sessions(_session_filters(), 12)

	if frappe.session.user != "Guest":
		played = frappe.get_all(
			"Live Quiz Player",
			{"user": frappe.session.user},
			["session", "score", "correct_count", "avatar", "creation"],
			order_by="creation desc",
			limit=20,
		)
		for p in played:
			s = frappe.db.get_value(
				"Live Quiz Session", p.session, ["quiz_title", "status", "creation"], as_dict=True
			)
			if not s:
				continue
			out["history"].append(
				{
					"session": p.session,
					"title": s.quiz_title,
					"status": s.status,
					"when": format_datetime(s.creation, "dd MMM yyyy HH:mm"),
					"score": p.score,
					"correct": p.correct_count,
					"avatar": p.avatar,
					"rank": frappe.db.count("Live Quiz Player", {"session": p.session, "score": (">", p.score or 0)})
					+ 1,
					"players": frappe.db.count("Live Quiz Player", {"session": p.session}),
				}
			)
	return out


@frappe.whitelist()
def get_quiz(name: str) -> dict:
	doc = frappe.get_doc("Live Quiz", name)
	doc.check_permission("read")
	return {
		"name": doc.name,
		**{f: doc.get(f) for f in QUIZ_FIELDS},
		"questions": [{f: row.get(f) for f in QUESTION_FIELDS} for row in doc.questions],
		"can_edit": bool(frappe.has_permission("Live Quiz", "write", doc)),
	}


@frappe.whitelist(methods=["POST"])
def save_quiz(quiz: str | dict) -> dict:
	_require_host()
	data = json.loads(quiz) if isinstance(quiz, str) else quiz
	if data.get("name"):
		doc = frappe.get_doc("Live Quiz", data["name"])
	else:
		doc = frappe.new_doc("Live Quiz")
	for f in QUIZ_FIELDS:
		if f in data:
			doc.set(f, data[f])
	doc.set("questions", [])
	for q in data.get("questions") or []:
		row = {f: q.get(f) for f in QUESTION_FIELDS if f in q}
		for k in KEYS:
			row[f"correct_{k}"] = 1 if q.get(f"correct_{k}") else 0
		doc.append("questions", row)
	# save() and insert() check the viewer's own permission on the quiz.
	if doc.is_new():
		doc.insert()
	else:
		doc.save()
	return {"name": doc.name}


@frappe.whitelist(methods=["POST"])
def duplicate_quiz(name: str) -> dict:
	_require_host()
	src = frappe.get_doc("Live Quiz", name)
	src.check_permission("read")
	copy = frappe.copy_doc(src)
	copy.title = (src.title + " (salinan)")[:140]
	copy.insert()
	return {"name": copy.name}


@frappe.whitelist(methods=["POST"])
def delete_quiz(name: str) -> dict:
	doc = frappe.get_doc("Live Quiz", name)
	if not frappe.has_permission("Live Quiz", "delete", doc):
		frappe.throw(_("You cannot delete this quiz."), frappe.PermissionError)
	# The quiz's play history goes with it; the viewer may delete the quiz.
	for s in frappe.get_all("Live Quiz Session", {"quiz": name}, pluck="name"):
		frappe.db.delete("Live Quiz Answer", {"session": s})
		frappe.db.delete("Live Quiz Player", {"session": s})
		frappe.db.delete("Live Quiz Session", {"name": s})
	frappe.delete_doc("Live Quiz", name)
	return {"deleted": name}


def _results(session: str) -> dict:
	s = _session(session)
	if not _can_host(session=s):
		frappe.throw(_("Only the host can see these results."), frappe.PermissionError)
	players = frappe.get_all(
		"Live Quiz Player",
		{"session": session},
		["name", "nickname", "avatar", "user", "score", "correct_count"],
		order_by="score desc, creation asc",
	)
	answers = frappe.get_all(
		"Live Quiz Answer",
		{"session": session},
		["player", "question_index", "choice", "is_correct", "points", "response_ms"],
	)
	for i, p in enumerate(players):
		p.rank = i + 1
		p.full_name = get_fullname(p.user) if p.user else ""
		p.answered = sum(1 for a in answers if a.player == p.name)
	questions = []
	for i, q in enumerate(s.questions):
		mine = [a for a in answers if a.question_index == i]
		kind = q.get("type", "single")
		right = sum(1 for a in mine if a.is_correct)
		questions.append(
			{
				"index": i + 1,
				"text": q["text"],
				"type": kind,
				"answer": q.get("display", ""),
				"answered": len(mine),
				"right": right if kind != "poll" else None,
				"pct": round(right * 100 / len(mine)) if mine and kind != "poll" else None,
			}
		)
	return {
		"session": s.name,
		"title": s.quiz_title,
		"status": s.status,
		"when": format_datetime(frappe.db.get_value("Live Quiz Session", session, "creation"), "dd MMM yyyy HH:mm"),
		"players": players,
		"questions": questions,
	}


@frappe.whitelist()
def get_results(session: str) -> dict:
	return _results(session)


TYPE_LABEL = {
	"single": "Pilihan ganda",
	"truefalse": "Benar / Salah",
	"multi": "Banyak jawaban",
	"short": "Jawaban singkat",
	"order": "Urutkan",
	"poll": "Polling",
}


@frappe.whitelist()
def download_results(session: str):
	"""The session's results as an Excel file: a ranking sheet and a sheet per question."""
	from openpyxl import Workbook
	from openpyxl.styles import Alignment, Font, PatternFill

	data = _results(session)
	wb = Workbook()
	head_fill = PatternFill("solid", fgColor="7C0D20")
	head_font = Font(bold=True, color="FFFFFF")

	def sheet(ws, title, header, rows, widths):
		ws.title = title
		ws.append(header)
		for cell in ws[1]:
			cell.fill, cell.font = head_fill, head_font
			cell.alignment = Alignment(vertical="center")
		for r in rows:
			ws.append(r)
		for i, w in enumerate(widths):
			ws.column_dimensions[chr(65 + i)].width = w
		ws.freeze_panes = "A2"

	sheet(
		wb.active,
		"Peringkat",
		["Peringkat", "Nama panggilan", "Nama akun", "Skor", "Jawaban benar", "Soal dijawab"],
		[[p.rank, p.nickname, p.full_name or "Tamu", p.score, p.correct_count, p.answered] for p in data["players"]],
		[11, 24, 28, 10, 15, 14],
	)
	sheet(
		wb.create_sheet(),
		"Per soal",
		["No", "Soal", "Tipe", "Jawaban benar", "Menjawab", "Benar", "% benar"],
		[
			[q["index"], q["text"], TYPE_LABEL.get(q["type"], q["type"]), q["answer"], q["answered"], q["right"], q["pct"]]
			for q in data["questions"]
		],
		[6, 60, 18, 36, 11, 9, 10],
	)
	out = BytesIO()
	wb.save(out)
	safe = "".join(c if c.isalnum() else "-" for c in data["title"]).strip("-")[:40] or "live-quiz"
	frappe.response.filename = f"hasil-{safe}-{data['session'][:6]}.xlsx"
	frappe.response.filecontent = out.getvalue()
	frappe.response.type = "binary"
