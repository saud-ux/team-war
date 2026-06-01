# 🎮 حرب الفرق (Team War)

A real-time multiplayer web party game built with Node.js, Express, and Socket.IO.

## Overview

**Team War** is an interactive quiz game where players join teams, answer multiple-choice questions, and compete to be the last team standing. The host controls the game from a big screen while players use their phones to join and answer questions.

### Key Features

- **Real-time Multiplayer**: Socket.IO for instant communication
- **Team-based Gameplay**: Automatic team splitting with balanced distribution
- **Smart Elimination**: Advanced ranking algorithm to determine which team loses a player
- **Arabic-First Design**: Full RTL support with Arabic UI
- **Question Bank**: 30+ starter questions with category and difficulty filters
- **Custom Questions**: Host can create custom questions on the fly
- **Responsive Design**: Works on all devices (phones, tablets, desktops)
- **Reconnection Support**: Grace period for dropped players to reconnect

## Game Rules

1. Host creates a room and players join by room code
2. Host splits players into 2-3 balanced teams
3. For each question:
   - Players answer on their phones within the timer
   - Each team's majority answer is determined
   - Teams with wrong majority answers are ranked by:
     - Fewest correct individual answers
     - Lower correct ratio
     - Slower average answer time
     - Random tiebreaker
4. **Only ONE player from the WORST failing team is eliminated per round**
5. If all teams answer correctly, no one is eliminated
6. Game ends when only one team remains (winner) or all teams are eliminated (draw)

## Tech Stack

- **Server**: Node.js + Express
- **Real-time**: Socket.IO
- **Client**: Vanilla HTML/CSS/JavaScript (no framework)
- **State**: In-memory (can be adapted to Redis/Database)

## Project Structure

```
team-war/
├── server/
│   ├── index.js              # Express + Socket.IO server
│   ├── gameEngine.js         # Core game logic (unit-testable)
│   ├── rooms.js              # Room management
│   ├── questions.json        # Question bank
│   └── tests/                # Unit tests
├── public/
│   ├── host.html             # Host screen
│   ├── host/
│   │   ├── host.js
│   │   └── host.css
│   ├── player.html           # Player screen
│   ├── player/
│   │   ├── player.js
│   │   └── player.css
│   └── shared/
│       ├── strings.js        # Arabic strings
│       ├── socketClient.js   # Socket.IO wrapper
│       └── styles.css        # Shared styles
├── package.json
└── README.md
```

## Installation

### Prerequisites

- Node.js 14+
- npm

### Setup

```bash
# Install dependencies
npm install

# Start the server
npm start

# Server runs on http://localhost:3000
```

## Usage

### For Hosts

1. Open `http://localhost:3000/host.html` on a big screen/projector
2. Click "إنشاء غرفة" (Create Room)
3. Share the room code with players
4. Wait for players to join
5. Click "قسّم الفرق" (Split Teams) to divide players
6. Select questions from the bank or create custom ones
7. Monitor the game and reveal answers

### For Players

1. Open `http://localhost:3000/player.html` on a phone
2. Enter the room code and your name
3. Wait for the host to start the game
4. Answer questions by tapping the buttons
5. Watch the results and compete!

## API Endpoints

### HTTP Routes

- `GET /healthz` - Health check
- `GET /api/questions` - Get questions (with optional filters)
- `GET /api/questions/random` - Get a random question
- `GET /api/categories` - Get all question categories

### Socket.IO Events

#### Host Events (Client → Server)

- `host:createRoom` - Create a new room
- `host:splitTeams` - Split players into teams
- `host:startQuestion` - Start a question
- `host:revealNow` - Force reveal the answer
- `host:nextRound` - Move to next round
- `host:rematch` - Start a rematch

#### Player Events (Client → Server)

- `player:joinRoom` - Join a room
- `player:answer` - Submit an answer
- `player:reconnect` - Reconnect after disconnect

#### Broadcast Events (Server → Clients)

- `room:state` - Full room state snapshot
- `question:started` - Question started
- `answer:progress` - Live answer progress
- `round:reveal` - Reveal round results
- `game:over` - Game ended
- `game:rematch` - Rematch started

## Question Bank

### Format

```json
{
  "id": "q1",
  "category": "جغرافيا",
  "difficulty": "سهل",
  "text": "ما عاصمة فرنسا؟",
  "options": ["باريس", "لندن", "برلين", "روما"],
  "correctIndex": 0
}
```

### Adding Questions

1. Edit `server/questions.json`
2. Add new question objects following the schema
3. Ensure `correctIndex` is set (0-3)
4. Restart the server

### Supported Categories

- عام (General)
- جغرافيا (Geography)
- رياضة (Sports)
- دين (Religion)
- تاريخ (History)
- علوم (Science)
- ترفيه/ألغاز (Entertainment/Puzzles)

### Difficulty Levels

- سهل (Easy)
- متوسط (Medium)
- صعب (Hard)

## Deployment

### Keep-Alive for Free Tier

To prevent cold starts on free hosting (Render, Railway), set up a cron job:

```bash
# Use cron-job.org or similar service
# Schedule: Every 10 minutes
# URL: https://your-app.onrender.com/healthz
```

### Environment Variables

```bash
PORT=3000  # Server port (default: 3000)
```

### Render Deployment

1. Push code to GitHub
2. Create new Web Service on Render
3. Connect GitHub repository
4. Set build command: `npm install`
5. Set start command: `npm start`
6. Add environment variable: `PORT=3000`
7. Deploy!

### Railway Deployment

1. Push code to GitHub
2. Create new project on Railway
3. Connect GitHub repository
4. Railway auto-detects Node.js
5. Deploy!

## Game Logic Details

### Round Resolution Algorithm

1. **Tally answers** from active players on each team
2. **Calculate majority** for each team (strict majority required)
3. **Mark failures** - teams without strict majority or with wrong answer
4. **Rank failing teams** using multi-level tiebreaker
5. **Eliminate one player** from worst failing team
6. **Check win condition** - one team left wins, zero teams = draw

### Tiebreaker Order

1. Fewest correct individual answers
2. Lower correct ratio (correct ÷ answered)
3. Slower average answer time
4. Random

### Edge Cases Handled

- ✓ No players answered → team is wrong
- ✓ Tie in answers → team is wrong
- ✓ All teams correct → no elimination
- ✓ Player disconnects → grace period (30s) to reconnect
- ✓ Player eliminated → becomes spectator
- ✓ Team hits 0 players → team eliminated
- ✓ All teams eliminated → draw (safety guard)

## Testing

```bash
npm test
```

Unit tests for `gameEngine.js` cover:
- Majority calculation with ties
- Worst team ranking with all tiebreakers
- Win/draw conditions
- Edge cases

## Performance Considerations

- **In-memory state**: Suitable for ~50-100 concurrent players
- **Scalability**: Can be adapted to Redis for horizontal scaling
- **Room cleanup**: Idle rooms removed after 30 minutes
- **Disconnect grace period**: 30 seconds

## Future Enhancements

- [ ] Persistent database (MongoDB/PostgreSQL)
- [ ] Redis for multi-server scaling
- [ ] Admin dashboard
- [ ] Question difficulty balancing
- [ ] Player statistics tracking
- [ ] Leaderboards
- [ ] Mobile app (React Native)
- [ ] Voice/video support
- [ ] Custom themes

## Troubleshooting

### Players can't connect

- Check room code is correct
- Verify server is running
- Check firewall/network settings
- Ensure Socket.IO is not blocked

### Questions not loading

- Verify `questions.json` exists in `server/`
- Check JSON syntax is valid
- Ensure all questions have `correctIndex`

### Timer not syncing

- Server time is the source of truth
- Client timers are calculated from `serverTime`
- Check system clocks are synchronized

## License

ISC

## Author

Built with ❤️ for Team War

---

**Version**: 1.0.0  
**Last Updated**: June 2026
