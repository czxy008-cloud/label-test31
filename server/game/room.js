/**
 * 游戏房间管理模块
 * 负责房间的创建、加入、离开、销毁等操作
 */

const { v4: uuidv4 } = require('uuid');

/**
 * 房间状态枚举
 */
const RoomStatus = {
  WAITING: 'waiting',
  PLAYING: 'playing',
  FINISHED: 'finished'
};

/**
 * 回合阶段枚举
 */
const RoundPhase = {
  DRAWING: 'drawing',
  SHOWING: 'showing'
};

/**
 * 房间类
 */
class Room {
  /**
   * 创建房间
   * @param {Object} config - 房间配置
   * @param {string} config.hostId - 房主ID
   * @param {string} config.hostName - 房主名称
   * @param {string} config.roomName - 房间名称
   * @param {number} config.maxPlayers - 最大玩家数
   * @param {number} config.totalRounds - 总回合数
   * @param {number} config.roundDuration - 每轮时长(秒)
   */
  constructor(config) {
    this.id = uuidv4().slice(0, 8);
    this.name = config.roomName || `房间-${uuidv4().slice(0, 4)}`;
    this.hostId = config.hostId;
    this.maxPlayers = config.maxPlayers || 6;
    this.totalRounds = config.totalRounds || 5;
    this.roundDuration = config.roundDuration || 60;
    this.status = RoomStatus.WAITING;
    this.currentRound = 0;
    this.currentDrawer = null;
    this.currentWord = null;
    this.players = [];
    this.scores = {};
    this.guessedPlayers = new Set();
    this.drawHistory = [];
    this.correctGuesses = [];
    this.roundStartTime = null;
    this.roundPhase = RoundPhase.DRAWING;
    this.createdAt = Date.now();
    this.disconnectTimeouts = new Map();
  }

  /**
   * 获取房间公共信息
   */
  getPublicInfo() {
    // #region debug-point H2:get-public-info
    (()=>{const fs=require('fs'),p='.dbg/round-end-reconnect-bug.env';let u='http://127.0.0.1:7778/event',s='round-end-reconnect-bug';try{const e=fs.readFileSync(p,'utf8');u=e.match(/DEBUG_SERVER_URL=(.+)/)?.[1]||u;s=e.match(/DEBUG_SESSION_ID=(.+)/)?.[1]||s}catch{}fetch(u,{method:'POST',body:JSON.stringify({sessionId:s,runId:'pre',hypothesisId:'H2',location:'room.js:64',msg:'[DEBUG] getPublicInfo called',data:{status:this.status,roundPhase:this.roundPhase,currentRound:this.currentRound,includingRoundPhase:false}})}).catch(()=>{})})();
    // #endregion
    return {
      id: this.id,
      name: this.name,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      totalRounds: this.totalRounds,
      roundDuration: this.roundDuration,
      status: this.status,
      currentRound: this.currentRound,
      currentDrawer: this.currentDrawer,
      currentWord: this.currentWord ? this.currentWord.length : null,
      playerCount: this.players.length,
      players: this.players,
      scores: this.scores,
      roundPhase: this.roundPhase
    };
  }

  /**
   * 添加玩家
   * @param {Object} player - 玩家信息
   * @returns {boolean} 是否成功
   */
  addPlayer(player) {
    if (this.players.length >= this.maxPlayers) {
      return false;
    }
    if (this.players.find(p => p.id === player.id)) {
      return false;
    }
    this.players.push({
      id: player.id,
      name: player.name,
      avatar: player.avatar || null,
      score: 0
    });
    this.scores[player.id] = 0;
    return true;
  }

  /**
   * 移除玩家
   * @param {string} playerId - 玩家ID
   * @returns {Object|null} 被移除的玩家或null
   */
  removePlayer(playerId) {
    const index = this.players.findIndex(p => p.id === playerId);
    if (index === -1) return null;
    const [removed] = this.players.splice(index, 1);
    delete this.scores[playerId];
    return removed;
  }

  /**
   * 检查玩家是否在房间内
   */
  hasPlayer(playerId) {
    return this.players.some(p => p.id === playerId);
  }

  /**
   * 增加玩家分数
   */
  addScore(playerId, score) {
    if (this.scores[playerId] !== undefined) {
      this.scores[playerId] += score;
      const player = this.players.find(p => p.id === playerId);
      if (player) {
        player.score = this.scores[playerId];
      }
    }
  }

  /**
   * 获取分数排名
   */
  getScoreRankings() {
    return this.players
      .slice()
      .sort((a, b) => b.score - a.score)
      .map((player, index) => ({
        rank: index + 1,
        playerId: player.id,
        playerName: player.name,
        score: player.score
      }));
  }

  /**
   * 标记玩家已猜对
   */
  markGuessed(playerId) {
    this.guessedPlayers.add(playerId);
  }

  /**
   * 记录正确猜测的详细信息
   */
  recordCorrectGuess(playerId, playerName, score, timestamp) {
    this.correctGuesses.push({
      playerId,
      playerName,
      score,
      timestamp: timestamp || Date.now(),
      order: this.correctGuesses.length + 1
    });
  }

  /**
   * 重置本轮猜测记录
   */
  resetRound() {
    this.guessedPlayers.clear();
    this.drawHistory = [];
    this.correctGuesses = [];
    this.currentWord = null;
    this.currentDrawer = null;
    this.roundStartTime = null;
    this.roundPhase = RoundPhase.DRAWING;
  }

  /**
   * 判断房间是否为空
   */
  isEmpty() {
    return this.players.length === 0;
  }

  cancelDisconnect(playerId) {
    if (this.disconnectTimeouts.has(playerId)) {
      clearTimeout(this.disconnectTimeouts.get(playerId));
      this.disconnectTimeouts.delete(playerId);
    }
  }
}

/**
 * 房间管理器
 */
class RoomManager {
  constructor() {
    this.rooms = new Map();
  }

  /**
   * 创建房间
   * @param {Object} config - 房间配置
   * @returns {Room} 创建的房间
   */
  createRoom(config) {
    const room = new Room(config);
    room.addPlayer({ id: config.hostId, name: config.hostName, avatar: config.avatar });
    this.rooms.set(room.id, room);
    return room;
  }

  /**
   * 获取房间
   */
  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  /**
   * 删除房间
   */
  removeRoom(roomId) {
    this.rooms.delete(roomId);
  }

  /**
   * 获取所有等待中的房间
   */
  getWaitingRooms() {
    return Array.from(this.rooms.values())
      .filter(room => room.status === RoomStatus.WAITING)
      .map(room => room.getPublicInfo());
  }

  /**
   * 清理空房间
   */
  cleanup() {
    for (const [roomId, room] of this.rooms) {
      if (room.isEmpty() && Date.now() - room.createdAt > 300000) {
        this.rooms.delete(roomId);
      }
    }
  }
}

module.exports = { Room, RoomManager, RoomStatus, RoundPhase };
