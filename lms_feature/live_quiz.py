"""SSB Live Quiz: a Kahoot-style quiz run by a host.

Flow of a session:

    Lobby -> Question -> Review -> Leaderboard -> Question -> ... -> Finished

The host moves it along by hand: start, reveal (show the right answer and how
everyone answered), leaderboard, next. Players join with the PIN and a
nickname. Guests are welcome when the quiz allows it; a signed-in player plays
the same way and the row keeps their user.

Players are identified by the player id plus a random token handed out at
join, kept in the browser. Nothing here trusts the browser for scores: points
are worked out on the server from the time the question opened.
"""

import json
import random
import re
import secrets
from base64 import b64encode
from io import BytesIO

import frappe
from frappe import _
from frappe.rate_limiter import rate_limit
from frappe.utils import cint, get_url, now_datetime, time_diff_in_seconds

OPTIONS = ("A", "B", "C", "D")
ACTIVE = ("Lobby", "Question", "Review", "Leaderboard")
HOST_ROLES = {"System Manager", "Moderator", "Course Creator"}
GRACE_SECONDS = 1.5
NICKNAME_MAX = 20
# The preset characters a player can pick (drawn in public/live_quiz/avatars.js).
AVATARS = (
	"soto",
	"sate",
	"tempe",
	"kerupuk",
	"jeruk",
	"esteh",
	"cabai",
	"telur",
	"perkedel",
	"bawang",
	"ayam",
	"kopi",
)
STREAK_BADGE = 3
BLOCKED_WORDS = {
	"anjing",
	"bangsat",
	"babi",
	"kontol",
	"memek",
	"ngentot",
	"goblok",
	"tolol",
	"bego",
	"asu",
	"jancok",
	"fuck",
	"shit",
}


# ------------------------------------------------------------------ helpers


def points_for(correct: bool, elapsed: float, limit: float, points: int) -> int:
	"""Kahoot-style scoring: a right answer earns between half and all of the
	question's points, more for a faster answer. A wrong answer earns nothing."""
	if not correct or limit <= 0:
		return 0
	ratio = min(max(elapsed / limit, 0.0), 1.0)
	return int(round(points * (1 - ratio / 2)))


def clean_nickname(raw: str) -> str:
	name = re.sub(r"[<>\"'`]", "", raw or "")
	name = re.sub(r"\s+", " ", name).strip()[:NICKNAME_MAX]
	if not name:
		frappe.throw(_("Please enter a nickname."))
	words = {w.lower() for w in re.findall(r"[A-Za-z]+", name)}
	if words & BLOCKED_WORDS:
		frappe.throw(_("Please choose another nickname."))
	return name


def clean_avatar(raw: str | None) -> str:
	return raw if raw in AVATARS else random.choice(AVATARS)


def _snapshot(quiz) -> list[dict]:
	"""The questions in play order, with the answers shuffled when asked."""
	rows = list(quiz.questions)
	if quiz.shuffle_questions:
		random.shuffle(rows)
	questions = []
	for row in rows:
		answers = [
			{"key": key, "text": (row.get(f"option_{key.lower()}") or "").strip()} for key in OPTIONS
		]
		answers = [a for a in answers if a["text"]]
		correct_text = (row.get(f"option_{(row.correct_option or 'A').lower()}") or "").strip()
		if quiz.shuffle_answers:
			random.shuffle(answers)
		# Re-letter after shuffling so the tiles always read A, B, C, D.
		lettered = [{"key": OPTIONS[i], "text": a["text"]} for i, a in enumerate(answers)]
		correct = next((a["key"] for a in lettered if a["text"] == correct_text), "A")
		questions.append(
			{
				"text": row.question,
				"image": row.image or None,
				"options": lettered,
				"correct": correct,
				"time_limit": cint(row.time_limit) or 20,
				"points": cint(row.points) if row.points is not None else 1000,
			}
		)
	return questions


def _session(name: str) -> frappe._dict:
	row = frappe.db.get_value(
		"Live Quiz Session",
		name,
		[
			"name",
			"quiz",
			"quiz_title",
			"pin",
			"host",
			"status",
			"current_index",
			"question_started_at",
			"allow_guests",
			"questions_json",
		],
		as_dict=True,
	)
	if not row:
		frappe.throw(_("This quiz session does not exist."), frappe.DoesNotExistError)
	row.questions = json.loads(row.questions_json or "[]")
	return row


def _elapsed(session) -> float:
	if not session.question_started_at:
		return 0.0
	return max(time_diff_in_seconds(now_datetime(), session.question_started_at), 0.0)


def _time_left(session, question) -> int:
	return max(int(round(question["time_limit"] - _elapsed(session))), 0)


def _can_host(session=None, quiz=None) -> bool:
	user = frappe.session.user
	if user == "Guest":
		return False
	roles = set(frappe.get_roles(user))
	if not roles & HOST_ROLES and user != "Administrator":
		return False
	if user == "Administrator" or roles & {"System Manager", "Moderator"}:
		return True
	# A course creator hosts their own quizzes and sessions only.
	if session is not None:
		return session.host == user
	if quiz is not None:
		return frappe.db.get_value("Live Quiz", quiz, "owner") == user
	return True


def _require_host(session):
	if not _can_host(session=session):
		frappe.throw(_("Only the host can control this quiz."), frappe.PermissionError)


def _player(session_name: str, player: str, token: str) -> frappe._dict:
	row = frappe.db.get_value(
		"Live Quiz Player",
		player,
		["name", "session", "nickname", "avatar", "user", "score", "correct_count", "token"],
		as_dict=True,
	)
	if not row or row.session != session_name or not secrets.compare_digest(row.token or "", token or ""):
		frappe.throw(_("Please join the quiz again."), frappe.PermissionError)
	return row


def _standings(s) -> list[dict]:
	"""Every player in rank order, with the rank they had before the current
	question was scored (so the screens can show who moved up)."""
	players = frappe.get_all(
		"Live Quiz Player",
		{"session": s.name},
		["name", "nickname", "avatar", "score", "correct_count", "creation"],
		order_by="score desc, creation asc",
	)
	gained = {}
	if s.status in ("Review", "Leaderboard", "Finished"):
		for a in frappe.get_all(
			"Live Quiz Answer",
			{"session": s.name, "question_index": s.current_index},
			["player", "points"],
		):
			gained[a.player] = a.points or 0
	before = sorted(players, key=lambda p: (-((p.score or 0) - gained.get(p.name, 0)), p.creation))
	prev = {p.name: i + 1 for i, p in enumerate(before)}
	return [
		{
			"name": p.name,
			"nickname": p.nickname,
			"avatar": p.avatar,
			"score": p.score or 0,
			"correct_count": p.correct_count or 0,
			"gained": gained.get(p.name, 0),
			"rank": i + 1,
			"prev_rank": prev[p.name],
		}
		for i, p in enumerate(players)
	]


def _streaks(session_name: str, player: str, upto: int) -> tuple[int, int]:
	"""(current streak ending at question `upto`, best streak) of right answers.
	A wrong or missing answer breaks a streak."""
	right = {
		a.question_index
		for a in frappe.get_all(
			"Live Quiz Answer",
			{"session": session_name, "player": player, "is_correct": 1},
			["question_index"],
		)
	}
	best = run = 0
	for i in range(upto + 1):
		run = run + 1 if i in right else 0
		best = max(best, run)
	return run, best


def _badges(s, me: dict, total: int) -> list[str]:
	badges = []
	if me["rank"] == 1:
		badges.append("juara")
	elif me["rank"] <= 3:
		badges.append("podium")
	if total and me["correct_count"] >= total:
		badges.append("sempurna")
	_run, best = _streaks(s.name, me["name"], total - 1)
	if best >= STREAK_BADGE:
		badges.append("beruntun")
	fastest = frappe.get_all(
		"Live Quiz Answer",
		{"session": s.name, "is_correct": 1},
		["player"],
		order_by="response_ms asc",
		limit=1,
	)
	if fastest and fastest[0].player == me["name"]:
		badges.append("kilat")
	answered = frappe.db.count("Live Quiz Answer", {"session": s.name, "player": me["name"]})
	if total and answered >= total:
		badges.append("aktif")
	return badges


def _new_pin() -> str:
	for _attempt in range(50):
		pin = f"{random.randint(0, 999999):06d}"
		if not frappe.db.exists("Live Quiz Session", {"pin": pin, "status": ("in", ACTIVE)}):
			return pin
	frappe.throw(_("Could not create a PIN, please try again."))


def _qr_image(url: str) -> str | None:
	"""The join link as a QR code, ready for an <img src>. pyqrcode ships with frappe."""
	try:
		from pyqrcode import create

		stream = BytesIO()
		create(url).svg(stream, scale=8, background="#ffffff", module_color="#1c1917")
		return "data:image/svg+xml;base64," + b64encode(stream.getvalue()).decode()
	except Exception:
		return None


# ------------------------------------------------------------------ host


@frappe.whitelist(methods=["POST"])
def create_session(quiz: str) -> dict:
	if not _can_host(quiz=quiz):
		frappe.throw(_("You cannot host this quiz."), frappe.PermissionError)
	doc = frappe.get_doc("Live Quiz", quiz)
	questions = _snapshot(doc)
	if not questions:
		frappe.throw(_("This quiz has no questions."))
	session = frappe.get_doc(
		{
			"doctype": "Live Quiz Session",
			"quiz": doc.name,
			"quiz_title": doc.title,
			"pin": _new_pin(),
			"host": frappe.session.user,
			"status": "Lobby",
			"current_index": 0,
			"allow_guests": doc.allow_guests,
			"questions_json": json.dumps(questions),
		}
	)
	# The host was checked above; the session row carries the snapshot.
	session.insert(ignore_permissions=True)
	return {"session": session.name, "host_url": get_url(f"/quiz/host?session={session.name}")}


@frappe.whitelist()
def host_state(session: str) -> dict:
	s = _session(session)
	_require_host(s)
	total = len(s.questions)
	join_url = get_url(f"/play?pin={s.pin}")
	players = frappe.get_all(
		"Live Quiz Player",
		{"session": session},
		["name", "nickname", "avatar", "score"],
		order_by="creation asc",
	)
	state = {
		"session": s.name,
		"title": s.quiz_title,
		"pin": s.pin,
		"status": s.status,
		"index": s.current_index,
		"total": total,
		"join_url": join_url,
		"players": players,
		"player_count": len(players),
	}
	if s.status == "Lobby":
		state["qr"] = frappe.cache.get_value(
			f"lms_feature:live_quiz_qr:{s.name}", generator=lambda: _qr_image(join_url)
		)
	if s.status in ("Question", "Review", "Leaderboard") and 0 <= s.current_index < total:
		q = s.questions[s.current_index]
		state["question"] = q
		state["time_left"] = _time_left(s, q)
		answers = frappe.get_all(
			"Live Quiz Answer",
			{"session": session, "question_index": s.current_index},
			["player", "nickname", "choice", "is_correct", "points"],
			order_by="response_ms asc",
		)
		avatar_of = {p.name: p.avatar for p in players}
		state["answered"] = len(answers)
		if s.status in ("Review", "Leaderboard"):
			state["distribution"] = {
				o["key"]: sum(1 for a in answers if a.choice == o["key"]) for o in q["options"]
			}
			state["by_option"] = {
				o["key"]: [
					{"nickname": a.nickname, "avatar": avatar_of.get(a.player)}
					for a in answers
					if a.choice == o["key"]
				]
				for o in q["options"]
			}
			state["no_answer"] = len(players) - len(answers)
	if s.status in ("Leaderboard", "Finished"):
		state["leaderboard"] = _standings(s)[:10]
	return state


@frappe.whitelist(methods=["POST"])
def host_action(session: str, action: str, player: str | None = None) -> dict:
	s = _session(session)
	_require_host(s)
	total = len(s.questions)
	now = now_datetime()
	update = {}

	if action == "start" and s.status == "Lobby":
		update = {"status": "Question", "current_index": 0, "question_started_at": now}
	elif action == "reveal" and s.status == "Question":
		update = {"status": "Review"}
	elif action == "leaderboard" and s.status == "Review":
		update = {"status": "Leaderboard"}
	elif action == "next" and s.status in ("Review", "Leaderboard"):
		if s.current_index + 1 < total:
			update = {"status": "Question", "current_index": s.current_index + 1, "question_started_at": now}
		else:
			update = {"status": "Finished", "ended_on": now}
	elif action == "end" and s.status != "Finished":
		update = {"status": "Finished", "ended_on": now}
	elif action == "kick" and player:
		if frappe.db.get_value("Live Quiz Player", player, "session") == session:
			frappe.db.delete("Live Quiz Answer", {"player": player})
			frappe.delete_doc("Live Quiz Player", player, ignore_permissions=True, force=True)
		return host_state(session)
	else:
		frappe.throw(_("This step is not possible now."))

	frappe.db.set_value("Live Quiz Session", session, update)
	return host_state(session)


# ------------------------------------------------------------------ players


# Phones on the office Wi-Fi share one public IP, so the limit per IP is high:
# a whole room may join within the same minute.
@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=300, seconds=60)
def join(pin: str, nickname: str | None = None, avatar: str | None = None) -> dict:
	pin = re.sub(r"\D", "", pin or "")
	name = frappe.db.get_value(
		"Live Quiz Session", {"pin": pin, "status": ("in", ACTIVE)}, "name", order_by="creation desc"
	)
	if not name:
		frappe.throw(_("No quiz is running with this PIN."))
	s = _session(name)
	user = frappe.session.user
	signed_in = user != "Guest"
	if not signed_in and not s.allow_guests:
		frappe.throw(_("Please log in to join this quiz."))

	if signed_in:
		existing = frappe.db.get_value(
			"Live Quiz Player",
			{"session": name, "user": user},
			["name", "token", "nickname", "avatar"],
			as_dict=True,
		)
		if existing:
			return {
				"session": name,
				"player": existing.name,
				"token": existing.token,
				"nickname": existing.nickname,
				"avatar": existing.avatar,
			}
		nickname = nickname or frappe.utils.get_fullname(user)

	nickname = clean_nickname(nickname)
	taken = set(frappe.get_all("Live Quiz Player", {"session": name}, pluck="nickname"))
	base, n = nickname, 2
	while nickname in taken:
		suffix = f" {n}"
		nickname = base[: NICKNAME_MAX - len(suffix)] + suffix
		n += 1

	token = secrets.token_urlsafe(24)
	player = frappe.get_doc(
		{
			"doctype": "Live Quiz Player",
			"session": name,
			"nickname": nickname,
			"avatar": clean_avatar(avatar),
			"user": user if signed_in else None,
			"token": token,
			"score": 0,
			"correct_count": 0,
		}
	)
	# Players hold no rights on this doctype; joining is the only way in.
	player.insert(ignore_permissions=True)
	return {"session": name, "player": player.name, "token": token, "nickname": nickname, "avatar": player.avatar}


@frappe.whitelist(allow_guest=True, methods=["POST"])
def set_avatar(session: str, player: str, token: str, avatar: str) -> dict:
	"""Change character while waiting in the lobby."""
	s = _session(session)
	_player(session, player, token)
	if s.status != "Lobby":
		frappe.throw(_("The quiz has started."))
	if avatar not in AVATARS:
		frappe.throw(_("Unknown character."))
	frappe.db.set_value("Live Quiz Player", player, "avatar", avatar)
	return {"avatar": avatar}


# No rate limit on polling and answering: many phones share one IP, and each
# call is checked against the player's own token instead.
@frappe.whitelist(allow_guest=True)
def player_state(session: str, player: str, token: str) -> dict:
	s = _session(session)
	p = _player(session, player, token)
	total = len(s.questions)
	state = {
		"status": s.status,
		"index": s.current_index,
		"total": total,
		"title": s.quiz_title,
		"nickname": p.nickname,
		"avatar": p.avatar,
		"score": p.score,
	}
	if s.status == "Lobby":
		state["players"] = frappe.db.count("Live Quiz Player", {"session": session})
	if s.status in ("Question", "Review", "Leaderboard") and 0 <= s.current_index < total:
		q = s.questions[s.current_index]
		state["question"] = {
			"text": q["text"],
			"image": q["image"],
			"options": q["options"],
			"time_limit": q["time_limit"],
		}
		state["time_left"] = _time_left(s, q)
		mine = frappe.db.get_value(
			"Live Quiz Answer",
			{"session": session, "player": player, "question_index": s.current_index},
			["choice", "is_correct", "points"],
			as_dict=True,
		)
		state["answered"] = bool(mine)
		state["choice"] = mine.choice if mine else None
		if s.status in ("Review", "Leaderboard"):
			state["correct"] = q["correct"]
			state["is_correct"] = bool(mine and mine.is_correct)
			state["points"] = mine.points if mine else 0
	if s.status in ("Review", "Leaderboard", "Finished"):
		standings = _standings(s)
		me = next((r for r in standings if r["name"] == p.name), None)
		state["players"] = len(standings)
		if me:
			state["rank"] = me["rank"]
			state["prev_rank"] = me["prev_rank"]
			state["score"] = me["score"]
		if s.status in ("Review", "Leaderboard"):
			state["streak"] = _streaks(session, p.name, s.current_index)[0]
		if s.status == "Finished":
			state["podium"] = [
				{k: r[k] for k in ("name", "nickname", "avatar", "score")} for r in standings[:3]
			]
			state["leaderboard"] = [
				{k: r[k] for k in ("name", "nickname", "avatar", "score")} for r in standings[:5]
			]
			state["correct_count"] = p.correct_count
			state["badges"] = _badges(s, me, total) if me else []
	return state


@frappe.whitelist(allow_guest=True, methods=["POST"])
def answer(session: str, player: str, token: str, index: int, choice: str) -> dict:
	s = _session(session)
	p = _player(session, player, token)
	index = cint(index)
	if s.status != "Question" or index != s.current_index:
		frappe.throw(_("This question is closed."))
	q = s.questions[index]
	if choice not in {o["key"] for o in q["options"]}:
		frappe.throw(_("Unknown answer."))
	elapsed = _elapsed(s)
	if elapsed > q["time_limit"] + GRACE_SECONDS:
		frappe.throw(_("Time is up."))
	if frappe.db.exists("Live Quiz Answer", {"session": session, "player": player, "question_index": index}):
		return {"received": True}

	correct = choice == q["correct"]
	points = points_for(correct, elapsed, q["time_limit"], q["points"])
	row = frappe.get_doc(
		{
			"doctype": "Live Quiz Answer",
			"session": session,
			"player": player,
			"nickname": p.nickname,
			"question_index": index,
			"choice": choice,
			"is_correct": 1 if correct else 0,
			"points": points,
			"response_ms": int(elapsed * 1000),
		}
	)
	try:
		# The player token was checked above.
		row.insert(ignore_permissions=True)
	except frappe.UniqueValidationError:
		# A second tap that raced the first one: the first answer stands.
		frappe.db.rollback()
		frappe.clear_messages()
		return {"received": True}
	# One statement, so two answers landing together never lose points.
	frappe.db.sql(
		"""update `tabLive Quiz Player`
		set score = score + %s, correct_count = correct_count + %s
		where name = %s""",
		(points, 1 if correct else 0, player),
	)
	return {"received": True}
