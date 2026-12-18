/* Shared pieces for the SSB Live Quiz screens: confetti, badges, shapes. */
(function () {
	const script = document.currentScript;
	const src = (script && script.src) || '/assets/lms_feature/live_quiz/ui.js';
	const VER = (src.match(/[?&]v=([^&#]+)/) || [])[1];
	const img = (path) => src.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'img/' + path + (VER ? '?v=' + VER : '');
	const COLORS = ['#f5c518', '#7c0d20', '#ffffff', '#2fcf86', '#ff8a1f', '#3d8bff', '#d42a4a'];

	// A canvas over the page that rains confetti for `ms` milliseconds.
	function confetti(ms = 4500, amount = 160) {
		const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
		if (reduce) return;
		const c = document.createElement('canvas');
		c.className = 'ssb-confetti';
		Object.assign(c.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 50 });
		document.body.append(c);
		const ctx = c.getContext('2d');
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const size = () => {
			c.width = innerWidth * dpr;
			c.height = innerHeight * dpr;
		};
		size();
		addEventListener('resize', size);
		const parts = Array.from({ length: amount }, () => ({
			x: Math.random() * c.width,
			y: -Math.random() * c.height * 0.6,
			w: (6 + Math.random() * 6) * dpr,
			h: (9 + Math.random() * 8) * dpr,
			vy: (2.2 + Math.random() * 3.2) * dpr,
			vx: (Math.random() - 0.5) * 2.4 * dpr,
			r: Math.random() * Math.PI,
			vr: (Math.random() - 0.5) * 0.25,
			color: COLORS[(Math.random() * COLORS.length) | 0],
			round: Math.random() < 0.3,
		}));
		const end = performance.now() + ms;
		function frame(now) {
			ctx.clearRect(0, 0, c.width, c.height);
			const fading = now > end;
			let alive = 0;
			for (const p of parts) {
				p.y += p.vy;
				p.x += p.vx + Math.sin((p.y + p.r * 50) / (40 * dpr)) * 0.8 * dpr;
				p.r += p.vr;
				if (p.y > c.height + 20) {
					if (fading) continue;
					p.y = -20;
					p.x = Math.random() * c.width;
				}
				alive++;
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(p.r);
				ctx.fillStyle = p.color;
				if (p.round) {
					ctx.beginPath();
					ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
					ctx.fill();
				} else {
					ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)) + 2);
				}
				ctx.restore();
			}
			if (alive) requestAnimationFrame(frame);
			else {
				removeEventListener('resize', size);
				c.remove();
			}
		}
		requestAnimationFrame(frame);
	}

	// Count a number up inside an element.
	function countUp(el, to, ms = 900, prefix = '') {
		const start = performance.now();
		const from = 0;
		function step(now) {
			const t = Math.min((now - start) / ms, 1);
			const eased = 1 - Math.pow(1 - t, 3);
			el.textContent = prefix + Math.round(from + (to - from) * eased).toLocaleString('id-ID');
			if (t < 1) requestAnimationFrame(step);
		}
		requestAnimationFrame(step);
	}

	// Shapes for the answers, so colour is never the only cue (3D art from the asset pack).
	const SHAPES = Object.fromEntries(['A', 'B', 'C', 'D'].map((k) => [k, `<img class="shp" src="${img('props/shape_' + k.toLowerCase() + '.webp')}" alt="" draggable="false">`]));

	const ICON = {
		trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z M8 6H5a3 3 0 0 0 3 4 M16 6h3a3 3 0 0 1-3 4 M12 13v4 M8.5 20h7 M10 17h4" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
		medal: '<path d="M8 3l4 6 4-6" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="15" r="5.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M12 12.5v5" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
		star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z" fill="#fff"/>',
		flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1.2-3.6 2.4-4.6.2 1.6 1 2.6 2 3 0-3.2-.6-5.8.6-8.4Z" fill="#fff"/>',
		bolt: '<path d="M13.5 2.5 5 13.5h6l-1.5 8 8.5-11h-6Z" fill="#fff"/>',
		check: '<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
		up: '<path d="M12 5l7 8h-4.5v6h-5v-6H5Z" fill="currentColor"/>',
		down: '<path d="M12 19l-7-8h4.5V5h5v6H19Z" fill="currentColor"/>',
	};
	const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[name] || ''}</svg>`;

	// art: a 3D badge from the asset pack; the others keep a drawn icon on a coloured disc
	const BADGES = {
		juara: { label: 'Juara 1', hint: 'Skor tertinggi', icon: 'trophy', art: 'trophy', bg: ['#ffd84d', '#f29d00'] },
		podium: { label: 'Podium', hint: 'Masuk 3 besar', icon: 'medal', art: 'medal', bg: ['#ff7a8a', '#c4102b'] },
		sempurna: { label: 'Sempurna', hint: 'Semua jawaban benar', icon: 'star', bg: ['#9b7bff', '#5b3fd1'] },
		beruntun: { label: 'Beruntun', hint: '3+ benar berturut-turut', icon: 'flame', art: 'fire', bg: ['#ffae5c', '#f05a00'] },
		kilat: { label: 'Kilat', hint: 'Jawaban benar tercepat', icon: 'bolt', bg: ['#5aa8ff', '#1f5fd1'] },
		aktif: { label: 'Aktif', hint: 'Menjawab semua soal', icon: 'check', art: 'check', bg: ['#34d399', '#0f8a56'] },
	};

	function badge(key) {
		const b = BADGES[key];
		if (!b) return '';
		const ico = b.art
			? `<div class="badge-ico art"><img src="${img('props/' + b.art + '.webp')}" alt="" draggable="false"></div>`
			: `<div class="badge-ico" style="background:radial-gradient(circle at 32% 25%, ${b.bg[0]}, ${b.bg[1]})">${icon(b.icon)}</div>`;
		return `<div class="badge">${ico}<div class="badge-l">${b.label}</div><div class="badge-h">${b.hint}</div></div>`;
	}

	function movement(prev, now) {
		if (!prev || !now || prev === now) return '';
		const up = now < prev;
		const n = Math.abs(prev - now);
		return `<span class="move ${up ? 'up' : 'down'}">${icon(up ? 'up' : 'down')}${n}</span>`;
	}

	const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

	async function api(method, args, post) {
		let url = '/api/method/lms_feature.live_quiz.' + method;
		const opts = { headers: { Accept: 'application/json' }, credentials: 'same-origin' };
		if (post) {
			opts.method = 'POST';
			opts.headers['Content-Type'] = 'application/json';
			if (window.frappe && frappe.csrf_token) opts.headers['X-Frappe-CSRF-Token'] = frappe.csrf_token;
			opts.body = JSON.stringify(args);
		} else {
			url += '?' + new URLSearchParams(args).toString();
		}
		const res = await fetch(url, opts);
		const data = await res.json().catch(() => ({}));
		if (!res.ok) {
			let msg = 'Terjadi kesalahan, coba lagi.';
			try {
				const list = JSON.parse(data._server_messages || '[]');
				if (list.length) msg = JSON.parse(list[0]).message || msg;
			} catch (e) {
				/* keep default */
			}
			const err = new Error(msg.replace(/<[^>]*>/g, ''));
			err.status = res.status;
			throw err;
		}
		return data.message;
	}

	// True/false tiles carry a tick and a cross instead of A/B shapes.
	const TF = {
		A: '<svg viewBox="0 0 24 24"><path d="M4.5 12.5l5 5L19.5 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
		B: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>',
	};
	const tileClass = (type, key) => (type === 'truefalse' ? (key === 'A' ? 'tf-yes' : 'tf-no') : key);
	const shape = (type, key) => (type === 'truefalse' ? TF[key] : SHAPES[key]) || '';

	const TYPES = {
		single: { label: 'Pilihan ganda', hint: 'Pilih satu jawaban' },
		truefalse: { label: 'Benar / Salah', hint: 'Pernyataan ini benar atau salah?' },
		multi: { label: 'Banyak jawaban', hint: 'Pilih semua jawaban yang benar' },
		short: { label: 'Jawaban singkat', hint: 'Ketik jawabanmu' },
		order: { label: 'Urutkan', hint: 'Ketuk sesuai urutan yang benar' },
		poll: { label: 'Polling', hint: 'Tidak ada jawaban salah' },
	};
	const typeOf = (q) => (q && q.type) || 'single';

	// The player's own answer, drawn small.
	function summary(q, choice) {
		const type = typeOf(q);
		if (!choice) return '';
		if (type === 'short') return `<span class="sum-text">“${esc(choice)}”</span>`;
		const byKey = Object.fromEntries((q.options || []).map((o) => [o.key, o]));
		const keys = String(choice).split(',').filter((k) => byKey[k]);
		return keys
			.map((k, i) => `<span class="sum ${tileClass(type, k)}">${type === 'order' ? `<b>${i + 1}</b>` : `<span class="shape">${shape(type, k)}</span>`}${esc(byKey[k].text)}</span>`)
			.join('');
	}

	window.SSBQuizUI = { confetti, countUp, SHAPES, icon, badge, BADGES, movement, esc, api, tileClass, shape, TYPES, typeOf, summary, img };
})();
