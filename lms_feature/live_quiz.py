"""SSB Live Quiz: a quiz run by a host, in one of two modes.

Kahoot mode (host-paced):

    Lobby -> Question -> Review -> Leaderboard -> Question -> ... -> Finished

The host moves it along by hand: start, reveal (show the right answer and how
everyone answered), leaderboard, next.

Quizizz mode (self-paced):

    Lobby -> Question (everyone plays at their own pace) -> Finished

Each player gets the next question as soon as they answer, sees right or
wrong at once, and waits when done. The host watches a live board and shows
the champions when ready.

Players join with the PIN and a nickname. Guests are welcome when the quiz
allows it; a signed-in player plays the same way and the row keeps their user.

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

from lms_feature import quiz_types

ACTIVE = ("Lobby", "Question", "Review", "Leaderboard")
KAHOOT = "Kahoot"
QUIZIZZ = "Quizizz"
MODES = (KAHOOT, QUIZIZZ)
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


# A dress-up character: "q:" and one base-36 digit each for skin, hat, top,
# bottom and shoes (drawn in public/live_quiz/characters.js).
CHARACTER = re.compile(r"q:[0-9a-z]{5}")


def valid_avatar(raw: str | None) -> bool:
	return bool(raw) and (raw in AVATARS or bool(CHARACTER.fullmatch(raw)))


def clean_avatar(raw: str | None) -> str:
	return raw if valid_avatar(raw) else random.choice(AVATARS)


def _snapshot(quiz) -> list[dict]:
	"""The questions in play order, with the answers shuffled when asked."""
	rows = list(quiz.questions)
	if quiz.shuffle_questions:
		random.shuffle(rows)
	return [quiz_types.snapshot(row, bool(quiz.shuffle_answers)) for row in rows]


def _scored(questions: list[dict]) -> set[int]:
	"""Indexes of the questions that count (a poll has no right answer)."""
	return {i for i, q in enumerate(questions) if q.get("type") != "poll"}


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
			"mode",
		],
		as_dict=True,
	)
	if not row:
		frappe.throw(_("This quiz session does not exist."), frappe.DoesNotExistError)
	row.questions = json.loads(row.questions_json or "[]")
	row.mode = row.mode if row.mode in MODES else KAHOOT
	return row


def _self_paced(session) -> bool:
	return session.mode == QUIZIZZ


def _elapsed(row) -> float:
	"""Seconds since the question opened, for the session (Kahoot) or a player (Quizizz)."""
	if not row.question_started_at:
		return 0.0
	return max(time_diff_in_seconds(now_datetime(), row.question_started_at), 0.0)


def _time_left(row, question) -> int:
	return max(int(round(question["time_limit"] - _elapsed(row))), 0)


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
		[
			"name",
			"session",
			"nickname",
			"avatar",
			"user",
			"score",
			"correct_count",
			"token",
			"current_index",
			"question_started_at",
			"finished_at",
		],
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
	if not _self_paced(s) and s.status in ("Review", "Leaderboard", "Finished"):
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


def _streaks(session_name: str, player: str, upto: int, scored: set[int] | None = None) -> tuple[int, int]:
	"""(current streak ending at question `upto`, best streak) of right answers.
	A wrong or missing answer breaks a streak; a poll is skipped."""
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
		if scored is not None and i not in scored:
			continue
		run = run + 1 if i in right else 0
		best = max(best, run)
	return run, best


def _badges(s, me: dict, total: int) -> list[str]:
	badges = []
	scored = _scored(s.questions)
	if me["rank"] == 1:
		badges.append("juara")
	elif me["rank"] <= 3:
		badges.append("podium")
	if scored and me["correct_count"] >= len(scored):
		badges.append("sempurna")
	_run, best = _streaks(s.name, me["name"], total - 1, scored)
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


def _breakdown(s) -> dict:
	"""Results per player (a mark for every question) and per question, for the host.

	Marks: "c" right, "w" wrong, "p" poll answered, "x" not answered in time,
	"" not reached yet.
	"""
	total = len(s.questions)
	scored = _scored(s.questions)
	players = frappe.get_all(
		"Live Quiz Player",
		{"session": s.name},
		["name", "nickname", "avatar", "score", "correct_count", "current_index", "finished_at", "creation"],
		order_by="score desc, creation asc",
	)
	answers = frappe.get_all(
		"Live Quiz Answer",
		{"session": s.name},
		["player", "question_index", "is_correct", "choice"],
	)
	got = {(a.player, a.question_index): a for a in answers}

	def reached(p, i: int) -> bool:
		if s.status == "Lobby":
			return False
		if s.status == "Finished":
			return True
		if _self_paced(s):
			return i < (p.current_index or 0)
		return i < s.current_index or (i == s.current_index and s.status in ("Review", "Leaderboard"))

	rows = []
	per_q = [{"right": 0, "wrong": 0, "none": 0} for _ in range(total)]
	for rank, p in enumerate(players, start=1):
		marks = []
		for i in range(total):
			a = got.get((p.name, i))
			if a is not None:
				mark = "p" if i not in scored else ("c" if a.is_correct else "w")
			elif reached(p, i):
				mark = "x"
			else:
				mark = ""
			marks.append(mark)
			# a poll vote counts under "right": a poll has no wrong answer
			bucket = {"c": "right", "p": "right", "w": "wrong", "x": "none"}.get(mark)
			if bucket:
				per_q[i][bucket] += 1
		done = bool(p.finished_at) if _self_paced(s) else s.status == "Finished"
		rows.append(
			{
				"name": p.name,
				"nickname": p.nickname,
				"avatar": p.avatar,
				"score": p.score or 0,
				"correct": p.correct_count or 0,
				"rank": rank,
				"marks": marks,
				"progress": sum(1 for m in marks if m),
				"done": done,
			}
		)
	questions = []
	for i, q in enumerate(s.questions):
		c = per_q[i]
		seen = c["right"] + c["wrong"] + c["none"]
		questions.append(
			{
				"index": i,
				"text": q.get("text", ""),
				"type": q.get("type", "single"),
				"poll": i not in scored,
				**c,
				"accuracy": round(c["right"] / seen * 100) if seen and i in scored else None,
			}
		)
	return {
		"players": rows,
		"questions": questions,
		"done": sum(1 for r in rows if r["done"]),
		"scored": len(scored),
	}


# ------------------------------------------------------------------ host


@frappe.whitelist(methods=["POST"])
def create_session(quiz: str, mode: str | None = None) -> dict:
	if not _can_host(quiz=quiz):
		frappe.throw(_("You cannot host this quiz."), frappe.PermissionError)
	doc = frappe.get_doc("Live Quiz", quiz)
	if mode not in MODES:
		mode = doc.get("mode") if doc.get("mode") in MODES else KAHOOT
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
			"mode": mode,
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
		"mode": s.mode,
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
	if _self_paced(s) and s.status != "Lobby":
		# One live board for the whole run: everyone is on their own question.
		state["live"] = _breakdown(s)
		if s.status == "Finished":
			state["leaderboard"] = _standings(s)[:10]
		return state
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
			state.update(quiz_types.review(q, answers, avatar_of))
			state["right"] = sum(1 for a in answers if a.is_correct)
			state["no_answer"] = len(players) - len(answers)
	if s.status in ("Leaderboard", "Finished"):
		standings = _standings(s)
		# the top ten now, plus anyone who was in the top five before this question,
		# so the screen can animate who moved up and who dropped out
		state["leaderboard"] = [r for r in standings if r["rank"] <= 10 or r["prev_rank"] <= 5]
	if s.status == "Finished":
		state["leaderboard"] = standings[:10]
		state["live"] = _breakdown(s)
	return state


@frappe.whitelist(methods=["POST"])
def host_action(session: str, action: str, player: str | None = None, mode: str | None = None) -> dict:
	s = _session(session)
	_require_host(s)
	total = len(s.questions)
	now = now_datetime()
	update = {}
	self_paced = _self_paced(s)

	if action == "mode" and s.status == "Lobby" and mode in MODES:
		update = {"mode": mode}
	elif action == "start" and s.status == "Lobby" and self_paced:
		# everyone starts at question one; each player's clock starts when they see it
		frappe.db.sql(
			"""update `tabLive Quiz Player`
			set current_index = 0, question_started_at = null, finished_at = null
			where session = %s""",
			s.name,
		)
		update = {"status": "Question", "current_index": 0, "question_started_at": now}
	elif action == "finish" and self_paced and s.status == "Question":
		update = {"status": "Finished", "ended_on": now}
	elif action in ("reveal", "leaderboard", "next") and self_paced:
		frappe.throw(_("In Quizizz mode players move on by themselves."))
	elif action == "start" and s.status == "Lobby":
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
	if not valid_avatar(avatar):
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
	state["mode"] = s.mode
	if s.status == "Lobby":
		state["players"] = frappe.db.count("Live Quiz Player", {"session": session})
	if _self_paced(s) and s.status == "Question":
		return _self_state(s, p, state)
	if s.status in ("Question", "Review", "Leaderboard") and 0 <= s.current_index < total:
		q = s.questions[s.current_index]
		state["question"] = _public_question(q)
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
			state["correct"] = q["correct"] if q.get("type") != "short" else None
			state["display"] = q.get("display", "")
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
			state["streak"] = _streaks(session, p.name, s.current_index, _scored(s.questions))[0]
		if s.status == "Finished":
			state["podium"] = [
				{k: r[k] for k in ("name", "nickname", "avatar", "score")} for r in standings[:3]
			]
			state["leaderboard"] = [
				{k: r[k] for k in ("name", "nickname", "avatar", "score")} for r in standings[:5]
			]
			state["correct_count"] = p.correct_count
			state["scored"] = len(_scored(s.questions))
			state["badges"] = _badges(s, me, total) if me else []
	return state


# ------------------------------------------------------------------ Quizizz mode (self-paced)


def _public_question(q: dict) -> dict:
	return {
		"type": q.get("type", "single"),
		"text": q["text"],
		"image": q["image"],
		"options": q["options"],
		"time_limit": q["time_limit"],
		"points": q.get("points", 1000),
	}


def _self_state(s, p, state: dict) -> dict:
	"""A player's own place in a self-paced run: their question, or done and waiting."""
	total = len(s.questions)
	index = min(p.current_index or 0, total)
	state["index"] = index
	standings = _standings(s)
	me = next((r for r in standings if r["name"] == p.name), None)
	state["players"] = len(standings)
	if me:
		state["rank"] = me["rank"]
		state["score"] = me["score"]
	if index >= total:
		state["self_done"] = True
		state["correct_count"] = p.correct_count
		state["scored"] = len(_scored(s.questions))
		state["done_players"] = frappe.db.count(
			"Live Quiz Player", {"session": s.name, "finished_at": ("is", "set")}
		)
		state["leaderboard"] = [
			{k: r[k] for k in ("name", "nickname", "avatar", "score")} for r in standings[:5]
		]
		return state
	q = s.questions[index]
	state["question"] = _public_question(q)
	state["opened"] = bool(p.question_started_at)
	state["time_left"] = _time_left(p, q) if p.question_started_at else q["time_limit"]
	state["answered"] = False
	return state


def _advance(s, p, now) -> None:
	"""Move a player to their next question (not opened yet)."""
	nxt = (p.current_index or 0) + 1
	values = {"current_index": nxt, "question_started_at": None}
	if nxt >= len(s.questions):
		values["finished_at"] = now
	frappe.db.set_value("Live Quiz Player", p.name, values, update_modified=False)


@frappe.whitelist(allow_guest=True, methods=["POST"])
def self_open(session: str, player: str, token: str) -> dict:
	"""Start the clock on the player's current question; skip it when its time ran out."""
	s = _session(session)
	p = _player(session, player, token)
	if not _self_paced(s) or s.status != "Question":
		return player_state(session, player, token)
	total = len(s.questions)
	index = p.current_index or 0
	if index < total:
		now = now_datetime()
		q = s.questions[index]
		if not p.question_started_at:
			frappe.db.set_value("Live Quiz Player", p.name, "question_started_at", now, update_modified=False)
		elif _elapsed(p) > q["time_limit"] + GRACE_SECONDS:
			# time ran out without an answer: no points, on to the next one
			_advance(s, p, now)
			p = _player(session, player, token)
			if (p.current_index or 0) < total:
				frappe.db.set_value("Live Quiz Player", p.name, "question_started_at", now, update_modified=False)
	return player_state(session, player, token)


def _self_answer(s, p, index: int, choice) -> dict:
	total = len(s.questions)
	if s.status != "Question" or index != (p.current_index or 0) or index >= total:
		frappe.throw(_("This question is closed."))
	if not p.question_started_at:
		frappe.throw(_("Open the question first."))
	q = s.questions[index]
	q.setdefault("type", "single")
	choice, result = quiz_types.read_answer(q, choice)
	correct = bool(result)
	elapsed = _elapsed(p)
	if elapsed > q["time_limit"] + GRACE_SECONDS:
		frappe.throw(_("Time is up."))
	points = points_for(correct, elapsed, q["time_limit"], q["points"])
	if not _save_answer(s, p, index, choice, correct, points, elapsed):
		return {"received": True}
	_advance(s, p, now_datetime())
	scored = _scored(s.questions)
	return {
		"received": True,
		"self": True,
		"poll": q.get("type") == "poll",
		"is_correct": correct,
		"points": points,
		"correct": q["correct"] if q.get("type") != "short" else None,
		"display": q.get("display", ""),
		"streak": _streaks(s.name, p.name, index, scored)[0] if correct else 0,
		"done": index + 1 >= total,
	}


def _save_answer(s, p, index: int, choice, correct: bool, points: int, elapsed: float) -> bool:
	"""Store one answer and add its points. False when it was already answered."""
	if frappe.db.exists("Live Quiz Answer", {"session": s.name, "player": p.name, "question_index": index}):
		return False
	row = frappe.get_doc(
		{
			"doctype": "Live Quiz Answer",
			"session": s.name,
			"player": p.name,
			"nickname": p.nickname,
			"question_index": index,
			"choice": choice,
			"is_correct": 1 if correct else 0,
			"points": points,
			"response_ms": int(elapsed * 1000),
		}
	)
	try:
		# The player token was checked by the caller.
		row.insert(ignore_permissions=True)
	except frappe.UniqueValidationError:
		# A second tap that raced the first one: the first answer stands.
		frappe.db.rollback()
		frappe.clear_messages()
		return False
	# One statement, so two answers landing together never lose points.
	frappe.db.sql(
		"""update `tabLive Quiz Player`
		set score = score + %s, correct_count = correct_count + %s
		where name = %s""",
		(points, 1 if correct else 0, p.name),
	)
	return True


@frappe.whitelist(allow_guest=True, methods=["POST"])
def answer(session: str, player: str, token: str, index: int, choice: str | list) -> dict:
	s = _session(session)
	p = _player(session, player, token)
	index = cint(index)
	if _self_paced(s):
		return _self_answer(s, p, index, choice)
	if s.status != "Question" or index != s.current_index:
		frappe.throw(_("This question is closed."))
	q = s.questions[index]
	q.setdefault("type", "single")
	choice, result = quiz_types.read_answer(q, choice)
	correct = bool(result)
	elapsed = _elapsed(s)
	if elapsed > q["time_limit"] + GRACE_SECONDS:
		frappe.throw(_("Time is up."))
	points = points_for(correct, elapsed, q["time_limit"], q["points"])
	_save_answer(s, p, index, choice, correct, points, elapsed)
	return {"received": True}
