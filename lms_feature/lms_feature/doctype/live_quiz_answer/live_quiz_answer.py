# Copyright (c) 2026, SSb Hj. Hesti and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class LiveQuizAnswer(Document):
	pass


def on_doctype_update():
	# One answer per player per question, even when a phone taps twice.
	frappe.db.add_unique(
		"Live Quiz Answer", ["session", "player", "question_index"], constraint_name="unique_live_answer"
	)
