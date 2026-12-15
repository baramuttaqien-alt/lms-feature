import frappe

no_cache = 1


def get_context(context):
	context.no_cache = 1
	user = frappe.session.user
	context.signed_in = user != "Guest"
	context.full_name = frappe.utils.get_fullname(user) if context.signed_in else ""
	context.pin = "".join(ch for ch in (frappe.form_dict.get("pin") or "") if ch.isdigit())[:6]
	context.title = "SSB Live Quiz"
