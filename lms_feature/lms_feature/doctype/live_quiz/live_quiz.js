// Copyright (c) 2026, SSb Hj. Hesti and contributors
// For license information, please see license.txt

frappe.ui.form.on("Live Quiz", {
	refresh(frm) {
		if (frm.is_new()) return;
		frm.add_custom_button(__("Start live session"), () => {
			if (frm.is_dirty()) {
				frappe.msgprint(__("Save the quiz first."));
				return;
			}
			frappe.call({
				method: "lms_feature.live_quiz.create_session",
				args: { quiz: frm.doc.name },
				freeze: true,
				callback(r) {
					if (r.message) window.open(r.message.host_url, "_blank");
				},
			});
		}).addClass("btn-primary");
		frm.add_custom_button(__("Past sessions"), () => {
			frappe.set_route("List", "Live Quiz Session", { quiz: frm.doc.name });
		});
	},
});
