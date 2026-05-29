/**
 * 游戏状态管理模块
 * 负责游戏流程控制：开始游戏、切换回合、计时、结算等
 */

const { RoomStatus, RoundPhase } = require('./room');

let pool = null;
try {
  pool = require('../db/pool');
} catch (e) {
  console.warn('数据库模块未启用，游戏数据将不持久化');
}

async function saveGameRecord(record) {
  if (!pool) return;
  try {
    await pool.query(
      'INSERT INTO game_records (room_id, round_number, drawer_id, word, guesser_id, guesser_name, is_correct, guess_content, score_awarded, guess_time) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [record.roomId, record.roundNumber, record.drawerId, record.word, record.guesserId, record.guesserName, record.isCorrect, record.guessContent, record.scoreAwarded, record.guessTime]
    );
  } catch (e) {
    console.warn('保存游戏记录失败:', e.message);
  }
}

async function saveScoreBoard(roomId, rankings) {
  if (!pool) return;
  try {
    for (const r of rankings) {
      await pool.query(
        'INSERT INTO score_board (room_id, user_id, user_name, score, rank_position) VALUES ($1,$2,$3,$4,$5)',
        [roomId, r.playerId, r.playerName, r.score, r.rank]
      );
      await pool.query(
        'INSERT INTO user_profiles (user_id, nickname, total_games, total_score, best_score) VALUES ($1,$2,1,$3,$3) ON CONFLICT (user_id) DO UPDATE SET total_games = user_profiles.total_games + 1, total_score = user_profiles.total_score + EXCLUDED.total_score, best_score = GREATEST(user_profiles.best_score, EXCLUDED.best_score), nickname = EXCLUDED.nickname',
        [r.playerId, r.playerName, r.score]
      );
    }
    if (rankings.length > 0) {
      await pool.query(
        'UPDATE user_profiles SET total_wins = total_wins + 1 WHERE user_id = $1',
        [rankings[0].playerId]
      );
    }
  } catch (e) {
    console.warn('保存积分榜失败:', e.message);
  }
}

async function saveRoomHistory(room) {
  if (!pool) return;
  try {
    await pool.query(
      'INSERT INTO room_history (room_id, room_name, host_id, max_players, total_rounds, round_duration, status, player_count, started_at, finished_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (room_id) DO UPDATE SET status = EXCLUDED.status, player_count = EXCLUDED.player_count, finished_at = EXCLUDED.finished_at',
      [room.id, room.name, room.hostId, room.maxPlayers, room.totalRounds, room.roundDuration, 'finished', room.players.length, room.startedAt || new Date(), new Date()]
    );
  } catch (e) {
    console.warn('保存房间历史失败:', e.message);
  }
}

async function saveDrawingHistory(room, roundNumber) {
  if (!pool || !room.drawHistory || room.drawHistory.length === 0) return;
  if (!room.currentDrawer || !room.currentWord) return;
  
  try {
    const { category } = getWordCategory(room.currentWord);
    
    const strokeData = JSON.stringify({
      strokes: room.drawHistory,
      correctGuessers: room.correctGuesses,
      canvasWidth: 800,
      canvasHeight: 600
    });
    
    await pool.query(
      'INSERT INTO drawing_history (room_id, round_number, drawer_id, drawer_name, word, category, stroke_data) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [room.id, roundNumber, room.currentDrawer.id, room.currentDrawer.name, room.currentWord, category, strokeData]
    );
  } catch (e) {
    console.warn('保存绘画历史失败:', e.message);
  }
}

function getWordCategory(word) {
  for (const [category, words] of Object.entries(WORD_LIBRARY)) {
    if (words.includes(word)) {
      return { category, word };
    }
  }
  return { category: '其他', word };
}

/**
 * 游戏阶段枚举
 */
const GamePhase = {
  PREPARING: 'preparing',
  DRAWING: 'drawing',
  ROUND_END: 'round_end',
  GAME_END: 'game_end'
};

/**
 * 词库（可扩展为从数据库读取）
 */
const WORD_LIBRARY = {
  动物: [
    '老虎', '大象', '熊猫', '猴子', '兔子', '长颈鹿', '海豚', '蝴蝶',
    '企鹅', '乌龟', '章鱼', '狐狸', '松鼠', '鲸鱼', '猫头鹰'
  ],
  食物: [
    '披萨', '汉堡', '寿司', '火锅', '饺子', '面条', '蛋糕', '冰淇淋',
    '苹果', '香蕉', '西瓜', '草莓', '咖啡', '奶茶', '巧克力'
  ],
  物品: [
    '雨伞', '眼镜', '帽子', '手表', '手机', '电脑', '书', '铅笔',
    '沙发', '台灯', '闹钟', '钥匙', '钱包', '背包', '眼镜'
  ],
  职业: [
    '医生', '教师', '警察', '消防员', '厨师', '画家', '歌手', '演员',
    '科学家', '宇航员', '农民', '司机', '律师', '建筑师', '作家'
  ],
  运动: [
    '足球', '篮球', '羽毛球', '乒乓球', '游泳', '跑步', '跳高', '跳远',
    '滑雪', '滑板', '自行车', '瑜伽', '跳绳', '射箭', '拳击'
  ],
  自然: [
    '太阳', '月亮', '星星', '彩虹', '云朵', '闪电', '雪花', '火山',
    '瀑布', '森林', '沙漠', '海洋', '彩虹', '山峰', '湖泊'
  ]
};

/**
 * 随机获取一个词
 */
function getRandomWord() {
  const categories = Object.keys(WORD_LIBRARY);
  const category = categories[Math.floor(Math.random() * categories.length)];
  const words = WORD_LIBRARY[category];
  const word = words[Math.floor(Math.random() * words.length)];
  return { word, category };
}

/**
 * 游戏管理器类
 */
class GameManager {
  /**
   * @param {import('./room').RoomManager} roomManager - 房间管理器
   * @param {import('socket.io').Server} io - Socket.IO 实例
   */
  constructor(roomManager, io) {
    this.roomManager = roomManager;
    this.io = io;
    this.timers = new Map();
  }

  /**
   * 开始游戏
   * @param {string} roomId - 房间ID
   */
  startGame(roomId) {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return false;
    if (room.status === RoomStatus.PLAYING) return false;
    if (room.players.length < 2) return false;

    if (room.status === RoomStatus.FINISHED) {
      room.status = RoomStatus.WAITING;
      room.currentRound = 0;
      room.scores = {};
      room.players.forEach(p => p.score = 0);
    }

    room.status = RoomStatus.PLAYING;
    room.currentRound = 1;
    room.startedAt = new Date();

    this.io.to(roomId).emit('game:start', {
      currentRound: room.currentRound,
      totalRounds: room.totalRounds,
      players: room.players
    });

    this.startRound(roomId);
    return true;
  }

  /**
   * 开始一个新回合
   * @param {string} roomId - 房间ID
   */
  startRound(roomId) {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return;

    room.resetRound();
    room.currentDrawer = room.players[(room.currentRound - 1) % room.players.length];
    room.roundStartTime = Date.now();

    const { word, category } = getRandomWord();
    room.currentWord = word;

    this.io.to(roomId).emit('round:start', {
      round: room.currentRound,
      drawer: room.currentDrawer,
      category: category,
      wordLength: word.length,
      duration: room.roundDuration
    });

    this.io.to(room.currentDrawer.id).emit('word:assign', {
      word: word,
      category: category
    });

    this.startTimer(roomId);
  }

  /**
   * 启动回合计时器
   */
  startTimer(roomId) {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return;

    let remainingTime = room.roundDuration;

    this.clearTimer(roomId);

    const timer = setInterval(() => {
      remainingTime--;
      this.io.to(roomId).emit('timer:tick', {
        remaining: remainingTime,
        round: room.currentRound
      });

      if (remainingTime <= 0) {
        this.clearTimer(roomId);
        this.endRound(roomId, 'timeout');
      }
    }, 1000);

    this.timers.set(roomId, timer);
  }

  /**
   * 清除计时器
   */
  clearTimer(roomId) {
    if (this.timers.has(roomId)) {
      clearInterval(this.timers.get(roomId));
      this.timers.delete(roomId);
    }
  }

  /**
   * 处理猜测
   * @param {string} roomId - 房间ID
   * @param {string} playerId - 玩家ID
   * @param {string} guess - 猜测内容
   */
  handleGuess(roomId, playerId, guess) {
    const room = this.roomManager.getRoom(roomId);
    if (!room || room.status !== RoomStatus.PLAYING || room.roundPhase !== RoundPhase.DRAWING) return null;

    const player = room.players.find(p => p.id === playerId);
    if (!player) return null;
    if (room.guessedPlayers.has(playerId)) return null;
    if (room.currentDrawer && room.currentDrawer.id === playerId) return null;

    const isCorrect = guess.trim() === room.currentWord;

    if (isCorrect) {
      room.markGuessed(playerId);
      const order = room.guessedPlayers.size;
      const totalGuessers = room.players.length - 1;
      const score = Math.max(10, Math.floor(100 * (1 - (order - 1) / Math.max(1, totalGuessers))));
      room.addScore(playerId, score);
      
      const guessTimestamp = Date.now();
      room.recordCorrectGuess(playerId, player.name, score, guessTimestamp);

      const guessTime = room.roundStartTime 
        ? Math.floor((guessTimestamp - room.roundStartTime) / 1000)
        : room.roundDuration;

      this.io.to(roomId).emit('guess:correct', {
        playerId: playerId,
        playerName: player.name,
        score: score,
        scores: room.scores
      });

      saveGameRecord({
        roomId,
        roundNumber: room.currentRound,
        drawerId: room.currentDrawer ? room.currentDrawer.id : null,
        word: room.currentWord,
        guesserId: playerId,
        guesserName: player.name,
        isCorrect: true,
        guessContent: guess,
        scoreAwarded: score,
        guessTime
      }).catch(() => {});

      if (room.guessedPlayers.size >= room.players.length - 1) {
        this.clearTimer(roomId);
        this.endRound(roomId, 'all_guessed');
      }
    } else {
      this.io.to(roomId).emit('guess:wrong', {
        playerId: playerId,
        playerName: player.name,
        guess: guess
      });
    }

    return isCorrect;
  }

  /**
   * 发送聊天消息
   * @param {string} roomId - 房间ID
   * @param {string} playerId - 发送者ID
   * @param {string} message - 消息内容
   * @param {string} type - 消息类型 (chat/emoji)
   */
  sendMessage(roomId, playerId, message, type = 'chat') {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return;

    const player = room.players.find(p => p.id === playerId);
    if (!player) return;

    this.io.to(roomId).emit('message:receive', {
      playerId: playerId,
      playerName: player.name,
      message: message,
      type: type,
      timestamp: Date.now()
    });
  }

  /**
   * 结束当前回合
   * @param {string} roomId - 房间ID
   * @param {string} reason - 结束原因
   */
  endRound(roomId, reason) {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return;

    this.clearTimer(roomId);
    room.roundPhase = RoundPhase.SHOWING;
    
    // #region debug-point H5:end-round-set-showing
    (()=>{const fs=require('fs'),p='.dbg/round-end-reconnect-bug.env';let u='http://127.0.0.1:7778/event',s='round-end-reconnect-bug';try{const e=fs.readFileSync(p,'utf8');u=e.match(/DEBUG_SERVER_URL=(.+)/)?.[1]||u;s=e.match(/DEBUG_SESSION_ID=(.+)/)?.[1]||s}catch{}fetch(u,{method:'POST',body:JSON.stringify({sessionId:s,runId:'pre',hypothesisId:'H5',location:'game.js:353',msg:'[DEBUG] endRound called, setting SHOWING phase',data:{roomId,roundPhase:room.roundPhase,reason,currentRound:room.currentRound}})}).catch(()=>{})})();
    // #endregion
    
    const guessedPlayersArray = Array.from(room.guessedPlayers);
    const currentRoundNumber = room.currentRound;
    
    saveDrawingHistory(room, currentRoundNumber).catch(() => {});

    this.io.to(roomId).emit('round:end', {
      round: room.currentRound,
      correctAnswer: room.currentWord,
      reason: reason,
      scores: room.getScoreRankings(),
      guessedPlayers: guessedPlayersArray
    });

    setTimeout(() => {
      // #region debug-point H5:end-round-timeout
      (()=>{const fs=require('fs'),p='.dbg/round-end-reconnect-bug.env';let u='http://127.0.0.1:7778/event',s='round-end-reconnect-bug';try{const e=fs.readFileSync(p,'utf8');u=e.match(/DEBUG_SERVER_URL=(.+)/)?.[1]||u;s=e.match(/DEBUG_SESSION_ID=(.+)/)?.[1]||s}catch{}fetch(u,{method:'POST',body:JSON.stringify({sessionId:s,runId:'pre',hypothesisId:'H5',location:'game.js:373',msg:'[DEBUG] 5s timeout reached, proceeding to next round or end',data:{roomId,currentRound:room.currentRound,totalRounds:room.totalRounds,roundPhaseBefore:room.roundPhase}})}).catch(()=>{})})();
      // #endregion
      if (room.currentRound >= room.totalRounds) {
        this.endGame(roomId);
      } else {
        room.currentRound++;
        this.startRound(roomId);
      }
    }, 5000);
  }

  /**
   * 结束游戏
   */
  endGame(roomId) {
    const room = this.roomManager.getRoom(roomId);
    if (!room) return;

    const rankings = room.getScoreRankings();

    this.io.to(roomId).emit('game:end', {
      rankings: rankings,
      totalRounds: room.totalRounds
    });

    saveScoreBoard(roomId, rankings).catch(() => {});
    saveRoomHistory(room).catch(() => {});

    room.status = RoomStatus.WAITING;
    room.currentRound = 0;
    room.scores = {};
    room.players.forEach(p => p.score = 0);
    room.resetRound();

    setTimeout(() => {
      this.io.to(roomId).emit('room:info', room.getPublicInfo());
    }, 2000);
  }

  /**
   * 广播画布数据
   */
  broadcastCanvas(roomId, playerId, data) {
    const room = this.roomManager.getRoom(roomId);
    if (!room || room.status !== RoomStatus.PLAYING) return;
    if (!room.currentDrawer || room.currentDrawer.id !== playerId) return;

    const strokeWithTimestamp = {
      ...data,
      timestamp: Date.now()
    };
    
    room.drawHistory.push(strokeWithTimestamp);

    this.io.to(roomId).emit('canvas:draw', {
      ...strokeWithTimestamp,
      drawerId: playerId
    });
  }

  /**
   * 清空画布
   */
  clearCanvas(roomId, playerId) {
    const room = this.roomManager.getRoom(roomId);
    if (!room || room.status !== RoomStatus.PLAYING) return;
    if (!room.currentDrawer || room.currentDrawer.id !== playerId) return;

    room.drawHistory.push({ type: 'clear', timestamp: Date.now() });
    this.io.to(roomId).emit('canvas:clear', {
      drawerId: playerId
    });
  }
}

module.exports = { GameManager, GamePhase, getRandomWord };
