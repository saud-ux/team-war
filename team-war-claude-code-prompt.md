# Claude Code Prompt — “حرب الفرق” (Team War)

> Paste this whole file into Claude Code as the task brief. It is the source of truth for the build.

-----

## 0. Decisions I made for you — override any line before building

These were ambiguous in the spec. I picked sensible defaults. **If you disagree, edit the line and tell Claude Code.**

1. **Losing rule (CORE — Model B):** Each question has one correct option. A team’s answer = the option chosen by the **majority** of its active players. **Only ONE team loses a player per round: the single WORST team among the teams whose majority was wrong.** “Worst” = fewest correct individual answers (tiebreak: lower correct ratio → slower total answer time → random). At most one elimination per round.
1. **Within-team tie (no clear majority):** team is treated as **WRONG**. *(Alternative: pick randomly among tied options.)*
1. **All teams’ majority correct in a round:** **no elimination**, move to next question (don’t punish a clean round).
1. **Only some teams wrong:** still only the single worst of those wrong teams loses one player.
1. **Players who didn’t answer in time:** ignored for the majority count (do NOT count as wrong).
1. **Eliminated players:** become spectators (still see the host screen, can’t answer).
1. **Join flow:** Jackbox-style — host opens a room, gets a **room code**; players join by code + display name. No accounts.
1. **Screens:** Host = separate big screen (TV/projector/stream). Players = phones.
1. **UI language:** Arabic, **RTL**. Code, comments, and this prompt = English.
1. **Timer:** per-question countdown, host-configurable, default **20s**.

-----

## 0.5 Model checkpoints — PAUSE before the hard parts

This project is built mostly on **Claude Sonnet**. Two modules are correctness-critical and worth doing on **Claude Opus**. You (the model) **cannot switch models yourself** — so at each checkpoint below you MUST:

1. **STOP** before writing any code for that module.
1. Output a short heads-up: `⏸️ CHECKPOINT — next up: <module>. This is logic-heavy/edge-case-prone. Switch to Opus now (/model), then tell me to continue.`
1. **Wait** for the user to confirm. Do not start the module until they reply.
1. After the module is done and tested, say: `✅ <module> done — you can switch back to Sonnet (/model) before continuing.`

**Checkpoint modules (do these on Opus):**

- **CP1 — `gameEngine.js`:** the full round-resolution logic in §5 — majority calc, tie = wrong, worst-failing-team ranking + all tiebreaks, all-correct → no elimination, team-to-0 elimination, win/draw checks. Include unit tests here. This is the heart of the game; subtle bugs here ruin it.
- **CP2 — reconnection, disconnect grace periods, and real-time timer/event sync** (§7 event contract timing + §10): socketId rebinding, server-time-driven timers, players dropping mid-round. Race-condition territory.

Everything else — server scaffold, lobby, host/player UI, question-bank loader, custom-question form, styling, deployment — stays on **Sonnet**, no pausing.

-----

## 1. Goal

Build a real-time, multiplayer web party game called **حرب الفرق (Team War)**. Players join a room on their phones, the host runs the game from a big screen. The host splits players into 2–3 random teams, asks multiple-choice questions, and teams that answer wrong (by majority) lose players one at a time until **one team remains and wins.**

This is a **standalone project**. Build it clean and well-structured so it can later be folded into a larger quiz system.

**Expected scale:** in practice usually around 5–10 players (it has never gone above ~10), all in the same room. Host runs it on a PC / big screen; players use phones or tablets. **Don’t enforce a hard player cap** — just optimize the host layout and pacing for small groups of ~5–10 (teams of ~3–5). No need for percentage-based elimination — one player per failing team per round is the right pace here.

## 2. Tech stack (use exactly this)

- **Server:** Node.js + Express + **Socket.IO** (authoritative game server — ALL game logic lives here).
- **Client:** Vanilla HTML/CSS/JS (no framework). Two clients: `host.html` and `player.html`.
- **State:** In-memory on the server, keyed by room code. No database required for v1. Structure the room state so a DB/Redis adapter could be dropped in later.
- **Deploy target:** Render or Railway (single Node service). Add a `/healthz` route and document a keep-alive ping (e.g. cron-job.org hitting `/healthz` every ~10 min) to avoid free-tier cold starts. Note this in the README.

## 3. Roles & screens

### Host screen (`host.html`) — the big display

- Create room → show **room code** + join URL/QR.
- Lobby: live list of joined players with count.
- Button: **“قسّم الفرق”** with a 2 / 3 team selector. Calls server to randomly split players into balanced teams (sizes differ by ≤1).
- Question control: pick from question bank (searchable, filter by difficulty) **or** write a custom question (text + 4 options + mark the correct one). Start question → starts the timer.
- During a question: show the question, the 4 options, a live countdown, and **per-team answer progress** (e.g. “فريق ١: 3/5 أجابوا”) **without revealing who picked what**.
- Reveal screen: correct answer, each team’s majority pick, which teams failed, and an **elimination animation** naming the random player removed from each failing team.
- Persistent panel: all teams, each player’s **status** (answered / not answered / eliminated), team active-player counts, teams that are out.
- Game over: winner team screen + **“إعادة”** (rematch, keep same players) and **“غرفة جديدة”**.

### Player screen (`player.html`) — phone

- Join by room code + name. Name validation (non-empty, max ~16 chars, dedupe within room).
- Lobby: “في انتظار الهوست…” + your name + (after split) your team name/color.
- Question: show 4 large tappable buttons. Player picks one; can change until the timer ends (no separate lock step). Show “تم الإرسال”.
- After reveal: show whether your team passed/failed and if you were eliminated. Eliminated → spectator view (“خرجت من اللعبة” + keep watching).
- Clear, thumb-friendly, RTL, high-contrast.

## 4. Game state machine (server-authoritative)

```
LOBBY ──(host splits teams)──► TEAMS_SET ──(host starts question)──► QUESTION_ACTIVE
QUESTION_ACTIVE ──(timer ends OR host reveals OR all answered)──► RESOLVING
RESOLVING ──► REVEAL ──(host: next)──► (back to TEAMS_SET if ≥2 teams alive)
REVEAL ──(one team left)──► GAME_OVER
```

Host can also re-split teams while in TEAMS_SET before the first question.

## 5. Round resolution algorithm (implement precisely)

On `RESOLVING`:

1. For each **alive** team, tally answers from its **active players who answered**.
1. Team answer = option with the strict majority. No strict majority (tie) OR zero answers → team answer = **WRONG** marker.
1. A team **fails** if its team answer ≠ the correct option.
1. **Eliminate from at most ONE team this round (Model B):**
- If **no team fails** (every alive team’s majority is correct) → **no elimination**; go to REVEAL.
- Otherwise, among the **failing teams only**, select the single **worst** team and remove **one random active player** from it (status → `eliminated`). Ranking for “worst”:
   1. Fewest correct individual answers (count of active players who picked the correct option).
   1. Tiebreak → lower correct ratio (correct ÷ answered).
   1. Tiebreak → slower total/average answer time (use recorded answer timestamps).
   1. Tiebreak → random.
- **At most one player is eliminated per round, total.**
1. If a team’s active count hits **0** → mark team `eliminated`.
1. **Win check:** exactly one team has active players → that team wins → `GAME_OVER`.
1. **Draw edge case:** because only one team loses a player per round, a simultaneous double-wipeout is essentially impossible — but keep a safety guard: if after resolution **zero** teams have active players, declare a **draw** and offer rematch. Never crash.
1. Broadcast a full reveal payload: correct option, per-team majority pick, the eliminated team + player name (or “no elimination”), per-team correct counts, updated standings.

## 6. Data model (server, per room)

```js
Room {
  code,                // e.g. "4F7K"
  hostSocketId, hostToken,
  state,               // LOBBY | TEAMS_SET | QUESTION_ACTIVE | RESOLVING | REVEAL | GAME_OVER
  teamCount,           // 2 or 3
  players: {
    [playerId]: { id, name, socketId, teamId|null, status, connected }
    // status: active | eliminated
  },
  teams: {
    [teamId]: { id, name, color, status }   // status: alive | eliminated
  },
  currentQuestion: { id, text, options:[4], correctIndex, source, startedAt, durationMs } | null,
  answers: { [playerId]: { optionIndex, answeredAt } },  // reset each question; answeredAt used for worst-team tiebreak
  round,                                      // counter
}
```

Generate stable `playerId` server-side; keep `socketId` separate so reconnect can re-bind.

## 7. Socket.IO event contract (define and stick to these)

**Client → Server**

- `host:createRoom` → `{ roomCode, hostToken }`
- `host:splitTeams` `{ teamCount }`
- `host:startQuestion` `{ question }` (bank id OR full custom object with correctIndex + durationMs)
- `host:revealNow` (force-end timer early)
- `host:nextRound`
- `host:rematch`
- `player:joinRoom` `{ roomCode, name }` → `{ playerId, reconnectToken }`
- `player:answer` `{ optionIndex }`
- `player:reconnect` `{ roomCode, reconnectToken }`

**Server → Client (broadcast room-scoped)**

- `room:state` (full snapshot — clients render from this; make it the single source of truth)
- `room:playerJoined` / `room:playerLeft`
- `question:started` `{ text, options, durationMs, serverTime }` (NEVER send correctIndex to players before reveal)
- `answer:progress` `{ perTeam: { teamId: {answered, total} } }`
- `round:reveal` `{ correctIndex, perTeamPick, failedTeams, eliminatedPlayers, standings }`
- `game:over` `{ winnerTeamId | draw:true }`
- `error` `{ code, message }`

Rule: the host and players should be able to fully rebuild their UI from `room:state` alone. Use the granular events for animations/timing.

## 8. Question bank (must have categories AND a correct answer per question)

- Load from `questions.json`. Saud has an **existing Arabic bank (~300 questions across difficulty levels)** — design the loader to consume that. **Every question MUST have a defined correct answer (`correctIndex`)** — the losing mechanic depends on it; reject/skip any question without one.
- **Organize the bank into varied categories/sections** (أقسام متنوعة), e.g. `عام` (general), `جغرافيا`, `رياضة`, `دين`, `تاريخ`, `علوم`, `ترفيه/ألغاز`. Each question is tagged with one `category` + one `difficulty`.
- Schema:

```json
{
  "id": "q1",
  "category": "جغرافيا",
  "difficulty": "easy",
  "text": "ما عاصمة فرنسا؟",
  "options": ["باريس", "لندن", "برلين", "روما"],
  "correctIndex": 0
}
```

- Ship a **starter bank** of ~30–40 Arabic questions spread across the categories above so the game is playable out of the box, and document how to swap in Saud’s full 300-question file (just match the schema — add `category` + `correctIndex` to each).
- Host UI: pick by **category** and/or **difficulty**, search by text, “random question” button, plus a custom-question form (text + 4 options + radio to mark the correct one + optional per-question timer + category dropdown).
- Validate custom questions server-side (exactly 4 non-empty options, exactly one `correctIndex`, a category).

## 9. UI/UX requirements

- Full **RTL Arabic**. Arabic strings throughout; keep them in one `strings.js`/`strings.json` for easy editing.
- Team colors distinct and accessible. Team names in Arabic (e.g. الفريق الأحمر / الأزرق / الأخضر).
- Big-screen host layout readable from across a room / on stream.
- Animations: team-split shuffle, answer-progress fill, reveal of correct answer, elimination (“خرج: <اسم>”).
- Mobile-first player screen, large tap targets.
- Timer driven by `serverTime` + `durationMs` so all clients stay in sync; don’t trust client clocks for resolution.

## 10. Reconnection & disconnect handling

- **Player disconnect in LOBBY:** remove from room.
- **Player disconnect mid-game:** mark `connected=false`, keep their team slot, give a grace period (~30s) to reconnect via `reconnectToken`. Disconnected players are NOT counted toward majority while gone. If grace expires, treat as eliminated → spectator.
- **Host disconnect:** pause the room; allow host reconnect via `hostToken`. Don’t destroy room state immediately.
- Clean up empty rooms after an idle timeout.

## 11. Validation & edge cases (must handle, don’t crash)

- Splitting with fewer players than teams (e.g. 2 players, 3 teams) → block with a clear Arabic error.
- Starting a question before teams are split → block.
- Duplicate names → auto-suffix or reject with message.
- Player answering after timer / when eliminated / when not on a team → ignore.
- All players in a team disconnected → team can hit 0 and be eliminated.
- Simultaneous last-two wipeout → draw (see §5.8).
- Reject malformed custom questions.

## 12. Project structure

```
team-war/
  server/
    index.js            // express + socket.io bootstrap, /healthz
    gameEngine.js       // pure room/round logic (unit-testable, no socket deps)
    rooms.js            // room registry + lifecycle
    questions.json
  public/
    host.html  host.js  host.css
    player.html player.js player.css
    shared/ strings.js  socketClient.js  styles.css
  README.md             // run + deploy + keep-alive instructions
  package.json
```

Keep `gameEngine.js` free of Socket.IO so the round logic can be unit-tested directly.

## 13. Definition of done (acceptance criteria)

- [ ] Host creates a room; players join by code on phones; lobby updates live.
- [ ] Host splits into 2 or 3 balanced random teams.
- [ ] Host asks a bank or custom question; players answer on phones within the timer.
- [ ] Server computes each team’s majority answer correctly, including tie = wrong and no-answer handling.
- [ ] Exactly one team loses one random player per round — the worst failing team by correct-answer count (with the documented tiebreaks); an all-correct round eliminates no one.
- [ ] Teams hitting 0 players are eliminated; game ends with a single winning team (or a draw via the safety guard).
- [ ] Host screen always shows every team, player statuses, and counts.
- [ ] Reconnect works for a dropped player within the grace window; host reconnect restores the room.
- [ ] Rematch and new-room both work.
- [ ] Runs locally with `npm install && npm start`; deploys to Render/Railway with documented keep-alive.

## 14. Build order (suggested)

1. Server skeleton + room create/join + lobby broadcast. *(Sonnet)*
1. **⏸️ CP1 — pause for Opus:** `gameEngine.js` with team split + round resolution + unit tests for §5 (worst-failing-team ranking, tiebreaks, all-correct, draw guard).
1. Wire host start-question / answer / reveal events. *(Sonnet)*
1. Host screen UI (lobby → teams → question → reveal → game over). *(Sonnet)*
1. Player screen UI + answering. *(Sonnet)*
1. **⏸️ CP2 — pause for Opus:** Reconnection, disconnect grace periods, real-time timer/event sync, validation, edge cases.
1. Question bank loader + custom-question form. *(Sonnet)*
1. Polish: animations, RTL, strings file, README + deploy. *(Sonnet)*

Ask me before inventing any rule not covered here. When a §0 decision conflicts with anything below, **§0 wins.**