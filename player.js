/**
 * player/player.js - Player screen logic
 */

let currentRoom = null;
let currentPlayer = null;
let currentTimer = null;
let hasAnswered = false;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  socketClient.connect();
  setupSocketListeners();
});

function setupSocketListeners() {
  socketClient.on('room:state', (state) => {
    currentRoom = state;
    updatePlayerState();
  });

  socketClient.on('question:started', (data) => {
    showQuestionScreen(data);
  });

  socketClient.on('answer:progress', (data) => {
    // Player doesn't need this, but can listen if needed
  });

  socketClient.on('round:reveal', (data) => {
    showRevealScreen(data);
  });

  socketClient.on('game:rematch', () => {
    showLobbyScreen();
  });

  socketClient.on('room:playerJoined', (data) => {
    // Update player list
  });

  socketClient.on('client:error', (error) => {
    showError(error.message || 'حدث خطأ');
  });
}

function joinGame() {
  const roomCode = document.getElementById('roomCodeInput').value.toUpperCase().trim();
  const name = document.getElementById('nameInput').value.trim();

  if (!roomCode || roomCode.length !== 4) {
    showJoinError('رمز الغرفة يجب أن يكون 4 أحرف');
    return;
  }

  if (!name || name.length === 0 || name.length > 16) {
    showJoinError('الاسم يجب أن يكون بين 1 و 16 حرف');
    return;
  }

  socketClient.emitWithCallback('player:joinRoom', {
    roomCode,
    name,
  }).then((response) => {
    currentPlayer = {
      id: response.playerId,
      name,
      reconnectToken: response.reconnectToken,
    };

    // Save for reconnection
    localStorage.setItem('teamwar_player', JSON.stringify(currentPlayer));
    localStorage.setItem('teamwar_room', roomCode);

    showLobbyScreen();
  }).catch(error => {
    showJoinError(error.message);
  });
}

function showLobbyScreen() {
  switchScreen('lobbyScreen');
  document.getElementById('playerName').textContent = currentPlayer.name;
  updatePlayerState();
}

function showQuestionScreen(data) {
  switchScreen('questionScreen');
  hasAnswered = false;
  document.getElementById('submittedMessage').style.display = 'none';

  document.getElementById('questionText').textContent = data.text;

  const buttonsContainer = document.getElementById('answerButtons');
  buttonsContainer.innerHTML = '';

  data.options.forEach((option, index) => {
    const button = document.createElement('button');
    button.className = 'answer-button';
    button.innerHTML = `
      <span class="answer-option-number">الخيار ${index + 1}</span>
      <span>${option}</span>
    `;
    button.onclick = () => submitAnswer(index);
    buttonsContainer.appendChild(button);
  });

  startTimer(data.durationMs);
}

function submitAnswer(optionIndex) {
  if (hasAnswered) return;

  socketClient.emitWithCallback('player:answer', {
    optionIndex,
  }).then(() => {
    hasAnswered = true;
    document.getElementById('submittedMessage').style.display = 'block';
    document.querySelectorAll('.answer-button').forEach(btn => btn.disabled = true);
  }).catch(error => {
    showError(error.message);
  });
}

function startTimer(durationMs) {
  let remaining = Math.ceil(durationMs / 1000);
  const timerValue = document.getElementById('timerValue');
  const timerElement = timerValue.parentElement;

  if (currentTimer) clearInterval(currentTimer);

  currentTimer = setInterval(() => {
    remaining--;
    timerValue.textContent = remaining;

    if (remaining <= 5) {
      timerElement.classList.add('warning');
    }
    if (remaining <= 2) {
      timerElement.classList.add('danger');
    }

    if (remaining <= 0) {
      clearInterval(currentTimer);
    }
  }, 1000);
}

function showRevealScreen(data) {
  switchScreen('revealScreen');

  if (currentTimer) clearInterval(currentTimer);

  const content = document.getElementById('revealContent');
  content.innerHTML = '';

  // Correct answer
  const correctDiv = document.createElement('div');
  correctDiv.className = 'reveal-answer';
  correctDiv.innerHTML = `
    <strong>الإجابة الصحيحة:</strong><br>
    ${data.correctIndex + 1}. ${currentRoom.currentQuestion.options[data.correctIndex]}
  `;
  content.appendChild(correctDiv);

  // Team result
  const teamResult = document.getElementById('teamResult');
  const player = currentRoom.players[currentPlayer.id];

  if (player && player.teamId) {
    const team = currentRoom.teams[player.teamId];
    const teamPassed = data.perTeamPick[player.teamId] === data.correctIndex;

    teamResult.className = `team-result ${teamPassed ? 'passed' : 'failed'}`;
    teamResult.innerHTML = `
      <div>${team.name}</div>
      <div>${teamPassed ? '✓ نجح فريقك' : '✗ فشل فريقك'}</div>
    `;
    teamResult.style.display = 'block';
  }

  // Check if player was eliminated
  const eliminated = data.eliminatedPlayers.find(p => p.playerId === currentPlayer.id);
  const eliminatedMessage = document.getElementById('eliminatedMessage');

  if (eliminated) {
    eliminatedMessage.style.display = 'block';
    // Switch to spectator after a delay
    setTimeout(() => {
      switchScreen('spectatorScreen');
      updateSpectatorView();
    }, 3000);
  } else {
    eliminatedMessage.style.display = 'none';
  }
}

function updateSpectatorView() {
  const content = document.getElementById('spectatorContent');
  content.innerHTML = '';

  const aliveTeams = Object.values(currentRoom.teams).filter(t => t.status === 'alive');

  aliveTeams.forEach(team => {
    const teamDiv = document.createElement('div');
    teamDiv.style.marginBottom = '1rem';
    teamDiv.style.padding = '1rem';
    teamDiv.style.backgroundColor = team.color;
    teamDiv.style.borderRadius = '0.5rem';
    teamDiv.style.color = 'white';

    const teamPlayers = Object.values(currentRoom.players).filter(
      p => p.teamId === team.id && p.status === 'active'
    );

    teamDiv.innerHTML = `
      <strong>${team.name}</strong><br>
      <small>${teamPlayers.length} لاعب متبقي</small>
    `;

    content.appendChild(teamDiv);
  });
}

function updatePlayerState() {
  if (!currentRoom || !currentPlayer) return;

  const player = currentRoom.players[currentPlayer.id];
  if (!player) return;

  // Update header
  const headerTeam = document.getElementById('headerTeam');
  const headerStatus = document.getElementById('headerStatus');
  const headerName = document.getElementById('headerName');

  if (player.teamId && currentRoom.teams[player.teamId]) {
    const team = currentRoom.teams[player.teamId];
    headerTeam.textContent = team.name;
    headerTeam.style.color = team.color;
  }

  headerStatus.textContent = player.status === 'active' ? 'نشط' : 'مقصى';
  headerName.textContent = player.name;

  // Update lobby
  const playerTeam = document.getElementById('playerTeam');
  if (player.teamId && currentRoom.teams[player.teamId]) {
    playerTeam.textContent = currentRoom.teams[player.teamId].name;
  } else {
    playerTeam.textContent = 'في الانتظار...';
  }

  // Check game state
  if (currentRoom.state === 'GAME_OVER') {
    showGameOverScreen();
  }
}

function showGameOverScreen() {
  switchScreen('gameOverScreen');

  const content = document.getElementById('gameOverContent');
  content.innerHTML = '';

  const aliveTeams = Object.values(currentRoom.teams).filter(t => t.status === 'alive');

  if (aliveTeams.length === 1) {
    const winner = aliveTeams[0];
    const isWinner = Object.values(currentRoom.players).find(
      p => p.id === currentPlayer.id && p.teamId === winner.id
    );

    const resultDiv = document.createElement('div');
    resultDiv.style.fontSize = '2rem';
    resultDiv.style.fontWeight = 'bold';
    resultDiv.style.marginBottom = '1rem';

    if (isWinner) {
      resultDiv.textContent = '🏆 فاز فريقك!';
      resultDiv.style.color = 'var(--success)';
    } else {
      resultDiv.textContent = `🏆 فاز ${winner.name}`;
      resultDiv.style.color = 'var(--text-light)';
    }

    content.appendChild(resultDiv);
  } else {
    const resultDiv = document.createElement('div');
    resultDiv.style.fontSize = '2rem';
    resultDiv.style.fontWeight = 'bold';
    resultDiv.style.color = 'var(--warning)';
    resultDiv.textContent = '🤝 تعادل!';
    content.appendChild(resultDiv);
  }
}

function switchScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

function showJoinError(message) {
  const errorDiv = document.getElementById('joinError');
  errorDiv.textContent = message;
  errorDiv.style.display = 'block';
  setTimeout(() => {
    errorDiv.style.display = 'none';
  }, 5000);
}

function showError(message) {
  alert(message);
}
