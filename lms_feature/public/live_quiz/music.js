/* Cheerful looping background music for the SSB Live Quiz, made in the
 * browser with Web Audio (no audio files). Two loops: "lobby" (bouncy) and
 * "game" (faster), plus a short fanfare for the champions.
 *
 *   SSBMusic.play('lobby' | 'game')   SSBMusic.stop()   SSBMusic.fanfare()
 *   SSBMusic.drumroll(sec)   SSBMusic.hit(place)   SSBMusic.blip(up)   short effects
 *   SSBMusic.button(el, storeKey, defaultOn)   binds a mute toggle
 *
 * Browsers only allow sound after the person taps the page, so the music
 * starts at the first tap when it is switched on.
 */
(function () {
	let ctx = null;
	let master = null;
	let want = null; // the loop asked for
	let playing = null; // the loop that is running
	let timer = null;
	let step = 0;
	let nextAt = 0;
	let muted = false;
	let volume = 0.16;
	const buttons = [];

	// C major: I – V – vi – IV, four bars of sixteen steps
	const CHORDS = [
		[48, 52, 55], // C
		[43, 47, 50], // G
		[45, 48, 52], // Am
		[41, 45, 48], // F
	];
	// melody in scale steps above middle C per sixteenth; null rests
	const MELODY = {
		lobby: [
			[0, null, 4, null, 7, null, 4, null, 9, null, 7, null, 4, null, 2, null],
			[2, null, 7, null, 11, null, 7, null, 9, null, 7, null, 5, null, 2, null],
			[0, null, 4, null, 9, null, 12, null, 11, null, 9, null, 7, null, 4, null],
			[5, null, 9, null, 12, null, 9, null, 7, null, 5, 4, 2, null, null, null],
		],
		game: [
			[12, 7, 12, 14, 16, null, 14, 12, 11, null, 12, null, 7, null, 4, null],
			[11, 7, 11, 12, 14, null, 12, 11, 9, null, 11, null, 7, null, 2, null],
			[9, 4, 9, 11, 12, null, 11, 9, 7, null, 9, null, 12, null, 16, null],
			[9, 5, 9, 12, 14, null, 12, 9, 7, 9, 11, 12, 14, null, null, null],
		],
	};
	const TEMPO = { lobby: 112, game: 134 };
	const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

	function ensure() {
		if (ctx) return true;
		const AC = window.AudioContext || window.webkitAudioContext;
		if (!AC) return false;
		ctx = new AC();
		master = ctx.createGain();
		master.gain.value = muted ? 0 : volume;
		const comp = ctx.createDynamicsCompressor();
		master.connect(comp).connect(ctx.destination);
		return true;
	}

	function note(freq, at, len, type, gain, cutoff) {
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.type = type;
		o.frequency.value = freq;
		g.gain.setValueAtTime(0.0001, at);
		g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
		g.gain.exponentialRampToValueAtTime(0.0001, at + len);
		let node = o;
		if (cutoff) {
			const f = ctx.createBiquadFilter();
			f.type = 'lowpass';
			f.frequency.value = cutoff;
			node = o.connect(f);
		}
		node.connect(g).connect(master);
		o.start(at);
		o.stop(at + len + 0.02);
	}

	let noise = null;
	function hat(at, gain) {
		if (!noise) {
			noise = ctx.createBuffer(1, ctx.sampleRate * 0.1, ctx.sampleRate);
			const d = noise.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		}
		const s = ctx.createBufferSource();
		s.buffer = noise;
		const f = ctx.createBiquadFilter();
		f.type = 'highpass';
		f.frequency.value = 7000;
		const g = ctx.createGain();
		g.gain.setValueAtTime(gain, at);
		g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
		s.connect(f).connect(g).connect(master);
		s.start(at);
		s.stop(at + 0.06);
	}

	function kick(at) {
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.frequency.setValueAtTime(140, at);
		o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
		g.gain.setValueAtTime(0.7, at);
		g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
		o.connect(g).connect(master);
		o.start(at);
		o.stop(at + 0.18);
	}

	const SCALE = [0, 2, 4, 5, 7, 9, 11];
	const degree = (n) => 60 + Math.floor(n / 7) * 12 + SCALE[((n % 7) + 7) % 7];

	function schedule() {
		const kind = playing;
		const sixteenth = 60 / TEMPO[kind] / 4;
		while (nextAt < ctx.currentTime + 0.12) {
			const bar = Math.floor(step / 16) % 4;
			const s = step % 16;
			const chord = CHORDS[bar];
			if (s % 4 === 0) kick(nextAt);
			if (s % 2 === 1) hat(nextAt, kind === 'game' ? 0.09 : 0.06);
			if (s % 4 === 0 || (kind === 'game' && s % 4 === 2))
				note(midi(chord[0] - 12), nextAt, sixteenth * 1.8, 'triangle', 0.34);
			if (s % 4 === 2)
				chord.forEach((n) => note(midi(n + 12), nextAt, sixteenth * 1.2, 'square', 0.05, 1800));
			const m = MELODY[kind][bar][s];
			if (m !== null && m !== undefined) note(midi(degree(m)), nextAt, sixteenth * 1.6, kind === 'game' ? 'square' : 'triangle', kind === 'game' ? 0.07 : 0.12, 3200);
			nextAt += sixteenth;
			step++;
		}
	}

	function run() {
		if (!want || muted || !ensure() || ctx.state !== 'running') return;
		if (playing === want && timer) return;
		playing = want;
		step = 0;
		nextAt = ctx.currentTime + 0.05;
		clearInterval(timer);
		timer = setInterval(schedule, 25);
		schedule();
	}

	function halt() {
		clearInterval(timer);
		timer = null;
		playing = null;
	}

	function play(kind) {
		want = MELODY[kind] ? kind : 'lobby';
		run();
	}

	function stop() {
		want = null;
		halt();
	}

	function fanfare() {
		if (muted || !ensure() || ctx.state !== 'running') return;
		const t = ctx.currentTime + 0.05;
		[60, 64, 67, 72, 67, 72, 76].forEach((n, i) => note(midi(n), t + i * 0.13, i === 6 ? 0.9 : 0.2, 'square', 0.1, 3500));
		[48, 55, 60].forEach((n) => note(midi(n), t + 0.78, 1.0, 'triangle', 0.2));
	}

	// a snare roll that grows louder, for "and the champion is…"
	function drumroll(sec) {
		if (muted || !ensure() || ctx.state !== 'running') return;
		hat(ctx.currentTime, 0); // makes the noise buffer
		const t0 = ctx.currentTime + 0.05;
		for (let t = 0; t < sec; t += 0.045) {
			const s = ctx.createBufferSource();
			s.buffer = noise;
			const f = ctx.createBiquadFilter();
			f.type = 'bandpass';
			f.frequency.value = 1900;
			f.Q.value = 0.8;
			const g = ctx.createGain();
			const level = 0.12 + 0.5 * (t / sec);
			g.gain.setValueAtTime(level, t0 + t);
			g.gain.exponentialRampToValueAtTime(0.0001, t0 + t + 0.04);
			s.connect(f).connect(g).connect(master);
			s.start(t0 + t);
			s.stop(t0 + t + 0.05);
		}
	}

	// a short bright chord when a place on the podium is revealed (3, 2, 1)
	function hit(place) {
		if (muted || !ensure() || ctx.state !== 'running') return;
		const t = ctx.currentTime + 0.02;
		const root = place === 1 ? 60 : place === 2 ? 57 : 55;
		kick(t);
		[0, 4, 7, 12].forEach((n) => note(midi(root + n), t, 0.45, 'square', 0.06, 3000));
		note(midi(root - 12), t, 0.5, 'triangle', 0.25);
	}

	// a tiny rising blip, for a player arriving or finishing
	function blip(up) {
		if (muted || !ensure() || ctx.state !== 'running') return;
		const t = ctx.currentTime + 0.01;
		note(midi(up ? 76 : 72), t, 0.09, 'triangle', 0.12);
		note(midi(up ? 83 : 79), t + 0.07, 0.14, 'triangle', 0.12);
	}

	function setMuted(on) {
		muted = on;
		if (ctx) master.gain.setTargetAtTime(on ? 0 : volume, ctx.currentTime, 0.05);
		if (on) halt();
		else run();
		buttons.forEach(draw);
	}

	function draw(el) {
		el.textContent = muted ? '🔇' : '🎵';
		el.title = muted ? 'Nyalakan musik' : 'Matikan musik';
		el.setAttribute('aria-label', el.title);
		el.setAttribute('aria-pressed', String(!muted));
	}

	let chosen = false; // the person picked on/off themselves (remembered)

	/** Bind a toggle button; the choice is remembered under storeKey. */
	function button(el, storeKey, defaultOn) {
		let on = defaultOn;
		try {
			const saved = localStorage.getItem(storeKey);
			if (saved) {
				on = saved === 'on';
				chosen = true;
			}
		} catch (e) {
			/* private mode */
		}
		muted = !on;
		buttons.push(el);
		draw(el);
		el.addEventListener('click', (e) => {
			e.stopPropagation();
			unlock();
			setMuted(!muted);
			chosen = true;
			try {
				localStorage.setItem(storeKey, muted ? 'off' : 'on');
			} catch (err) {
				/* private mode */
			}
		});
	}

	function unlock() {
		if (!ensure()) return;
		if (ctx.state !== 'running') ctx.resume().then(run);
		else run();
	}
	['pointerdown', 'keydown', 'touchend'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true }));

	window.SSBMusic = {
		play,
		stop,
		fanfare,
		drumroll,
		hit,
		blip,
		button,
		/** A default that follows the game (e.g. on for self-paced play) unless the person chose. */
		prefer(on) {
			if (!chosen && muted === on) setMuted(!on);
		},
		setVolume(v) {
			volume = v;
			if (ctx && !muted) master.gain.value = v;
		},
		get muted() {
			return muted;
		},
	};
})();
