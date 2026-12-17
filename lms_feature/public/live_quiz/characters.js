/* SSB Live Quiz dress-up characters, drawn as SVG.
 *
 * A character is stored as the player's avatar in the form "q:SHTBF", one
 * base-36 character each for skin, hat, top, bottom and shoes, e.g. "q:03120".
 * The backend only checks that shape (live_quiz.py, CHARACTER); the pieces
 * themselves live here.
 *
 *   SSBChar.figure(code)        full body, for the lobby floor, podium, editor
 *   SSBChar.badge(code, size)   head and shoulders in a circle, for lists
 *   SSBChar.part(code, slot)    one piece close up, for the editor's grid
 *   SSBChar.parts               the catalogue: skin, hat, top, bottom, shoes
 *   SSBChar.random()            a random outfit
 */
(function () {
	let uid = 0;
	const INK = '#1f1a1c';

	// ---------------------------------------------------------------- catalogue
	const SKIN = [
		{ name: 'Putih', c: '#f3f2f5', d: '#d9d6df' },
		{ name: 'Kuning langsat', c: '#f8dcc0', d: '#e2bb98' },
		{ name: 'Sawo terang', c: '#e7bf95', d: '#c99a6c' },
		{ name: 'Sawo matang', c: '#c99367', d: '#a5704a' },
		{ name: 'Cokelat', c: '#9a6640', d: '#7a4c2c' },
		{ name: 'Gelap', c: '#61402a', d: '#47301f' },
	];
	const HATS = [
		// slots 0 and 6-9 are hairstyles (no hat); the numbers stay as they were
		// so codes saved earlier keep working
		{ name: 'Rambut pendek', hair: 'short' },
		{ name: 'Peci' },
		{ name: 'Blangkon' },
		{ name: 'Topi koki' },
		{ name: 'Kupluk' },
		{ name: 'Topi SSB' },
		{ name: 'Rambut panjang', hair: 'long' },
		{ name: 'Kuncir kuda', hair: 'pony' },
		{ name: 'Rambut cepol', hair: 'bun' },
		{ name: 'Rambut ikal', hair: 'curly' },
		{ name: 'Caping' },
		{ name: 'Bandana' },
	];
	const TOPS = [
		{ name: 'Kaos putih', c: '#f7f7f8', d: '#d8d8de', sleeve: 'short' },
		{ name: 'Kaos SSB', c: '#8a1630', d: '#5e0d20', sleeve: 'short', band: '#f5c518' },
		{ name: 'Batik', c: '#7a4a22', d: '#55321a', sleeve: 'long', pattern: 'batik', collar: '#5a3519' },
		{ name: 'Kemeja kotak', c: '#c8323b', d: '#93222a', sleeve: 'short', pattern: 'plaid', collar: '#a2262e' },
		{ name: 'Polo hijau', c: '#2f9e5c', d: '#1f7444', sleeve: 'short', collar: '#25844c', placket: true },
		{ name: 'Kaos garis', c: '#f4f4f4', d: '#cfcfd4', sleeve: 'short', pattern: 'stripe' },
		{ name: 'Seragam koki', c: '#fbfbfb', d: '#d9d9de', sleeve: 'long', chef: true },
		{ name: 'Celemek SSB', c: '#f4f4f4', d: '#d2d2d8', sleeve: 'short', apron: '#8a1630' },
		{ name: 'Hoodie kuning', c: '#f4b81e', d: '#c98f0c', sleeve: 'long', hood: true },
		{ name: 'Jaket jeans', c: '#3f6fb5', d: '#2c5089', sleeve: 'long', collar: '#33609e', placket: true },
	];
	const BOTTOMS = [
		{ name: 'Celana hitam', c: '#2e2a2f', d: '#1b181c', kind: 'long' },
		{ name: 'Jeans', c: '#3c5f9c', d: '#2a4677', kind: 'long' },
		{ name: 'Celana pendek', c: '#cdb48a', d: '#a88f66', kind: 'short' },
		{ name: 'Rok panjang', c: '#2e2a2f', d: '#1b181c', kind: 'skirt' },
		{ name: 'Training', c: '#8d8f99', d: '#6b6d77', kind: 'long', stripe: true },
		{ name: 'Sarung', c: '#2f5a8a', d: '#1f3e63', kind: 'skirt', pattern: 'plaid2' },
		{ name: 'Rok batik', c: '#8a5a2b', d: '#5e3b1b', kind: 'skirt', pattern: 'batik' },
	];
	const SHOES = [
		{ name: 'Sneakers putih', c: '#fafafa', d: '#c9c9d0', sole: '#e05252' },
		{ name: 'Pantofel', c: '#2a2224', d: '#120e0f', sole: '#120e0f', shine: true },
		{ name: 'Sandal jepit', sandal: '#2d8be0' },
		{ name: 'Sepatu bot', c: '#8a5228', d: '#5f3518', sole: '#3a2210', tall: true },
		{ name: 'Sneakers merah', c: '#d63b3b', d: '#a52727', sole: '#fafafa' },
		{ name: 'Sepatu dapur', c: '#ffffff', d: '#cfd2d8', sole: '#9aa0aa', clog: true },
	];
	const parts = { skin: SKIN, hat: HATS, top: TOPS, bottom: BOTTOMS, shoes: SHOES };
	const SLOTS = ['skin', 'hat', 'top', 'bottom', 'shoes'];

	// ---------------------------------------------------------------- code
	function decode(code) {
		const raw = String(code || '').startsWith('q:') ? String(code).slice(2) : '';
		const sel = {};
		SLOTS.forEach((slot, i) => {
			const n = parseInt(raw[i] || '0', 36);
			const list = parts[slot];
			sel[slot] = Number.isFinite(n) && n >= 0 && n < list.length ? n : 0;
		});
		return sel;
	}
	const encode = (sel) => 'q:' + SLOTS.map((s) => (sel[s] || 0).toString(36)).join('');
	const pick = (n) => Math.floor(Math.random() * n);
	function random() {
		const sel = {};
		SLOTS.forEach((s) => (sel[s] = pick(parts[s].length)));
		return encode(sel);
	}

	// ---------------------------------------------------------------- pieces
	function defs(g, sel) {
		const top = TOPS[sel.top];
		const bot = BOTTOMS[sel.bottom];
		const skin = SKIN[sel.skin];
		let d =
			`<radialGradient id="${g}head" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="${skin.c}" stop-opacity="0"/><stop offset="1" stop-color="${skin.d}" stop-opacity=".55"/></radialGradient>` +
			`<linearGradient id="${g}shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".18"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></linearGradient>`;
		const pat = (id, kind, base, dark) => {
			if (kind === 'batik')
				return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${base}"/><circle cx="4" cy="4" r="2.2" fill="none" stroke="#e3b46a" stroke-width=".9"/><circle cx="0" cy="0" r="1.1" fill="#e3b46a"/><circle cx="8" cy="0" r="1.1" fill="#e3b46a"/><circle cx="0" cy="8" r="1.1" fill="#e3b46a"/><circle cx="8" cy="8" r="1.1" fill="#e3b46a"/><circle cx="4" cy="4" r=".7" fill="${dark}"/></pattern>`;
			if (kind === 'plaid')
				return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="${base}"/><rect x="0" y="3" width="8" height="2" fill="${dark}" opacity=".8"/><rect x="3" y="0" width="2" height="8" fill="${dark}" opacity=".8"/><rect x="0" y="6.6" width="8" height=".6" fill="#fff" opacity=".35"/><rect x="6.6" y="0" width=".6" height="8" fill="#fff" opacity=".35"/></pattern>`;
			if (kind === 'plaid2')
				return `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${base}"/><rect x="0" y="4" width="10" height="2.4" fill="#e8c35a" opacity=".85"/><rect x="4" y="0" width="2.4" height="10" fill="#e8c35a" opacity=".55"/><rect x="0" y="0" width="10" height="1" fill="${dark}"/></pattern>`;
			if (kind === 'stripe')
				return `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${base}"/><rect width="6" height="3" fill="#232026"/></pattern>`;
			return '';
		};
		if (top.pattern) d += pat(`${g}top`, top.pattern, top.c, top.d);
		if (bot.pattern) d += pat(`${g}bot`, bot.pattern, bot.c, bot.d);
		return `<defs>${d}</defs>`;
	}

	const fillOf = (g, item, slot) => (item.pattern ? `url(#${g}${slot})` : item.c);

	function legs(g, sel) {
		const skin = SKIN[sel.skin];
		const b = BOTTOMS[sel.bottom];
		const f = fillOf(g, b, 'bot');
		let s = '';
		// legs (skin) first; trousers or a skirt cover them
		s += `<rect x="38" y="96" width="10" height="24" rx="4" fill="${skin.c}" stroke="${skin.d}" stroke-width="1"/>`;
		s += `<rect x="52" y="96" width="10" height="24" rx="4" fill="${skin.c}" stroke="${skin.d}" stroke-width="1"/>`;
		if (b.kind === 'long' || b.kind === 'short') {
			const h = b.kind === 'long' ? 24 : 12;
			s += `<path d="M36 94 H64 V${96 + h} Q64 ${98 + h} 62 ${98 + h} H53 Q51 ${98 + h} 51 ${96 + h} V104 H49 V${96 + h} Q49 ${98 + h} 47 ${98 + h} H38 Q36 ${98 + h} 36 ${96 + h} Z" fill="${f}" stroke="${b.d}" stroke-width="1.2" stroke-linejoin="round"/>`;
			if (b.stripe)
				s += `<rect x="36.6" y="95" width="1.8" height="${h + 2}" fill="#fff"/><rect x="61.6" y="95" width="1.8" height="${h + 2}" fill="#fff"/>`;
			if (b.kind === 'long' && !b.pattern)
				s += `<path d="M44 100 V118 M56 100 V118" stroke="#000" stroke-opacity=".12" stroke-width="1"/>`;
		} else {
			// skirt / sarung: a gentle A-line down to the ankles
			s += `<path d="M36 94 H64 L67 118 Q67 121 64 121 H36 Q33 121 33 118 Z" fill="${f}" stroke="${b.d}" stroke-width="1.2" stroke-linejoin="round"/>`;
			s += `<path d="M44 98 L42 119 M56 98 L58 119" stroke="#000" stroke-opacity=".12" stroke-width="1"/>`;
		}
		return s;
	}

	function shoes(g, sel) {
		const sh = SHOES[sel.shoes];
		const skin = SKIN[sel.skin];
		const foot = (x) => {
			if (sh.sandal)
				return (
					`<path d="M${x - 7} 121 Q${x - 7} 117 ${x - 2} 117 H${x + 3} Q${x + 8} 117 ${x + 8} 121 V123 H${x - 7} Z" fill="${skin.c}" stroke="${skin.d}" stroke-width="1"/>` +
					`<rect x="${x - 8}" y="123" width="17" height="2.6" rx="1.3" fill="${sh.sandal}"/>` +
					`<path d="M${x - 4} 118.5 L${x} 121 L${x + 5} 118.5" fill="none" stroke="${sh.sandal}" stroke-width="1.6" stroke-linecap="round"/>`
				);
			const top = sh.tall ? 110 : sh.clog ? 116 : 117;
			let s = `<path d="M${x - 7} ${top + 2} Q${x - 7} ${top} ${x - 4} ${top} H${x + 3} Q${x + 9} ${top} ${x + 9.5} ${top + 6} V124 H${x - 7.5} Z" fill="${sh.c}" stroke="${sh.d}" stroke-width="1.1" stroke-linejoin="round"/>`;
			s += `<rect x="${x - 8}" y="123" width="18.5" height="3" rx="1.5" fill="${sh.sole}"/>`;
			if (sh.shine) s += `<path d="M${x - 3} ${top + 2.5} Q${x + 2} ${top + 1.5} ${x + 5} ${top + 4}" stroke="#fff" stroke-opacity=".45" stroke-width="1.2" fill="none"/>`;
			if (sh.clog) s += `<circle cx="${x - 2}" cy="${top + 4}" r=".9" fill="${sh.d}"/><circle cx="${x + 2}" cy="${top + 4}" r=".9" fill="${sh.d}"/><circle cx="${x + 6}" cy="${top + 5}" r=".9" fill="${sh.d}"/>`;
			if (!sh.tall && !sh.clog && !sh.shine) s += `<path d="M${x - 3} ${top + 1.5} L${x + 2} ${top + 4.5} M${x - 3} ${top + 4.5} L${x + 2} ${top + 1.5}" stroke="${sh.d}" stroke-width=".9"/>`;
			return s;
		};
		return foot(43) + foot(57);
	}

	function torso(g, sel) {
		const t = TOPS[sel.top];
		const skin = SKIN[sel.skin];
		const f = fillOf(g, t, 'top');
		let s = '';
		// arms: sleeve, then the hand
		const arm = (side) => {
			const x = side < 0 ? 27.5 : 72.5;
			const rot = side < 0 ? 9 : -9;
			const sleeveH = t.sleeve === 'long' ? 24 : 11;
			return (
				`<g transform="rotate(${rot} ${x} 68)">` +
				`<rect x="${x - 5}" y="66" width="10" height="26" rx="5" fill="${skin.c}" stroke="${skin.d}" stroke-width="1"/>` +
				`<rect x="${x - 5.5}" y="65" width="11" height="${sleeveH}" rx="5" fill="${f}" stroke="${t.d}" stroke-width="1.1"/>` +
				`<circle cx="${x}" cy="93" r="4.6" fill="${skin.c}" stroke="${skin.d}" stroke-width="1"/>` +
				`</g>`
			);
		};
		s += arm(-1) + arm(1);
		// body
		s += `<path d="M31 72 Q31 64 39 64 H61 Q69 64 69 72 V97 Q69 99 67 99 H33 Q31 99 31 97 Z" fill="${f}" stroke="${t.d}" stroke-width="1.2" stroke-linejoin="round"/>`;
		s += `<path d="M31 72 Q31 64 39 64 H61 Q69 64 69 72 V97 Q69 99 67 99 H33 Q31 99 31 97 Z" fill="url(#${g}shade)"/>`;
		if (t.band) s += `<rect x="31.6" y="78" width="36.8" height="5" fill="${t.band}"/><circle cx="50" cy="72" r="2.6" fill="${t.band}"/>`;
		if (t.collar) s += `<path d="M41 64 L50 72 L59 64 L56 63 L50 68 L44 63 Z" fill="${t.collar}" stroke="${t.d}" stroke-width=".8"/>`;
		if (t.placket) s += `<path d="M50 70 V84" stroke="${t.d}" stroke-width="1.4"/><circle cx="50" cy="75" r=".9" fill="#fff"/><circle cx="50" cy="80" r=".9" fill="#fff"/>`;
		if (t.chef)
			s +=
				`<path d="M44 64 L50 70 L56 64" fill="none" stroke="${t.d}" stroke-width="1.2"/>` +
				[73, 80, 87].map((y) => `<circle cx="45" cy="${y}" r="1.3" fill="#9aa0aa"/><circle cx="55" cy="${y}" r="1.3" fill="#9aa0aa"/>`).join('');
		if (t.apron)
			s +=
				`<path d="M40 64 L41 71 M60 64 L59 71" stroke="${t.apron}" stroke-width="2"/>` +
				`<path d="M40 71 H60 V76 Q60 78 62 79 V99 H38 V79 Q40 78 40 76 Z" fill="${t.apron}"/>` +
				`<rect x="44" y="84" width="12" height="7" rx="1.5" fill="none" stroke="#f5c518" stroke-width="1"/>` +
				`<path d="M38 80 H62" stroke="#f5c518" stroke-width="1"/>`;
		if (t.hood) s += `<path d="M38 64 Q50 74 62 64" fill="none" stroke="${t.d}" stroke-width="2.2"/><path d="M47 69 V78 M53 69 V78" stroke="#fff" stroke-width="1.1"/><rect x="41" y="86" width="18" height="8" rx="3" fill="none" stroke="${t.d}" stroke-width="1.1"/>`;
		if (!t.collar && !t.chef && !t.hood && !t.apron) s += `<path d="M43 64 Q50 69 57 64" fill="none" stroke="${t.d}" stroke-width="1.2"/>`;
		return s;
	}

	const HEAD = 'M20 40 C20 18 33 10 50 10 C67 10 80 18 80 40 C80 60 68 68 50 68 C32 68 20 60 20 40 Z';

	function face(cx, cy, sel) {
		const blush = sel.skin <= 3;
		return (
			`<ellipse cx="${cx - 8}" cy="${cy}" rx="3.4" ry="5.4" fill="${INK}"/>` +
			`<ellipse cx="${cx + 8}" cy="${cy}" rx="3.4" ry="5.4" fill="${INK}"/>` +
			`<circle cx="${cx - 9}" cy="${cy - 2.4}" r="1.2" fill="#fff"/>` +
			`<circle cx="${cx + 7}" cy="${cy - 2.4}" r="1.2" fill="#fff"/>` +
			(blush
				? `<ellipse cx="${cx - 15}" cy="${cy + 7}" rx="3.6" ry="2" fill="#ff7c8f" opacity=".32"/><ellipse cx="${cx + 15}" cy="${cy + 7}" rx="3.6" ry="2" fill="#ff7c8f" opacity=".32"/>`
				: '')
		);
	}

	// hair: a back layer (behind the head, over the shoulders) and a front
	// layer (the top of the head and the fringe)
	const HAIR = '#2b211d';
	const HAIR_D = '#140f0d';
	const HAIR_HI = '#5a463d';
	const TOP_HAIR = 'M19 41 C16 16 33 5 50 5 C67 5 84 16 81 41 C79 34 77 30 73 27 Q65 31 57 25 Q49 31 41 25 Q33 31 27 27 C23 30 21 35 19 41 Z';
	function hairBack(sel) {
		const h = HATS[sel.hat].hair;
		if (h === 'long') return `<path d="M21 30 C12 46 13 72 17 88 Q25 93 33 88 L35 62 H65 L67 88 Q75 93 83 88 C87 72 88 46 79 30 Z" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.2"/>`;
		if (h === 'pony')
			return `<path d="M72 22 C90 20 97 40 92 60 C90 70 84 76 80 78 C84 66 84 52 76 42 Z" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.2"/><path d="M80 36 C86 44 88 56 85 66" stroke="${HAIR_HI}" stroke-width="1.4" fill="none"/>`;
		if (h === 'bun') return `<circle cx="50" cy="1" r="10" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.2"/><path d="M44 -3 Q50 -7 56 -3" stroke="${HAIR_HI}" stroke-width="1.4" fill="none"/>`;
		if (h === 'curly')
			return [[20, 44, 9], [80, 44, 9], [18, 56, 8], [82, 56, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.1"/>`).join('');
		return '';
	}
	function hairFront(sel) {
		const h = HATS[sel.hat].hair;
		if (!h) return '';
		if (h === 'curly')
			return (
				[[22, 34, 9], [28, 22, 10], [39, 13, 10], [50, 10, 10], [61, 13, 10], [72, 22, 10], [78, 34, 9], [33, 27, 7], [45, 22, 7], [56, 22, 7], [67, 27, 7]]
					.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.1"/>`)
					.join('') + `<path d="M34 12 Q40 9 46 9" stroke="${HAIR_HI}" stroke-width="1.6" fill="none"/>`
			);
		let s = `<path d="${TOP_HAIR}" fill="${HAIR}" stroke="${HAIR_D}" stroke-width="1.2" stroke-linejoin="round"/>`;
		if (h === 'long') s += `<path d="M50 6 Q47 16 49 25" stroke="${HAIR_D}" stroke-width="1.2" fill="none"/>`;
		if (h === 'pony') s += `<circle cx="74" cy="22" r="3.4" fill="#c21d3c" stroke="#7c0d20" stroke-width="1"/>`;
		if (h === 'bun') s += `<rect x="44" y="6" width="12" height="3.4" rx="1.7" fill="#c21d3c" stroke="#7c0d20" stroke-width=".9"/>`;
		return s + `<path d="M31 13 Q40 8 49 8" stroke="${HAIR_HI}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
	}

	function head(g, sel) {
		const skin = SKIN[sel.skin];
		return (
			hairBack(sel) +
			`<path d="${HEAD}" fill="${skin.c}" stroke="${skin.d}" stroke-width="1.4"/>` +
			`<path d="${HEAD}" fill="url(#${g}head)"/>` +
			face(50, 44, sel) +
			hairFront(sel) +
			hatOn(g, sel)
		);
	}

	function hatOn(g, sel) {
		switch (sel.hat) {
			case 1: // peci
				return `<path d="M30 22 Q30 9 50 8 Q70 9 70 22 L69 27 Q50 23 31 27 Z" fill="#232024" stroke="#0e0c0d" stroke-width="1.2"/><path d="M31.5 24 Q50 20 68.5 24" stroke="#4a4448" stroke-width="1.1" fill="none"/><path d="M36 13 Q42 10 48 10" stroke="#fff" stroke-opacity=".25" stroke-width="1.5" fill="none"/>`;
			case 2: // blangkon
				return `<path d="M21 34 C20 15 34 7 50 7 C66 7 80 15 79 34 Q50 26 21 34 Z" fill="#6e4422" stroke="#43280f" stroke-width="1.2"/><path d="M24 26 Q50 18 76 26" stroke="#d9a654" stroke-width="1.6" fill="none"/><path d="M30 17 Q50 11 70 17" stroke="#d9a654" stroke-width="1.1" fill="none" stroke-dasharray="2 2"/><circle cx="34" cy="22" r="1.2" fill="#d9a654"/><circle cx="66" cy="22" r="1.2" fill="#d9a654"/>`;
			case 3: // topi koki
				return `<path d="M30 20 C22 18 22 4 32 4 C33 -6 45 -9 50 -3 C55 -9 67 -6 68 4 C78 4 78 18 70 20 Z" fill="#fff" stroke="#cfd2d8" stroke-width="1.2"/><path d="M40 -1 Q42 8 41 17 M60 -1 Q58 8 59 17" stroke="#d9dce2" stroke-width="1.1" fill="none"/><rect x="29" y="17" width="42" height="9" rx="2.5" fill="#fff" stroke="#cfd2d8" stroke-width="1.2"/>`;
			case 4: // kupluk
				return `<path d="M22 31 C22 13 35 7 50 7 C65 7 78 13 78 31 Z" fill="#9aa1ad" stroke="#6f7682" stroke-width="1.2"/><rect x="21" y="27" width="58" height="8" rx="4" fill="#b7bdc7" stroke="#6f7682" stroke-width="1.1"/>${[26, 31, 36, 41, 46, 51, 56, 61, 66, 71].map((x) => `<path d="M${x} 28 V34" stroke="#8a919c" stroke-width="1"/>`).join('')}<circle cx="50" cy="5" r="5.5" fill="#d8dce3" stroke="#6f7682" stroke-width="1.1"/><path d="M34 13 Q50 10 66 13 M30 19 Q50 15 70 19" stroke="#c3c8d0" stroke-width="1" fill="none" stroke-dasharray="1.6 1.6"/>`;
			case 5: // topi SSB (cap)
				return `<path d="M23 30 C23 13 36 7 50 7 C64 7 77 13 77 30 Z" fill="#8a1630" stroke="#5e0d20" stroke-width="1.2"/><path d="M22 30 Q50 25 78 30 Q72 37 50 36 Q28 37 22 30 Z" fill="#6f1026" stroke="#4d0a1a" stroke-width="1.1"/><circle cx="50" cy="7.5" r="2" fill="#5e0d20"/><path d="M42 19 L50 14 L58 19 L55 23 H45 Z" fill="#f5c518"/>`;
			case 10: // caping
				return `<path d="M8 30 L50 2 L92 30 Q50 36 8 30 Z" fill="#e2c07a" stroke="#a98642" stroke-width="1.2" stroke-linejoin="round"/><path d="M50 2 L36 31 M50 2 L64 31 M50 2 L22 30 M50 2 L78 30" stroke="#b9954e" stroke-width=".9"/><path d="M8 30 Q50 36 92 30" stroke="#8a6a2e" stroke-width="1.6" fill="none"/>`;
			case 11: // bandana
				return `<path d="M21 28 Q50 18 79 28 L79 34 Q50 25 21 34 Z" fill="#d63b3b" stroke="#a52727" stroke-width="1.1"/><circle cx="30" cy="29" r=".9" fill="#fff"/><circle cx="42" cy="25.5" r=".9" fill="#fff"/><circle cx="58" cy="25.5" r=".9" fill="#fff"/><circle cx="70" cy="29" r=".9" fill="#fff"/><path d="M78 30 L87 26 L85 33 Z M78 32 L86 38 L79 37 Z" fill="#d63b3b" stroke="#a52727" stroke-width="1"/>`;
			default:
				return '';
		}
	}

	function body(g, sel, shadow) {
		return (
			(shadow ? `<ellipse cx="50" cy="126" rx="22" ry="3.6" fill="#000" opacity=".28"/>` : '') +
			legs(g, sel) +
			shoes(g, sel) +
			torso(g, sel) +
			head(g, sel)
		);
	}

	// ---------------------------------------------------------------- output
	function figure(code, opts = {}) {
		const sel = typeof code === 'object' ? code : decode(code);
		const g = 'ssbq' + ++uid;
		const size = opts.height ? ` height="${opts.height}"` : '';
		return `<svg viewBox="0 -12 100 142"${size} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Karakter">${defs(g, sel)}${body(g, sel, opts.shadow !== false)}</svg>`;
	}

	// head and shoulders in a circle; the circle colour follows the outfit
	function badge(code, size) {
		const sel = decode(code);
		const g = 'ssbq' + ++uid;
		const t = TOPS[sel.top];
		const px = size ? ` width="${size}" height="${size}"` : '';
		const bg = ['#ffd6a3', '#ffc1cc', '#bfe3ff', '#c9f2d6', '#e3d3ff', '#ffe58f'][(sel.top + sel.hat) % 6];
		return (
			`<svg viewBox="0 0 120 120"${px} xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Karakter">${defs(g, sel)}` +
			`<clipPath id="${g}c"><circle cx="60" cy="60" r="58"/></clipPath>` +
			`<circle cx="60" cy="60" r="58" fill="${bg}"/>` +
			`<g clip-path="url(#${g}c)"><g transform="translate(60 60) scale(1.16) translate(-50 -42)">${torso(g, sel)}${head(g, sel)}</g></g>` +
			`<circle cx="60" cy="60" r="56.5" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>` +
			`<circle cx="60" cy="60" r="58" fill="none" stroke="${t.d}" stroke-width="1" opacity=".25"/></svg>`
		);
	}

	// one piece close up, for the editor's grid
	const VIEW = { hat: '8 -12 84 56', top: '16 56 68 48', bottom: '22 90 56 38', shoes: '26 104 48 26' };
	function part(code, slot) {
		const sel = decode(code);
		const g = 'ssbq' + ++uid;
		let inner;
		if (slot === 'hat') {
			const h = HATS[sel.hat];
			// a hairstyle is shown on a plain head, a hat on a faded one
			if (h.hair) return `<svg viewBox="6 -12 88 104" xmlns="http://www.w3.org/2000/svg">${defs(g, sel)}${head(g, { ...sel, skin: 1 })}</svg>`;
			inner = `<path d="${HEAD}" fill="#e9e6ee" opacity=".55"/>` + hatOn(g, sel);
			return `<svg viewBox="${VIEW.hat}" xmlns="http://www.w3.org/2000/svg">${defs(g, sel)}${inner}</svg>`;
		}
		if (slot === 'top') inner = torso(g, { ...sel, skin: 0 });
		else if (slot === 'bottom') inner = legs(g, { ...sel, skin: 0 });
		else inner = shoes(g, { ...sel, skin: 0 });
		return `<svg viewBox="${VIEW[slot]}" xmlns="http://www.w3.org/2000/svg">${defs(g, sel)}${inner}</svg>`;
	}

	window.SSBChar = {
		parts,
		slots: SLOTS,
		decode,
		encode,
		random,
		figure,
		badge,
		part,
		is: (code) => /^q:[0-9a-z]{5}$/.test(String(code || '')),
	};
})();
