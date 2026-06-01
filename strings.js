// Arabic strings for Team War game
const STRINGS = {
  // Common
  appTitle: 'حرب الفرق',
  loading: 'جاري التحميل...',
  error: 'خطأ',
  success: 'نجح',
  warning: 'تحذير',
  close: 'إغلاق',
  confirm: 'تأكيد',
  cancel: 'إلغاء',
  next: 'التالي',
  back: 'رجوع',
  
  // Host Screen
  hostTitle: 'شاشة المضيف',
  createRoom: 'إنشاء غرفة',
  roomCode: 'رمز الغرفة',
  joinUrl: 'رابط الانضمام',
  qrCode: 'رمز QR',
  lobby: 'الردهة',
  playersJoined: 'اللاعبون المنضمون',
  player: 'لاعب',
  players: 'لاعبون',
  splitTeams: 'قسّم الفرق',
  teamCount: 'عدد الفرق',
  teams2: 'فريقان',
  teams3: 'ثلاث فرق',
  startQuestion: 'ابدأ السؤال',
  selectQuestion: 'اختر سؤالاً',
  customQuestion: 'سؤال مخصص',
  questionText: 'نص السؤال',
  options: 'الخيارات',
  correctAnswer: 'الإجابة الصحيحة',
  difficulty: 'المستوى',
  category: 'الفئة',
  timer: 'المؤقت',
  seconds: 'ثانية',
  reveal: 'اكشف الإجابة',
  nextRound: 'الجولة التالية',
  rematch: 'إعادة',
  newRoom: 'غرفة جديدة',
  gameOver: 'انتهت اللعبة',
  winner: 'الفائز',
  draw: 'تعادل',
  
  // Player Screen
  playerTitle: 'شاشة اللاعب',
  joinGame: 'انضم للعبة',
  enterRoomCode: 'أدخل رمز الغرفة',
  enterName: 'أدخل اسمك',
  waitingForHost: 'في انتظار المضيف...',
  yourTeam: 'فريقك',
  teamRed: 'الفريق الأحمر',
  teamBlue: 'الفريق الأزرق',
  teamGreen: 'الفريق الأخضر',
  teamYellow: 'الفريق الأصفر',
  selectAnswer: 'اختر إجابة',
  submitted: 'تم الإرسال',
  timeUp: 'انتهى الوقت',
  teamPassed: 'نجح فريقك',
  teamFailed: 'فشل فريقك',
  youEliminated: 'خرجت من اللعبة',
  spectating: 'أنت متفرج',
  
  // Team names
  redTeam: 'الفريق الأحمر',
  blueTeam: 'الفريق الأزرق',
  greenTeam: 'الفريق الأخضر',
  
  // Messages
  invalidRoomCode: 'رمز غرفة غير صحيح',
  invalidName: 'اسم غير صحيح',
  duplicateName: 'هذا الاسم موجود بالفعل',
  notEnoughPlayers: 'عدد لاعبين غير كافي',
  notEnoughPlayersForTeams: 'عدد لاعبين غير كافي لعدد الفرق المطلوب',
  teamsNotSplit: 'لم يتم تقسيم الفرق بعد',
  connectionLost: 'فُقد الاتصال',
  reconnecting: 'إعادة الاتصال...',
  reconnected: 'تم استعادة الاتصال',
  
  // Question categories
  general: 'عام',
  geography: 'جغرافيا',
  sports: 'رياضة',
  religion: 'دين',
  history: 'تاريخ',
  science: 'علوم',
  entertainment: 'ترفيه/ألغاز',
  
  // Difficulty levels
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
  
  // Status messages
  eliminated: 'تم إقصاء',
  active: 'نشط',
  disconnected: 'غير متصل',
  
  // Errors
  errorCreatingRoom: 'خطأ في إنشاء الغرفة',
  errorJoiningRoom: 'خطأ في الانضمام للغرفة',
  errorStartingQuestion: 'خطأ في بدء السؤال',
  errorSubmittingAnswer: 'خطأ في إرسال الإجابة',
  
  // Notifications
  playerJoined: 'انضم لاعب جديد',
  playerLeft: 'غادر لاعب',
  playerEliminated: 'تم إقصاء لاعب',
  teamEliminated: 'تم إقصاء فريق',
  roundComplete: 'انتهت الجولة',
};

// Export for Node.js (if needed)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = STRINGS;
}
