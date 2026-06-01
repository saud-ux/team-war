/**
 * rooms.js - Room registry and lifecycle management
 */

const { v4: uuidv4 } = require('uuid');
const GameEngine = require('./gameEngine');

class RoomManager {
  constructor() {
    this.rooms = {};
    this.playerToRoom = {}; // Map playerId -> roomCode
    this.cleanupInterval = setInterval(() => this.cleanupEmptyRooms(), 60000); // Every minute
  }

  /**
   * Create a new room
   */
  createRoom(hostSocketId) {
    const roomCode = GameEngine.generateRoomCode();
    const hostToken = uuidv4();

    const room = {
      code: roomCode,
      hostSocketId,
      hostToken,
      state: 'LOBBY', // LOBBY | TEAMS_SET | QUESTION_ACTIVE | RESOLVING | REVEAL | GAME_OVER
      teamCount: 2,
      players: {},
      teams: {},
      currentQuestion: null,
      answers: {},
      round: 0,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };

    this.rooms[roomCode] = room;
    return { roomCode, hostToken };
  }

  /**
   * Get room by code
   */
  getRoom(roomCode) {
    return this.rooms[roomCode];
  }

  /**
   * Add player to room
   */
  addPlayer(roomCode, name, socketId) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    // Check for duplicate names
    const existingPlayer = Object.values(room.players).find(p => p.name === name);
    if (existingPlayer) {
      return { error: 'اسم مكرر' };
    }

    const playerId = uuidv4();
    const reconnectToken = uuidv4();

    room.players[playerId] = {
      id: playerId,
      name,
      socketId,
      teamId: null,
      status: 'active', // active | eliminated
      connected: true,
      reconnectToken,
      joinedAt: Date.now(),
    };

    this.playerToRoom[playerId] = roomCode;
    room.lastActivityAt = Date.now();

    return {
      playerId,
      reconnectToken,
    };
  }

  /**
   * Remove player from room
   */
  removePlayer(roomCode, playerId) {
    const room = this.getRoom(roomCode);
    if (!room || !room.players[playerId]) return false;

    delete room.players[playerId];
    delete this.playerToRoom[playerId];
    room.lastActivityAt = Date.now();

    return true;
  }

  /**
   * Mark player as disconnected (grace period)
   */
  markDisconnected(roomCode, playerId) {
    const room = this.getRoom(roomCode);
    if (!room || !room.players[playerId]) return false;

    room.players[playerId].connected = false;
    room.players[playerId].disconnectedAt = Date.now();
    room.lastActivityAt = Date.now();

    return true;
  }

  /**
   * Reconnect a player
   */
  reconnectPlayer(roomCode, playerId, socketId) {
    const room = this.getRoom(roomCode);
    if (!room || !room.players[playerId]) return false;

    room.players[playerId].socketId = socketId;
    room.players[playerId].connected = true;
    delete room.players[playerId].disconnectedAt;
    room.lastActivityAt = Date.now();

    return true;
  }

  /**
   * Split players into teams
   */
  splitTeams(roomCode, teamCount) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    const players = Object.values(room.players).filter(p => p.status === 'active');

    if (players.length < teamCount) {
      return { error: 'عدد لاعبين غير كافي' };
    }

    // Clear existing teams
    room.teams = {};
    for (const player of Object.values(room.players)) {
      player.teamId = null;
    }

    room.teamCount = teamCount;

    // Split players
    const teamNames = ['الفريق الأحمر', 'الفريق الأزرق', 'الفريق الأخضر'];
    const teamColors = ['#ef4444', '#3b82f6', '#10b981'];
    const teams = GameEngine.splitTeams(players, teamCount);

    for (let i = 0; i < teams.length; i++) {
      const teamId = `team_${i}`;
      room.teams[teamId] = {
        id: teamId,
        name: teamNames[i],
        color: teamColors[i],
        status: 'alive', // alive | eliminated
      };

      for (const player of teams[i]) {
        room.players[player.id].teamId = teamId;
      }
    }

    room.state = 'TEAMS_SET';
    room.lastActivityAt = Date.now();

    return { success: true };
  }

  /**
   * Start a question
   */
  startQuestion(roomCode, question, durationMs) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    room.currentQuestion = {
      ...question,
      startedAt: Date.now(),
      durationMs,
    };

    room.answers = {};
    room.state = 'QUESTION_ACTIVE';
    room.lastActivityAt = Date.now();

    return room.currentQuestion;
  }

  /**
   * Submit an answer
   */
  submitAnswer(roomCode, playerId, optionIndex) {
    const room = this.getRoom(roomCode);
    if (!room || !room.players[playerId]) return false;

    const player = room.players[playerId];

    // Ignore if player is eliminated or not on a team
    if (player.status === 'eliminated' || !player.teamId) return false;

    // Ignore if already answered
    if (room.answers[playerId]) return false;

    room.answers[playerId] = {
      optionIndex,
      answeredAt: Date.now() - room.currentQuestion.startedAt,
    };

    room.lastActivityAt = Date.now();
    return true;
  }

  /**
   * Resolve the current round
   */
  resolveRound(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    room.state = 'RESOLVING';
    const result = GameEngine.resolveRound(room);

    room.state = 'REVEAL';
    room.round++;
    room.lastActivityAt = Date.now();

    return result;
  }

  /**
   * Move to next round
   */
  nextRound(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    room.currentQuestion = null;
    room.answers = {};

    const aliveTeams = Object.values(room.teams).filter(t => t.status === 'alive');

    if (aliveTeams.length === 1) {
      room.state = 'GAME_OVER';
    } else if (aliveTeams.length === 0) {
      room.state = 'GAME_OVER';
    } else {
      room.state = 'TEAMS_SET';
    }

    room.lastActivityAt = Date.now();
    return room;
  }

  /**
   * Start a rematch
   */
  rematch(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    // Reset all players to active
    for (const player of Object.values(room.players)) {
      player.status = 'active';
      player.teamId = null;
    }

    // Reset all teams
    room.teams = {};
    room.currentQuestion = null;
    room.answers = {};
    room.round = 0;
    room.state = 'LOBBY';
    room.lastActivityAt = Date.now();

    return room;
  }

  /**
   * Get room state snapshot
   */
  getRoomState(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return null;

    return {
      code: room.code,
      state: room.state,
      teamCount: room.teamCount,
      players: room.players,
      teams: room.teams,
      currentQuestion: room.currentQuestion ? {
        id: room.currentQuestion.id,
        text: room.currentQuestion.text,
        options: room.currentQuestion.options,
        startedAt: room.currentQuestion.startedAt,
        durationMs: room.currentQuestion.durationMs,
        // Do NOT send correctIndex to players
      } : null,
      round: room.round,
      serverTime: Date.now(),
    };
  }

  /**
   * Clean up empty rooms
   */
  cleanupEmptyRooms() {
    const now = Date.now();
    const IDLE_TIMEOUT = 30 * 60 * 1000; // 30 minutes

    for (const [code, room] of Object.entries(this.rooms)) {
      if (now - room.lastActivityAt > IDLE_TIMEOUT) {
        delete this.rooms[code];
      }
    }
  }

  /**
   * Destroy a room
   */
  destroyRoom(roomCode) {
    const room = this.getRoom(roomCode);
    if (!room) return false;

    // Remove all player mappings
    for (const playerId of Object.keys(room.players)) {
      delete this.playerToRoom[playerId];
    }

    delete this.rooms[roomCode];
    return true;
  }

  /**
   * Get all rooms (for debugging)
   */
  getAllRooms() {
    return this.rooms;
  }
}

module.exports = new RoomManager();
