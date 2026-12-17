/* SSB Live Quiz characters: twelve original food mascots, drawn as SVG.
 * The keys must match AVATARS in lms_feature/live_quiz.py. */
(function () {
	let uid = 0;

	const LIST = [
		{ key: 'soto', name: 'Soto', bg: ['#a3243a', '#5c0f1b'] },
		{ key: 'sate', name: 'Sate', bg: ['#ffc94a', '#e08a00'] },
		{ key: 'tempe', name: 'Tempe', bg: ['#34c27a', '#137a49'] },
		{ key: 'kerupuk', name: 'Kerupuk', bg: ['#5aa8ff', '#1f5fd1'] },
		{ key: 'jeruk', name: 'Jeruk', bg: ['#2fc6b7', '#0e7f76'] },
		{ key: 'esteh', name: 'Es Teh', bg: ['#8fd3ff', '#3a8fd6'] },
		{ key: 'cabai', name: 'Cabai', bg: ['#ffe066', '#f2b705'] },
		{ key: 'telur', name: 'Telur', bg: ['#ff8fa8', '#d9436a'] },
		{ key: 'perkedel', name: 'Perkedel', bg: ['#9b7bff', '#5b3fd1'] },
		{ key: 'bawang', name: 'Bawang', bg: ['#ffd8a8', '#f0a050'] },
		{ key: 'ayam', name: 'Anak Ayam', bg: ['#6fd38a', '#2c9a52'] },
		{ key: 'kopi', name: 'Kopi', bg: ['#e0a96d', '#9a5b26'] },
	];

	const INK = '#2b1a12';

	// Big white eyes with dark pupils read well on every body colour.
	function eyes(cx, cy, s) {
		const e = (x) =>
			`<ellipse cx="${x}" cy="${cy}" rx="${5.6 * s}" ry="${6.6 * s}" fill="#fff"/>` +
			`<ellipse cx="${x + 0.6 * s}" cy="${cy + 0.8 * s}" rx="${3.7 * s}" ry="${4.5 * s}" fill="${INK}"/>` +
			`<circle cx="${x - 0.6 * s}" cy="${cy - 1.2 * s}" r="${1.5 * s}" fill="#fff"/>`;
		return e(cx - 10 * s) + e(cx + 10 * s);
	}

	function cheeks(cx, cy, s) {
		return (
			`<ellipse cx="${cx - 17 * s}" cy="${cy + 8 * s}" rx="${5 * s}" ry="${3 * s}" fill="#ff7a90" opacity=".55"/>` +
			`<ellipse cx="${cx + 17 * s}" cy="${cy + 8 * s}" rx="${5 * s}" ry="${3 * s}" fill="#ff7a90" opacity=".55"/>`
		);
	}

	function smile(cx, cy, s, open) {
		const y = cy + 8 * s;
		if (open) {
			return (
				`<path d="M${cx - 6 * s} ${y} Q${cx} ${y + 10 * s} ${cx + 6 * s} ${y} Z" fill="${INK}"/>` +
				`<path d="M${cx - 3 * s} ${y + 4.6 * s} Q${cx} ${y + 2.6 * s} ${cx + 3 * s} ${y + 4.6 * s} Q${cx} ${y + 7 * s} ${cx - 3 * s} ${y + 4.6 * s} Z" fill="#ff6f86"/>`
			);
		}
		return `<path d="M${cx - 5.5 * s} ${y} Q${cx} ${y + 6 * s} ${cx + 5.5 * s} ${y}" fill="none" stroke="${INK}" stroke-width="${2.6 * s}" stroke-linecap="round"/>`;
	}

	const face = (cx, cy, s = 1, open = false) => eyes(cx, cy, s) + cheeks(cx, cy, s) + smile(cx, cy, s, open);

	const steam = (x, y) =>
		[-12, 0, 12]
			.map(
				(d) =>
					`<path d="M${x + d} ${y} q-5 -6 0 -12 q5 -6 0 -12" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".75"/>`,
			)
			.join('');

	const DRAW = {
		soto: (g) => `
			${steam(60, 40)}
			<defs><linearGradient id="${g}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f1e6d6"/></linearGradient>
			<radialGradient id="${g}k" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#ffd15c"/><stop offset="1" stop-color="#e59a1c"/></radialGradient></defs>
			<path d="M16 58 Q18 104 60 104 Q102 104 104 58 Z" fill="url(#${g}b)"/>
			<path d="M20 74 Q60 84 100 74" fill="none" stroke="#7c0d20" stroke-width="5" opacity=".9"/>
			<ellipse cx="60" cy="58" rx="44" ry="11" fill="#fff"/>
			<ellipse cx="60" cy="58" rx="39" ry="8" fill="url(#${g}k)"/>
			<circle cx="44" cy="57" r="2.6" fill="#3fa34d"/><circle cx="70" cy="55" r="2.2" fill="#3fa34d"/><circle cx="78" cy="60" r="2" fill="#3fa34d"/>
			<path d="M50 60 q6 -5 12 -1" stroke="#fff6dc" stroke-width="3" fill="none" stroke-linecap="round"/>
			<rect x="56" y="52" width="9" height="6" rx="2" fill="#f7f0e0"/>
			${face(60, 86, 0.82)}`,
		sate: (g) => `
			<defs><linearGradient id="${g}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8662e"/><stop offset="1" stop-color="#7a3a14"/></linearGradient></defs>
			<rect x="57.5" y="14" width="5" height="96" rx="2.5" fill="#d9a066"/>
			<rect x="38" y="20" width="44" height="22" rx="10" fill="url(#${g}m)"/>
			<rect x="30" y="44" width="60" height="36" rx="14" fill="url(#${g}m)"/>
			<rect x="38" y="82" width="44" height="22" rx="10" fill="url(#${g}m)"/>
			<path d="M44 26 l10 10 M62 25 l10 10 M48 87 l10 10 M64 86 l10 10" stroke="#5a2a0c" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
			<path d="M36 50 q8 -4 16 0" stroke="#e8a067" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/>
			<path d="M34 76 q26 8 52 0" stroke="#8a4a10" stroke-width="4" fill="none" stroke-linecap="round" opacity=".55"/>
			${face(60, 58, 0.78)}`,
		tempe: (g) => `
			<defs><linearGradient id="${g}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe3b1"/><stop offset="1" stop-color="#e5b86d"/></linearGradient></defs>
			<rect x="24" y="28" width="72" height="70" rx="16" fill="url(#${g}t)" stroke="#c99a4c" stroke-width="2"/>
			${[[34, 38], [50, 36], [68, 38], [84, 40], [32, 56], [88, 58], [34, 82], [52, 90], [70, 90], [86, 82], [42, 70], [80, 70]]
				.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="3" transform="rotate(${(i * 37) % 90} ${x} ${y})" fill="#f6d79a" stroke="#d4a557" stroke-width="1"/>`)
				.join('')}
			${face(60, 60, 0.9)}`,
		kerupuk: (g) => {
			const pts = [];
			for (let i = 0; i <= 64; i++) {
				const a = (i / 64) * Math.PI * 2;
				const r = 38 + Math.sin(a * 9) * 3.2 + Math.sin(a * 4 + 1) * 1.5;
				pts.push(`${(60 + Math.cos(a) * r).toFixed(1)} ${(62 + Math.sin(a) * r).toFixed(1)}`);
			}
			return `
			<defs><radialGradient id="${g}c" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#f3dfb8"/></radialGradient></defs>
			<path d="M${pts.join(' L')} Z" fill="url(#${g}c)" stroke="#e6cb94" stroke-width="2"/>
			${[[36, 46], [80, 44], [88, 72], [40, 84], [66, 92], [30, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#f2b8a0"/>`).join('')}
			${face(60, 58, 0.92, true)}`;
		},
		jeruk: (g) => `
			<defs><radialGradient id="${g}o" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffc24a"/><stop offset="1" stop-color="#f07800"/></radialGradient></defs>
			<path d="M60 34 q-2 -10 4 -16" stroke="#6b4a1c" stroke-width="4" fill="none" stroke-linecap="round"/>
			<path d="M62 26 Q78 12 92 22 Q80 36 62 26 Z" fill="#3fae5a"/>
			<path d="M64 25 Q78 20 88 22" stroke="#2c8a45" stroke-width="1.6" fill="none"/>
			<circle cx="60" cy="68" r="36" fill="url(#${g}o)"/>
			${[[38, 58], [44, 88], [80, 90], [86, 60], [70, 46], [48, 44]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#e06d00" opacity=".6"/>`).join('')}
			<path d="M38 54 q4 -10 14 -14" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".5"/>
			${face(60, 66, 0.92)}`,
		esteh: (g) => `
			<defs><linearGradient id="${g}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e58a35"/><stop offset="1" stop-color="#8f3d0c"/></linearGradient></defs>
			<path d="M73 30 L88 8" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
			<path d="M73 30 L88 8" stroke="#e23b4e" stroke-width="6" stroke-linecap="round" stroke-dasharray="5 5"/>
			<path d="M30 26 L90 26 L83 106 Q60 110 37 106 Z" fill="#fff" opacity=".55"/>
			<path d="M33 40 L87 40 L82 102 Q60 106 38 102 Z" fill="url(#${g}t)"/>
			<rect x="38" y="34" width="16" height="15" rx="4" fill="#fff" opacity=".8" transform="rotate(-12 46 41)"/>
			<rect x="60" y="33" width="15" height="14" rx="4" fill="#fff" opacity=".75" transform="rotate(10 67 40)"/>
			<path d="M36 46 L40 98" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".45"/>
			${face(61, 70, 0.85)}`,
		cabai: (g) => `
			<defs><linearGradient id="${g}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a45"/><stop offset="1" stop-color="#c4102b"/></linearGradient></defs>
			<path d="M62 30 C64 20 72 14 80 14" stroke="#2f8a3e" stroke-width="5" fill="none" stroke-linecap="round"/>
			<path d="M56 30 C86 28 92 60 82 82 C74 98 54 108 34 104 C46 96 50 84 48 70 C46 52 40 34 56 30 Z" fill="url(#${g}r)"/>
			<path d="M46 34 Q62 24 76 36 Q62 42 46 34 Z" fill="#3fae5a"/>
			<path d="M54 46 q-2 16 0 28" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".45"/>
			${face(68, 60, 0.78, true)}`,
		telur: (g) => `
			<defs><radialGradient id="${g}y" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffd84d"/><stop offset="1" stop-color="#f59e0b"/></radialGradient></defs>
			<path d="M24 60 C18 38 44 26 62 30 C84 20 104 40 98 62 C104 84 84 102 60 98 C34 104 16 84 24 60 Z" fill="#fff" stroke="#f1e4cf" stroke-width="2"/>
			<circle cx="60" cy="64" r="25" fill="url(#${g}y)"/>
			<path d="M46 54 q4 -8 12 -10" stroke="#fff" stroke-width="3.6" fill="none" stroke-linecap="round" opacity=".6"/>
			${face(60, 60, 0.78)}`,
		perkedel: (g) => `
			<defs><radialGradient id="${g}p" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#efb556"/><stop offset="1" stop-color="#b66a1c"/></radialGradient></defs>
			<ellipse cx="60" cy="98" rx="38" ry="6" fill="#000" opacity=".15"/>
			<path d="M22 66 C20 44 40 32 60 32 C82 32 100 44 98 66 C98 88 80 96 60 96 C38 96 22 88 22 66 Z" fill="url(#${g}p)"/>
			${[[34, 50], [86, 52], [30, 76], [90, 78], [48, 88], [74, 90], [62, 40]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#8c4a10" opacity=".55"/>`).join('')}
			${[[42, 42], [80, 44], [38, 86], [84, 86]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#3f9a4a"/>`).join('')}
			${face(60, 62, 0.9)}`,
		bawang: (g) => `
			<defs><linearGradient id="${g}w" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d96a95"/><stop offset="1" stop-color="#8e2756"/></linearGradient></defs>
			<path d="M60 16 q-4 8 -2 16" stroke="#b9895a" stroke-width="3" fill="none" stroke-linecap="round"/>
			<path d="M58 30 C30 46 22 66 28 84 C34 100 50 104 60 104 C70 104 86 100 92 84 C98 66 88 46 62 30 Z" fill="url(#${g}w)"/>
			<path d="M60 34 C46 52 44 80 52 102 M60 34 C74 52 76 80 68 102" stroke="#f3a6c4" stroke-width="2" fill="none" opacity=".55"/>
			<path d="M50 104 l-3 8 M56 105 l-1 8 M64 105 l1 8 M70 104 l3 8" stroke="#c9a77a" stroke-width="2.2" stroke-linecap="round"/>
			<path d="M38 64 q2 -12 12 -20" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".4"/>
			${face(60, 70, 0.85)}`,
		ayam: (g) => `
			<defs><radialGradient id="${g}c" cx=".4" cy=".32" r=".8"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#f5b800"/></radialGradient></defs>
			<path d="M52 101 v8 M68 101 v8 M48 109 h8 M64 109 h8" stroke="#f08a00" stroke-width="3.4" stroke-linecap="round"/>
			<path d="M56 30 q2 -12 10 -12 q-4 6 -2 12 q4 -8 10 -6 q-6 4 -8 8" fill="#f5b800"/>
			<circle cx="60" cy="66" r="36" fill="url(#${g}c)"/>
			<path d="M26 70 q-10 8 -4 20 q12 -2 14 -14 Z" fill="#f0a800"/>
			<path d="M94 70 q10 8 4 20 q-12 -2 -14 -14 Z" fill="#f0a800"/>
			${eyes(60, 58, 0.9)}${cheeks(60, 60, 0.9)}
			<path d="M53 68 L67 68 L60 77 Z" fill="#ff8a1f" stroke="#e06d00" stroke-width="1.5" stroke-linejoin="round"/>`,
		kopi: (g) => `
			${steam(56, 30)}
			<defs><linearGradient id="${g}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#efe5d8"/></linearGradient></defs>
			<path d="M84 52 q20 0 20 18 q0 18 -22 18" fill="none" stroke="#efe5d8" stroke-width="9"/>
			<path d="M84 52 q20 0 20 18 q0 18 -22 18" fill="none" stroke="#fff" stroke-width="4"/>
			<path d="M26 40 h60 v52 q0 14 -14 14 h-32 q-14 0 -14 -14 Z" fill="url(#${g}m)"/>
			<ellipse cx="56" cy="40" rx="30" ry="7" fill="#fff"/>
			<ellipse cx="56" cy="40" rx="26" ry="5" fill="#6b3a1c"/>
			<path d="M52 39 q-3 -3 0 -4 q2 0 4 2 q2 -2 4 -2 q3 1 0 4 l-4 3 Z" fill="#f3dcc0"/>
			<rect x="26" y="90" width="60" height="6" fill="#7c0d20" opacity=".9"/>
			${face(56, 64, 0.88)}`,
	};

	function svg(key, size) {
		// dress-up characters ("q:....", characters.js) show head and shoulders
		if (window.SSBChar && window.SSBChar.is(key)) return window.SSBChar.badge(key, size);
		const item = LIST.find((a) => a.key === key) || LIST[0];
		const g = 'ssbav' + ++uid;
		const px = size ? ` width="${size}" height="${size}"` : '';
		return (
			`<svg viewBox="0 0 120 120"${px} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${item.name}">` +
			`<defs><radialGradient id="${g}bg" cx=".32" cy=".25" r=".9"><stop offset="0" stop-color="${item.bg[0]}"/><stop offset="1" stop-color="${item.bg[1]}"/></radialGradient></defs>` +
			`<circle cx="60" cy="60" r="58" fill="url(#${g}bg)"/>` +
			`<circle cx="60" cy="60" r="53" fill="none" stroke="#fff" stroke-width="2.5" opacity=".35"/>` +
			`<path d="M22 40 A44 44 0 0 1 60 16" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".28"/>` +
			`<g>${(DRAW[item.key] || DRAW.soto)(g)}</g></svg>`
		);
	}

	window.SSBAvatars = {
		list: LIST,
		keys: LIST.map((a) => a.key),
		name: (key) => (String(key || '').startsWith('q:') ? 'Karakter' : (LIST.find((a) => a.key === key) || LIST[0]).name),
		svg,
	};
})();
