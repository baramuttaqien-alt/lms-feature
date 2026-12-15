from urllib.parse import quote

import frappe
from frappe import _

import lms_feature
from lms_feature.live_quiz import _can_host, _session

no_cache = 1


def get_context(context):
	context.no_cache = 1
	if frappe.session.user == "Guest":
		frappe.local.flags.redirect_location = "/login?redirect-to=" + quote(
			frappe.request.full_path if frappe.request else "/quiz/host"
		)
		raise frappe.Redirect
	name = frappe.form_dict.get("session")
	if not name:
		frappe.throw(_("Open a session from a Live Quiz."), frappe.DoesNotExistError)
	session = _session(name)
	if not _can_host(session=session):
		frappe.throw(_("Only the host can open this screen."), frappe.PermissionError)
	context.session = session.name
	context.title = session.quiz_title
	context.v = lms_feature.__version__
