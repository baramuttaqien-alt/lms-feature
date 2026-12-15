# Copyright (c) 2026, SSb Hj. Hesti and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

OPTIONS = ("A", "B", "C", "D")


class LiveQuiz(Document):
	def validate(self):
		if not self.questions:
			frappe.throw(_("Add at least one question."))
		for row in self.questions:
			answers = {key: (row.get(f"option_{key.lower()}") or "").strip() for key in OPTIONS}
			if not answers.get(row.correct_option):
				frappe.throw(
					_("Question {0}: the correct answer {1} has no text.").format(row.idx, row.correct_option)
				)
			if answers["D"] and not answers["C"]:
				frappe.throw(_("Question {0}: fill answer C before answer D.").format(row.idx))
			row.time_limit = min(max(int(row.time_limit or 20), 5), 240)
			row.points = min(max(int(row.points if row.points is not None else 1000), 0), 5000)
