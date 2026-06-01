/**
 * host/host.js - Host screen logic
 */

let currentRoom = null;
let allQuestions = [];
let filteredQuestions = [];
let selectedQuestion = null;
let currentTimer = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  socketClient.connect();
  loadQuestions();
  setupSocketListeners();
});

function setupSocketListeners() {
  socketClient.on('room:state', (state) => {
    currentRoom = state;
    updateUI();
  });

  socketClient.on('teams:split', (data) => {
    updateTeamsDisplay();
  });

  socketClient.on('question:started', (data) => {
    startQuestionTimer(data.durationMs);
  });

  socketClient.on('answer:progress', (data) => {
    updateAnswerProgress(data.perTeam);
  });

  socketClient.on('round:reveal', (data) => {
    showRevealScreen(data);
  });

  socketClient.on('game:rematch', () => {
    showRoomScreen();
  });

  socketClient.on('client:error', (error) => {
    showError(error.message || 'حدث خطأ');
  });
}

async function loadQuestions() {
  try {
    const response = await fetch('/api/questions');
    allQuestions = await response.json();
    filteredQuestions = allQuestions;
    populateFilters();
  } catch (error) {
    console.error('Error loading questions:', error);
  }
}

function populateFilters() {
  const categories = [...new Set(allQuestions.map(q => q.category))];
  const categorySelect = document.getElementById('categoryFilter');
  const customCategorySelect = document.getElementById('customCategory');

  categories.forEach(cat => {
    const option = document.createElement('option');
    option.value = cat;
    option.textContent = cat;
    categorySelect.appendChild(option);

    const option2 = document.createElement('option');
    option2.value = cat;
    option2.textContent = cat;
    customCategorySelect.appendChild(option2);
  });
}

function createRoom() {
  socketClient.emitWithCallback('host:createRoom', {}).then((response) => {
    document.getElementById('roomCode').textContent = response.roomCode;
    document.getElementById('roomInfo').style.display = 'flex';
    showRoomScreen();
  }).catch(error => {
    showError(error.message);
  });
}

function showRoomScreen() {
  switchScreen('roomScreen');
  updateUI();
}

function showSplitTeamsDialog() {
  document.getElementById('splitTeamsDialog').style.display = 'flex';
}

function splitTeams() {
  const teamCount = parseInt(document.getElementById('teamCountSelect').value);
  socketClient.emitWithCallback('host:splitTeams', { teamCount }).then(() => {
    closeDialog('splitTeamsDialog');
  }).catch(error => {
    showError(error.message);
  });
}

function showQuestionDialog() {
  document.getElementById('questionDialog').style.display = 'flex';
  filterQuestions();
}

function filterQuestions() {
  const category = document.getElementById('categoryFilter').value;
  const difficulty = document.getElementById('difficultyFilter').value;

  filteredQuestions = allQuestions.filter(q => {
    if (category && q.category !== category) return false;
    if (difficulty && q.difficulty !== difficulty) return false;
    return true;
  });

  displayQuestionsList();
}

function displayQuestionsList() {
  const list = document.getElementById('questionsList');
  list.innerHTML = '';

  filteredQuestions.slice(0, 20).forEach(question => {
    const item = document.createElement('div');
    item.className = 'question-item';
    if (selectedQuestion && selectedQuestion.id === question.id) {
      item.classList.add('selected');
    }
    item.innerHTML = `
      <div class="question-text">${question.text}</div>
      <div class="text-small text-muted">${question.category} - ${question.difficulty}</div>
    `;
    item.onclick = () => {
      document.querySelectorAll('.question-item').forEach(el => el.classList.remove('selected'));
      item.classList.add('selected');
      selectedQuestion = question;
    };
    list.appendChild(item);
  });
}

function getRandomQuestion() {
  if (filteredQuestions.length > 0) {
    selectedQuestion = filteredQuestions[Math.floor(Math.random() * filteredQuestions.length)];
    displayQuestionsList();
  }
}

function startQuestion() {
  if (!selectedQuestion && !isCustomQuestion()) {
    showError('يرجى اختيار سؤال');
    return;
  }

  let question = selectedQuestion;

  if (isCustomQuestion()) {
    question = getCustomQuestion();
    if (!question) return;
  }

  const durationMs = (parseInt(document.getElementById('customTimer').value) || 20) * 1000;

  socketClient.emitWithCallback('host:startQuestion', {
    question,
    durationMs,
  }).then(() => {
    closeDialog('questionDialog');
    switchScreen('roomScreen');
  }).catch(error => {
    showError(error.message);
  });
}

function isCustomQuestion() {
  return document.getElementById('customText').value.trim().length > 0;
}

function getCustomQuestion() {
  const text = document.getElementById('customText').value.trim();
  const options = [
    document.getElementById('option0').value.trim(),
    document.getElementById('option1').value.trim(),
    document.getElementById('option2').value.trim(),
    document.getElementById('option3').value.trim(),
  ];
  const correctIndex = parseInt(document.getElementById('correctIndex').value);
  const category = document.getElementById('customCategory').value;
  const difficulty = document.getElementById('customDifficulty').value;

  if (!text || options.some(o => !o) || !category) {
    showError('يرجى ملء جميع الحقول');
    return null;
  }

  return {
    id: `custom_${Date.now()}`,
    text,
    options,
    correctIndex,
    category,
    difficulty,
  };
}

function revealAnswer() {
  socketClient.emitWithCallback('host:revealNow', {}).catch(error => {
    showError(error.message);
  });
}

function nextRound() {
  socketClient.emitWithCallback('host:nextRound', {}).catch(error => {
    showError(error.message);
  });
}

function rematch() {
  socketClient.emitWithCallback('host:rematch', {}).catch(error => {
    showError(error.message);
  });
}

function newRoom() {
  location.reload();
}

function updateUI() {
  if (!currentRoom) return;

  updatePlayersDisplay();
  updateTeamsDisplay();
  updateQuestionDisplay();
}

function updatePlayersDisplay() {
  const list = document.getElementById('playersList');
  const count = document.getElementById('playerCount');
  list.innerHTML = '';

  const players = Object.values(currentRoom.players);
  count.textContent = players.length;

  players.forEach(player => {
    const item = document.createElement('div');
    item.className = 'player-item';
    item.innerHTML = `
      <span>${player.name}</span>
      <span class="player-status">${player.status === 'active' ? 'نشط' : 'مقصى'}</span>
    `;
    list.appendChild(item);
  });
}

function updateTeamsDisplay() {
  const teamsList = document.getElementById('teamsList');
  const teamsSplit = document.getElementById('teamsSplit');
  const teamsNotSplit = document.getElementById('teamsNotSplit');

  if (Object.keys(currentRoom.teams).length === 0) {
    teamsSplit.style.display = 'none';
    teamsNotSplit.style.display = 'block';
    return;
  }

  teamsSplit.style.display = 'block';
  teamsNotSplit.style.display = 'none';
  teamsList.innerHTML = '';

  Object.values(currentRoom.teams).forEach(team => {
    const teamPlayers = Object.values(currentRoom.players).filter(p => p.teamId === team.id);
    const activePlayers = teamPlayers.filter(p => p.status === 'active').length;

    const item = document.createElement('div');
    item.className = 'team-item';
    item.style.backgroundColor = team.color;
    item.innerHTML = `
      <div class="team-info">
        <div class="team-name">${team.name}</div>
        <div class="team-count">${activePlayers} / ${teamPlayers.length} لاعب</div>
      </div>
      <span>${team.status === 'alive' ? '✓' : '✗'}</span>
    `;
    teamsList.appendChild(item);
  });
}

function updateQuestionDisplay() {
  const notActive = document.getElementById('questionNotActive');
  const active = document.getElementById('questionActive');

  if (currentRoom.state === 'QUESTION_ACTIVE' && currentRoom.currentQuestion) {
    notActive.style.display = 'none';
    active.style.display = 'block';

    const questionDiv = document.getElementById('currentQuestion');
    questionDiv.innerHTML = `
      <div class="question-text">${currentRoom.currentQuestion.text}</div>
      <div class="question-options">
        ${currentRoom.currentQuestion.options.map((opt, idx) => `
          <div class="option-item">${idx + 1}. ${opt}</div>
        `).join('')}
      </div>
    `;
  } else {
    notActive.style.display = 'block';
    active.style.display = 'none';
  }
}

function startQuestionTimer(durationMs) {
  let remaining = Math.ceil(durationMs / 1000);
  const timerValue = document.getElementById('timerValue');

  if (currentTimer) clearInterval(currentTimer);

  currentTimer = setInterval(() => {
    remaining--;
    timerValue.textContent = remaining;

    if (remaining <= 0) {
      clearInterval(currentTimer);
    }
  }, 1000);
}

function updateAnswerProgress(perTeam) {
  const progress = document.getElementById('answerProgress');
  progress.innerHTML = '';

  Object.entries(perTeam).forEach(([teamId, data]) => {
    const team = currentRoom.teams[teamId];
    const percentage = data.total > 0 ? (data.answered / data.total) * 100 : 0;

    const item = document.createElement('div');
    item.className = 'progress-item';
    item.innerHTML = `
      <span>${team.name}</span>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${percentage}%"></div>
      </div>
      <span>${data.answered}/${data.total}</span>
    `;
    progress.appendChild(item);
  });
}

function showRevealScreen(data) {
  switchScreen('revealScreen');

  const content = document.getElementById('revealContent');
  content.innerHTML = '';

  // Correct answer
  const correctDiv = document.createElement('div');
  correctDiv.className = 'reveal-answer';
  correctDiv.innerHTML = `
    <strong>الإجابة الصحيحة:</strong> ${data.correctIndex + 1}. ${currentRoom.currentQuestion.options[data.correctIndex]}
  `;
  content.appendChild(correctDiv);

  // Team results
  const teamsDiv = document.createElement('div');
  teamsDiv.className = 'reveal-teams';

  Object.entries(data.perTeamPick).forEach(([teamId, pick]) => {
    const team = currentRoom.teams[teamId];
    const passed = pick === data.correctIndex;
    const correct = data.perTeamCorrect[teamId];

    const item = document.createElement('div');
    item.className = `team-result ${passed ? 'passed' : 'failed'}`;
    item.innerHTML = `
      <div>${team.name}</div>
      <div>${passed ? 'نجح ✓' : 'فشل ✗'}</div>
      <div>${correct} إجابات صحيحة</div>
    `;
    teamsDiv.appendChild(item);
  });

  content.appendChild(teamsDiv);

  // Eliminated players
  if (data.eliminatedPlayers.length > 0) {
    const eliminatedDiv = document.createElement('div');
    eliminatedDiv.className = 'eliminated-info';
    eliminatedDiv.innerHTML = `
      <strong>تم إقصاء:</strong><br>
      ${data.eliminatedPlayers.map(p => `${p.playerName} من ${currentRoom.teams[p.teamId].name}`).join('<br>')}
    `;
    content.appendChild(eliminatedDiv);
  }

  // Winner
  if (data.winnerTeamId) {
    const winnerDiv = document.createElement('div');
    winnerDiv.className = 'winner-display';
    winnerDiv.textContent = `🏆 فاز ${currentRoom.teams[data.winnerTeamId].name}!`;
    content.appendChild(winnerDiv);
  }

  if (data.draw) {
    const drawDiv = document.createElement('div');
    drawDiv.className = 'draw-display';
    drawDiv.textContent = '🤝 تعادل!';
    content.appendChild(drawDiv);
  }
}

function switchScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId).classList.add('active');
}

function showError(message) {
  const alert = document.getElementById('errorAlert');
  document.getElementById('errorMessage').textContent = message;
  alert.style.display = 'block';
  setTimeout(() => {
    alert.style.display = 'none';
  }, 5000);
}

function closeDialog(dialogId) {
  document.getElementById(dialogId).style.display = 'none';
}

function copyRoomCode() {
  const code = document.getElementById('roomCode').textContent;
  navigator.clipboard.writeText(code).then(() => {
    alert('تم نسخ رمز الغرفة');
  });
}

// Close dialogs on outside click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal')) {
    e.target.style.display = 'none';
  }
});
