/**
 * gameEngine.js - Core game logic for Team War
 * 
 * This module contains the pure game logic, independent of Socket.IO.
 * All game state transitions, round resolution, and win/loss logic live here.
 * 
 * CHECKPOINT 1 - This is correctness-critical and should be reviewed on Claude Opus.
 */

class GameEngine {
  /**
   * Resolve a single round of the game
   * 
   * @param {Object} room - The room state object
   * @returns {Object} Resolution result with elimination info
   */
  static resolveRound(room) {
    const result = {
      correctIndex: room.currentQuestion.correctIndex,
      perTeamPick: {},
      perTeamCorrect: {},
      perTeamAnswerTime: {},
      failedTeams: [],
      eliminatedPlayers: [],
      winnerTeamId: null,
      draw: false,
      noElimination: false,
    };

    // Step 1: Calculate each team's majority answer and stats
    const aliveTeams = Object.values(room.teams).filter(t => t.status === 'alive');
    
    for (const team of aliveTeams) {
      const teamPlayers = Object.values(room.players).filter(
        p => p.teamId === team.id && p.status === 'active'
      );

      // Get answers from active players who answered
      const teamAnswers = teamPlayers
        .filter(p => room.answers[p.id])
        .map(p => ({
          playerId: p.id,
          optionIndex: room.answers[p.id].optionIndex,
          answeredAt: room.answers[p.id].answeredAt,
        }));

      // Calculate majority answer
      const answerCounts = {};
      for (const answer of teamAnswers) {
        answerCounts[answer.optionIndex] = (answerCounts[answer.optionIndex] || 0) + 1;
      }

      let majorityAnswer = null;
      let maxCount = 0;
      let isTie = false;

      // Find strict majority
      for (const [optionIndex, count] of Object.entries(answerCounts)) {
        if (count > maxCount) {
          maxCount = count;
          majorityAnswer = parseInt(optionIndex);
          isTie = false;
        } else if (count === maxCount && maxCount > 0) {
          isTie = true;
        }
      }

      // If no strict majority or no answers, team is WRONG
      if (isTie || majorityAnswer === null) {
        majorityAnswer = 'WRONG';
      }

      result.perTeamPick[team.id] = majorityAnswer;

      // Count correct individual answers
      const correctCount = teamAnswers.filter(
        a => a.optionIndex === room.currentQuestion.correctIndex
      ).length;
      result.perTeamCorrect[team.id] = correctCount;

      // Calculate average answer time (for tiebreaker)
      if (teamAnswers.length > 0) {
        const avgTime = teamAnswers.reduce((sum, a) => sum + a.answeredAt, 0) / teamAnswers.length;
        result.perTeamAnswerTime[team.id] = avgTime;
      } else {
        result.perTeamAnswerTime[team.id] = Infinity;
      }

      // Check if team failed
      if (majorityAnswer !== room.currentQuestion.correctIndex) {
        result.failedTeams.push(team.id);
      }
    }

    // Step 2: Determine elimination
    if (result.failedTeams.length === 0) {
      // All teams correct - no elimination
      result.noElimination = true;
    } else {
      // Find the worst failing team
      const worstTeamId = this._findWorstTeam(
        result.failedTeams,
        result.perTeamCorrect,
        result.perTeamAnswerTime,
        room
      );

      // Eliminate one random active player from worst team
      const worstTeam = room.teams[worstTeamId];
      const activePlayers = Object.values(room.players).filter(
        p => p.teamId === worstTeamId && p.status === 'active'
      );

      if (activePlayers.length > 0) {
        const randomPlayer = activePlayers[Math.floor(Math.random() * activePlayers.length)];
        randomPlayer.status = 'eliminated';
        result.eliminatedPlayers.push({
          playerId: randomPlayer.id,
          playerName: randomPlayer.name,
          teamId: worstTeamId,
        });

        // Check if team is now eliminated (0 active players)
        const remainingActive = Object.values(room.players).filter(
          p => p.teamId === worstTeamId && p.status === 'active'
        ).length;

        if (remainingActive === 0) {
          worstTeam.status = 'eliminated';
        }
      }
    }

    // Step 3: Check win condition
    const aliveTeamsAfter = Object.values(room.teams).filter(t => t.status === 'alive');
    
    if (aliveTeamsAfter.length === 1) {
      result.winnerTeamId = aliveTeamsAfter[0].id;
    } else if (aliveTeamsAfter.length === 0) {
      // Safety guard: all teams eliminated (shouldn't happen, but handle it)
      result.draw = true;
    }

    return result;
  }

  /**
   * Find the worst failing team using ranking criteria
   * 
   * Ranking (in order):
   * 1. Fewest correct individual answers
   * 2. Lower correct ratio (correct / answered)
   * 3. Slower average answer time
   * 4. Random
   */
  static _findWorstTeam(failingTeamIds, perTeamCorrect, perTeamAnswerTime, room) {
    if (failingTeamIds.length === 1) {
      return failingTeamIds[0];
    }

    // Calculate metrics for each failing team
    const teamMetrics = failingTeamIds.map(teamId => {
      const team = room.teams[teamId];
      const activePlayers = Object.values(room.players).filter(
        p => p.teamId === teamId && p.status === 'active'
      );
      const answeredPlayers = activePlayers.filter(p => room.answers[p.id]);
      const correctCount = perTeamCorrect[teamId];
      const correctRatio = answeredPlayers.length > 0 ? correctCount / answeredPlayers.length : 0;
      const avgTime = perTeamAnswerTime[teamId];

      return {
        teamId,
        correctCount,
        correctRatio,
        avgTime,
      };
    });

    // Sort by criteria
    teamMetrics.sort((a, b) => {
      // 1. Fewest correct answers
      if (a.correctCount !== b.correctCount) {
        return a.correctCount - b.correctCount;
      }
      // 2. Lower correct ratio
      if (Math.abs(a.correctRatio - b.correctRatio) > 0.0001) {
        return a.correctRatio - b.correctRatio;
      }
      // 3. Slower average time
      if (Math.abs(a.avgTime - b.avgTime) > 0.1) {
        return b.avgTime - a.avgTime; // Higher time = slower = worse
      }
      // 4. Random
      return Math.random() - 0.5;
    });

    return teamMetrics[0].teamId;
  }

  /**
   * Validate a custom question
   */
  static validateQuestion(question) {
    const errors = [];

    if (!question.text || question.text.trim().length === 0) {
      errors.push('نص السؤال مطلوب');
    }

    if (!Array.isArray(question.options) || question.options.length !== 4) {
      errors.push('يجب أن يكون هناك 4 خيارات بالضبط');
    } else {
      for (let i = 0; i < question.options.length; i++) {
        if (!question.options[i] || question.options[i].trim().length === 0) {
          errors.push(`الخيار ${i + 1} فارغ`);
        }
      }
    }

    if (typeof question.correctIndex !== 'number' || question.correctIndex < 0 || question.correctIndex > 3) {
      errors.push('يجب تحديد إجابة صحيحة');
    }

    if (!question.category || question.category.trim().length === 0) {
      errors.push('الفئة مطلوبة');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Generate a room code
   */
  static generateRoomCode() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * Split players into balanced teams
   */
  static splitTeams(players, teamCount) {
    const shuffled = [...players].sort(() => Math.random() - 0.5);
    const teams = Array.from({ length: teamCount }, () => []);

    for (let i = 0; i < shuffled.length; i++) {
      teams[i % teamCount].push(shuffled[i]);
    }

    return teams;
  }
}

module.exports = GameEngine;
