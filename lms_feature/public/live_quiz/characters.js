/* SSB Live Quiz dress-up characters, from the 3D asset pack (img/av).
 *
 * A character is stored as the player's avatar in the form "q:SHTBF", one
 * base-36 character each for skin, head (hair or hat), top, bottom and shoes,
 * e.g. "q:03120". The backend only checks that shape (live_quiz.py,
 * CHARACTER); the pieces live here. Every layer is drawn on the same canvas,
 * so stacking them in order (skin, shoes, bottom, top, head) dresses the
 * character. Indices past the end of a list fall back to the first item.
 *
 *   SSBChar.figure(code)        full body, for the lobby, podium and editor
 *   SSBChar.badge(code)         head and shoulders in a circle, for lists
 *   SSBChar.part(code, slot)    one piece as an icon, for the editor's grid
 *   SSBChar.asset(path)         URL of another image in img/ (backgrounds, props)
 *   SSBChar.parts               the catalogue: skin, hat, top, bottom, shoes
 *   SSBChar.random()            a random outfit
 */
(function () {
	const script = document.currentScript;
	const src = (script && script.src) || '/assets/lms_feature/live_quiz/characters.js';
	const BASE = src.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'img/';
	const VER = (src.match(/[?&]v=([^&#]+)/) || [])[1];
	const asset = (path) => BASE + path + (VER ? '?v=' + VER : '');

	// ---------------------------------------------------------------- catalogue
	const SKIN = [
		{ name: 'Putih porselen', c: '#f2f3f7' },
		{ name: 'Kuning langsat', c: '#f7d3b5' },
		{ name: 'Sawo terang', c: '#e5b887' },
		{ name: 'Sawo matang', c: '#c48758' },
		{ name: 'Cokelat', c: '#9b643d' },
		{ name: 'Gelap', c: '#6a4028' },
	];
	// no hijab here on purpose; hair and hats only
	const HATS = [
		{ name: 'Rambut pendek' },
		{ name: 'Peci' },
		{ name: 'Blangkon batik' },
		{ name: 'Topi koki' },
		{ name: 'Kupluk rajut' },
		{ name: 'Topi SSB' },
		{ name: 'Kuncir kuda' },
		{ name: 'Rambut keriting' },
		{ name: 'Bandana' },
	];
	const TOPS = [
		{ name: 'Polo marun SSB', bg: '#ffd6a3' },
		{ name: 'Apron SSB', bg: '#ffc1cc' },
		{ name: 'Batik kawung', bg: '#ffe58f' },
		{ name: 'Flanel merah', bg: '#ffc9b8' },
		{ name: 'Kaos zamrud', bg: '#c9f2d6' },
		{ name: 'Kaos garis', bg: '#bfe3ff' },
		{ name: 'Baju koki', bg: '#e3d3ff' },
		{ name: 'Hoodie emas', bg: '#fff1b8' },
	];
	const BOTTOMS = [
		{ name: 'Celana gelap' },
		{ name: 'Jeans biru' },
		{ name: 'Celana pendek' },
		{ name: 'Rok denim' },
		{ name: 'Celana olahraga' },
		{ name: 'Sarung batik' },
	];
	const SHOES = [{ name: 'Sneakers putih' }, { name: 'Sepatu hitam' }, { name: 'Sneakers marun' }, { name: 'Boots cokelat' }];
	const parts = { skin: SKIN, hat: HATS, top: TOPS, bottom: BOTTOMS, shoes: SHOES };
	const SLOTS = ['skin', 'hat', 'top', 'bottom', 'shoes'];
	const FILE = { skin: 'skin', hat: 'head', top: 'top', bottom: 'bottom', shoes: 'shoes' };

	// ---------------------------------------------------------------- code
	function decode(code) {
		const raw = String(code || '').startsWith('q:') ? String(code).slice(2) : '';
		const sel = {};
		SLOTS.forEach((slot, i) => {
			const n = parseInt(raw[i] || '0', 36);
			sel[slot] = Number.isFinite(n) && n >= 0 && n < parts[slot].length ? n : 0;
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

	// ---------------------------------------------------------------- styles (once)
	const css = `
.ssbq-fig{position:relative;display:block;height:100%;aspect-ratio:284/480;margin:0 auto;}
.ssbq-fig img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;user-select:none;-webkit-user-drag:none;}
.ssbq-badge{position:relative;display:block;width:100%;height:100%;border-radius:50%;overflow:hidden;background:radial-gradient(circle at 35% 26%,#fffdf7 0,var(--bg,#ffd6a3) 62%,color-mix(in srgb,var(--bg,#ffd6a3) 70%,#7c0d20) 100%);box-shadow:inset 0 0 0 2px rgba(255,255,255,.7),0 2px 6px rgba(40,4,10,.25);}
.ssbq-badge .ssbq-fig{position:absolute;left:50%;top:2%;height:205%;transform:translateX(-50%);}
.ssbq-part{display:block;width:100%;height:100%;object-fit:contain;pointer-events:none;}
.ssbq-swatch{display:block;width:100%;height:100%;border-radius:12px;box-shadow:inset 0 3px 6px rgba(255,255,255,.45),inset 0 -3px 6px rgba(0,0,0,.18);}`;
	if (!document.getElementById('ssbq-style')) {
		const st = document.createElement('style');
		st.id = 'ssbq-style';
		st.textContent = css;
		(document.head || document.documentElement).append(st);
	}

	// ---------------------------------------------------------------- output
	const layerUrl = (slot, i) => asset(`av/${FILE[slot]}_${i}.webp`);
	function layers(sel) {
		// stacking order from the asset pack: skin, shoes, bottom, top, head
		return ['skin', 'shoes', 'bottom', 'top', 'hat'].map((slot) => `<img src="${layerUrl(slot, sel[slot])}" alt="" draggable="false">`).join('');
	}

	function figure(code) {
		const sel = typeof code === 'object' ? code : decode(code);
		return `<span class="ssbq-fig" role="img" aria-label="Karakter">${layers(sel)}</span>`;
	}

	// head and shoulders in a circle; the circle colour follows the top
	function badge(code, size) {
		const sel = decode(code);
		const px = size ? `width:${size}px;height:${size}px;` : '';
		return `<span class="ssbq-badge" style="${px}--bg:${TOPS[sel.top].bg}" role="img" aria-label="Karakter"><span class="ssbq-fig">${layers(sel)}</span></span>`;
	}

	// one piece as an icon, for the editor's grid
	function part(code, slot) {
		const sel = decode(code);
		if (slot === 'skin') return `<span class="ssbq-swatch" style="background:${SKIN[sel.skin].c}"></span>`;
		return `<img class="ssbq-part" src="${asset(`av/icon_${FILE[slot]}_${sel[slot]}.webp`)}" alt="" draggable="false">`;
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
		asset,
		is: (code) => /^q:[0-9a-z]{5}$/.test(String(code || '')),
	};
})();
