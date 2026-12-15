# LMS Feature (SSb Hj. Hesti)

Add-ons for the SSB fork of Frappe Learning (`lms-barmu`, branch `ssb-main`).
Requires the `lms` app. Frappe 15.

## Live Quiz

A Kahoot-style live quiz.

- **Build a quiz.** Staff (Moderator, Course Creator, System Manager) open
  **Live Quiz** in the LMS sidebar (`/lms/live-quiz`, needs the lms-barmu fork)
  or `/app/live-quiz` in the desk. Question types: single choice, true/false,
  multiple answers, short answer (typos forgiven), ordering and poll. Each has
  a time limit and standard, double or no points. A Course Creator can host only
  their own quizzes.
- **Results.** Every session keeps its ranking and per-question stats, viewable
  in the LMS and downloadable as Excel.
- **Start.** On the quiz, press **Start live session**. The host screen opens at
  `/quiz/host` with a 6-digit PIN and a QR code. Put it on the projector.
- **Join.** Players open `/play` on a phone (or scan the QR), type the PIN, pick
  one of 12 characters (Soto, Sate, Tempe, Kerupuk, Jeruk, Es Teh, Cabai, Telur,
  Perkedel, Bawang, Anak Ayam, Kopi) and a nickname. They can change character
  while waiting in the lobby. Guests need no account. A signed-in user plays the
  same way; their name is filled in and their results are linked to their user.
- **Run it.** The host decides every step: *Mulai kuis* → question with a
  countdown → *Tampilkan jawaban* (the right answer, how many chose each answer
  and who) → *Papan peringkat* → *Soal berikutnya* → … → podium.
- **Effects.** Countdown ring, answer tiles with shapes, a chart of who chose
  what (with their characters), streaks ("3x beruntun"), rank movement, a
  leaderboard, a podium with the winners' characters and confetti. At the end
  each player gets badges: Juara 1, Podium, Sempurna, Beruntun, Kilat, Aktif.
- **Scoring.** A right answer earns between half and all of the question's
  points, more for a faster answer. A wrong or missing answer earns 0. Points
  are worked out on the server.
- **Results** stay in the desk: *Live Quiz Session*, *Live Quiz Player* (score,
  correct answers, user if signed in) and *Live Quiz Answer* (every answer with
  its response time).

Question images must be **public** files, or guests will not see them.
The characters and effects are in `public/live_quiz/`, so run `bench build --app lms_feature` after installing or updating.

## Install on a bench

```bash
cd /workspace/frappe-bench            # or the server's bench folder
bench get-app https://github.com/baramuttaqien-alt/lms-feature.git --branch ssb-main
bench --site <site> install-app lms_feature
bench --site <site> migrate
bench build --app lms_feature
bench --site <site> clear-cache
```

Updating later: `cd apps/lms_feature && git pull`, then `migrate`, `build` and
`clear-cache` as above.
