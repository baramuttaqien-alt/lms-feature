# Copyright (c) 2026, SSb Hj. Hesti and contributors
# For license information, please see license.txt

import frappe
from frappe import _
from frappe.model.document import Document

from lms_feature.quiz_types import validate_row


class LiveQuiz(Document):
	def validate(self):
		self.title = (self.title or "").strip()
		if not self.title:
			frappe.throw(_("Give the quiz a title."))
		if not self.questions:
			frappe.throw(_("Add at least one question."))
		for row in self.questions:
			validate_row(row, row.idx)
