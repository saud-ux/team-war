/**
 * server/index.js - Express + Socket.IO server for Team War
 */

const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const GameEngine = require('./gameEngine');
const roomManager = require('./rooms');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.json());

// Load questions
let questions = [];
try {
  const questionsPath = path.join(__dirname, 'questions.json');
  questions = JSON.parse(fs.readFileSync(questionsPath, 'utf8'));
} catch (error) {
  console.error('Error loading questions:', error);
  questions = [];
}

// ============================================
// HTTP Routes
// ============================================

app.get('/healthz', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.get('/api/questions', (req, res) => {
  const { category, difficulty } = req.query;
  let filtered = questions;

  if (category) {
    filtered = filtered.filter(q => q.category === category);
  }
  if (difficulty) {
    filtered = filtered.filter(q => q.difficulty === difficulty);
  }

  res.json(filtered);
});

app.get('/api/questions/random', (req, res) => {
  if (questions.length === 0) {
    return res.status(404).json({ error: 'لا توجد أسئلة' });
  }
  const random = questions[Math.floor(Math.random() * questions.length)];
  res.json(random);
});

app.get('/api/categories', (req, res) => {
  const categories = [...new Set(questions.map(q => q.category))];
  res.json(categories);
});

// ============================================
// Socket.IO Events
// ============================================

io.on('connection', (socket) => {
  console.log(`[Socket] Client connected: ${socket.id}`);

  // -------- HOST EVENTS --------

  socket.on('host:createRoom', (data, callback) => {
    try {
      const { roomCode, hostToken } = roomManager.createRoom(socket.id);
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.hostToken = hostToken;
      socket.data.isHost = true;

      console.log(`[Host] Created room: ${roomCode}`);

      callback({
        success: true,
        roomCode,
        hostToken,
      });

      // Broadcast room state
      const room = roomManager.getRoom(roomCode);
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));
    } catch (error) {
      console.error('Error creating room:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('host:splitTeams', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      const room = roomManager.getRoom(roomCode);

      if (!room) {
        return callback({ success: false, error: 'الغرفة غير موجودة' });
      }

      const result = roomManager.splitTeams(roomCode, data.teamCount);

      if (result.error) {
        return callback({ success: false, error: result.error });
      }

      callback({ success: true });

      // Broadcast updated state
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));
      io.to(roomCode).emit('teams:split', {
        teams: room.teams,
        players: room.players,
      });
    } catch (error) {
      console.error('Error splitting teams:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('host:startQuestion', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      const room = roomManager.getRoom(roomCode);

      if (!room) {
        return callback({ success: false, error: 'الغرفة غير موجودة' });
      }

      let question = data.question;

      // If it's a bank question ID, find it
      if (typeof question === 'string') {
        question = questions.find(q => q.id === question);
        if (!question) {
          return callback({ success: false, error: 'السؤال غير موجود' });
        }
      } else {
        // Custom question - validate
        const validation = GameEngine.validateQuestion(question);
        if (!validation.valid) {
          return callback({ success: false, error: validation.errors.join(', ') });
        }
      }

      const durationMs = data.durationMs || 20000;
      roomManager.startQuestion(roomCode, question, durationMs);

      callback({ success: true });

      // Broadcast to all clients
      io.to(roomCode).emit('question:started', {
        text: question.text,
        options: question.options,
        durationMs,
        serverTime: Date.now(),
      });

      console.log(`[Host] Started question in room ${roomCode}`);
    } catch (error) {
      console.error('Error starting question:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('host:revealNow', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      const room = roomManager.getRoom(roomCode);

      if (!room) {
        return callback({ success: false, error: 'الغرفة غير موجودة' });
      }

      const result = roomManager.resolveRound(roomCode);

      callback({ success: true });

      // Broadcast reveal
      io.to(roomCode).emit('round:reveal', {
        correctIndex: result.correctIndex,
        perTeamPick: result.perTeamPick,
        perTeamCorrect: result.perTeamCorrect,
        failedTeams: result.failedTeams,
        eliminatedPlayers: result.eliminatedPlayers,
        noElimination: result.noElimination,
        winnerTeamId: result.winnerTeamId,
        draw: result.draw,
        teams: room.teams,
        players: room.players,
      });

      console.log(`[Host] Revealed round in room ${roomCode}`);
    } catch (error) {
      console.error('Error revealing:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('host:nextRound', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      roomManager.nextRound(roomCode);

      callback({ success: true });

      // Broadcast new state
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));

      console.log(`[Host] Next round in room ${roomCode}`);
    } catch (error) {
      console.error('Error next round:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('host:rematch', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      roomManager.rematch(roomCode);

      callback({ success: true });

      // Broadcast new state
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));
      io.to(roomCode).emit('game:rematch');

      console.log(`[Host] Rematch in room ${roomCode}`);
    } catch (error) {
      console.error('Error rematch:', error);
      callback({ success: false, error: error.message });
    }
  });

  // -------- PLAYER EVENTS --------

  socket.on('player:joinRoom', (data, callback) => {
    try {
      const { roomCode, name } = data;
      const room = roomManager.getRoom(roomCode);

      if (!room) {
        return callback({ success: false, error: 'رمز الغرفة غير صحيح' });
      }

      if (!name || name.trim().length === 0 || name.length > 16) {
        return callback({ success: false, error: 'الاسم غير صحيح' });
      }

      const result = roomManager.addPlayer(roomCode, name, socket.id);

      if (result.error) {
        return callback({ success: false, error: result.error });
      }

      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.playerId = result.playerId;
      socket.data.reconnectToken = result.reconnectToken;

      callback({
        success: true,
        playerId: result.playerId,
        reconnectToken: result.reconnectToken,
      });

      // Broadcast updated state
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));
      io.to(roomCode).emit('room:playerJoined', {
        playerId: result.playerId,
        name,
      });

      console.log(`[Player] ${name} joined room ${roomCode}`);
    } catch (error) {
      console.error('Error joining room:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('player:answer', (data, callback) => {
    try {
      const roomCode = socket.data.roomCode;
      const playerId = socket.data.playerId;
      const { optionIndex } = data;

      if (!roomCode || !playerId) {
        return callback({ success: false, error: 'لم تنضم للعبة' });
      }

      const success = roomManager.submitAnswer(roomCode, playerId, optionIndex);

      if (!success) {
        return callback({ success: false, error: 'لا يمكن إرسال إجابة الآن' });
      }

      callback({ success: true });

      // Broadcast answer progress
      const room = roomManager.getRoom(roomCode);
      const perTeam = {};

      for (const [teamId, team] of Object.entries(room.teams)) {
        const teamPlayers = Object.values(room.players).filter(
          p => p.teamId === teamId && p.status === 'active'
        );
        const answered = teamPlayers.filter(p => room.answers[p.id]).length;
        perTeam[teamId] = {
          answered,
          total: teamPlayers.length,
        };
      }

      io.to(roomCode).emit('answer:progress', { perTeam });

      console.log(`[Player] ${playerId} answered in room ${roomCode}`);
    } catch (error) {
      console.error('Error submitting answer:', error);
      callback({ success: false, error: error.message });
    }
  });

  socket.on('player:reconnect', (data, callback) => {
    try {
      const { roomCode, reconnectToken } = data;
      const room = roomManager.getRoom(roomCode);

      if (!room) {
        return callback({ success: false, error: 'الغرفة غير موجودة' });
      }

      // Find player by reconnect token
      const player = Object.values(room.players).find(
        p => p.reconnectToken === reconnectToken
      );

      if (!player) {
        return callback({ success: false, error: 'لم يتم العثور على اللاعب' });
      }

      roomManager.reconnectPlayer(roomCode, player.id, socket.id);
      socket.join(roomCode);
      socket.data.roomCode = roomCode;
      socket.data.playerId = player.id;
      socket.data.reconnectToken = reconnectToken;

      callback({ success: true });

      // Broadcast updated state
      io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));

      console.log(`[Player] ${player.name} reconnected to room ${roomCode}`);
    } catch (error) {
      console.error('Error reconnecting:', error);
      callback({ success: false, error: error.message });
    }
  });

  // -------- DISCONNECT --------

  socket.on('disconnect', () => {
    try {
      const roomCode = socket.data.roomCode;
      const playerId = socket.data.playerId;

      if (roomCode && playerId) {
        // Mark as disconnected (grace period)
        roomManager.markDisconnected(roomCode, playerId);

        // Broadcast updated state
        io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));

        console.log(`[Player] ${playerId} disconnected from room ${roomCode}`);

        // Grace period: 30 seconds to reconnect
        setTimeout(() => {
          const room = roomManager.getRoom(roomCode);
          if (room && room.players[playerId] && !room.players[playerId].connected) {
            // Still disconnected - remove player
            roomManager.removePlayer(roomCode, playerId);
            io.to(roomCode).emit('room:state', roomManager.getRoomState(roomCode));
            console.log(`[Player] ${playerId} removed from room ${roomCode} after grace period`);
          }
        }, 30000);
      }
    } catch (error) {
      console.error('Error handling disconnect:', error);
    }
  });
});

// ============================================
// Server startup
// ============================================

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`🎮 Team War server running on port ${PORT}`);
  console.log(`📝 Questions loaded: ${questions.length}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});
