/**
 * 服务器主入口文件
 * 使用Express + Socket.io构建实时在线多人你画我猜游戏
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const { RoomManager, RoomStatus, RoundPhase } = require('./game/room');
const { GameManager } = require('./game/game');

require('dotenv').config();

const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const roomManager = new RoomManager();
const gameManager = new GameManager(roomManager, io);

setInterval(() => {
  roomManager.cleanup();
}, 60000);

/**
 * HTTP API 路由
 */

app.get('/api/rooms', (req, res) => {
  res.json({ rooms: roomManager.getWaitingRooms() });
});

app.get('/api/rooms/:roomId', (req, res) => {
  const room = roomManager.getRoom(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: '房间不存在' });
  }
  res.json({ room: room.getPublicInfo() });
});

app.post('/api/rooms', (req, res) => {
  const { hostId, hostName, roomName, maxPlayers, totalRounds, roundDuration, avatar } = req.body;
  
  if (!hostId || !hostName) {
    return res.status(400).json({ error: '缺少必要参数' });
  }

  const room = roomManager.createRoom({
    hostId,
    hostName,
    roomName,
    maxPlayers,
    totalRounds,
    roundDuration,
    avatar
  });

  res.status(201).json({ room: room.getPublicInfo() });
});

app.get('/api/scoreboard', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { rows } = await pool.query(
      'SELECT user_id, user_name, SUM(score) AS total_score, COUNT(*) AS games, SUM(CASE WHEN rank_position = 1 THEN 1 ELSE 0 END) AS wins FROM score_board GROUP BY user_id, user_name ORDER BY total_score DESC LIMIT 50'
    );
    res.json({ rankings: rows });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用，无法获取积分榜', rankings: [] });
  }
});

app.get('/api/scoreboard/:userId', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { rows } = await pool.query(
      'SELECT * FROM user_profiles WHERE user_id = $1',
      [req.params.userId]
    );
    res.json({ profile: rows[0] || null });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', profile: null });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { rows } = await pool.query(
      'SELECT rh.*, COUNT(sb.id) AS players FROM room_history rh LEFT JOIN score_board sb ON rh.room_id = sb.room_id GROUP BY rh.id ORDER BY rh.created_at DESC LIMIT 20'
    );
    res.json({ history: rows });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', history: [] });
  }
});

app.get('/api/gallery/rooms', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { rows } = await pool.query(`
      SELECT 
        rh.room_id, 
        rh.room_name, 
        rh.total_rounds,
        rh.finished_at,
        COUNT(dh.id) AS drawing_count,
        array_agg(DISTINCT dh.drawer_name) AS drawers
      FROM room_history rh
      INNER JOIN drawing_history dh ON rh.room_id = dh.room_id
      WHERE rh.status = 'finished'
      GROUP BY rh.room_id, rh.room_name, rh.total_rounds, rh.finished_at
      ORDER BY rh.finished_at DESC
      LIMIT 50
    `);
    res.json({ rooms: rows });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', rooms: [] });
  }
});

app.get('/api/gallery/room/:roomId', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { roomId } = req.params;
    
    const { rows } = await pool.query(`
      SELECT 
        dh.id,
        dh.room_id,
        dh.round_number,
        dh.drawer_id,
        dh.drawer_name,
        dh.word,
        dh.category,
        dh.created_at,
        jsonb_array_length(dh.stroke_data->'strokes') AS stroke_count,
        jsonb_array_length(dh.stroke_data->'correctGuessers') AS correct_guesser_count,
        (dh.stroke_data->'correctGuessers') AS correct_guessers
      FROM drawing_history dh
      WHERE dh.room_id = $1
      ORDER BY dh.round_number ASC
    `, [roomId]);
    
    res.json({ drawings: rows });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', drawings: [] });
  }
});

app.get('/api/gallery/drawing/:id', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const { id } = req.params;
    
    const { rows } = await pool.query(`
      SELECT 
        dh.id,
        dh.room_id,
        dh.round_number,
        dh.drawer_id,
        dh.drawer_name,
        dh.word,
        dh.category,
        dh.stroke_data,
        dh.created_at,
        rh.room_name
      FROM drawing_history dh
      LEFT JOIN room_history rh ON dh.room_id = rh.room_id
      WHERE dh.id = $1
    `, [id]);
    
    if (rows.length === 0) {
      return res.status(404).json({ error: '画作不存在' });
    }
    
    res.json({ drawing: rows[0] });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', drawing: null });
  }
});

app.get('/api/gallery/drawings', async (req, res) => {
  try {
    const pool = require('./db/pool');
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    
    const { rows } = await pool.query(`
      SELECT 
        dh.id,
        dh.room_id,
        dh.round_number,
        dh.drawer_id,
        dh.drawer_name,
        dh.word,
        dh.category,
        dh.created_at,
        jsonb_array_length(dh.stroke_data->'strokes') AS stroke_count,
        jsonb_array_length(dh.stroke_data->'correctGuessers') AS correct_guesser_count,
        rh.room_name
      FROM drawing_history dh
      LEFT JOIN room_history rh ON dh.room_id = rh.room_id
      ORDER BY dh.created_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, offset]);
    
    const countResult = await pool.query('SELECT COUNT(*) FROM drawing_history');
    const total = parseInt(countResult.rows[0].count);
    
    res.json({ 
      drawings: rows, 
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (e) {
    res.status(503).json({ error: '数据库未启用', drawings: [], pagination: null });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

/**
 * Socket.io 事件处理
 */

io.on('connection', (socket) => {
  console.log('玩家连接:', socket.id);

  let currentRoomId = null;
  let currentPlayerId = null;

  socket.on('room:join', ({ roomId, playerId, playerName, avatar }) => {
    const room = roomManager.getRoom(roomId);
    if (!room) {
      socket.emit('error', { message: '房间不存在' });
      return;
    }

    const existing = room.players.find(p => p.id === playerId);
    if (existing) {
      room.cancelDisconnect(playerId);
      existing.socketId = socket.id;
      socket.join(roomId);
      socket.join(playerId);
      currentRoomId = roomId;
      currentPlayerId = playerId;

      socket.emit('room:joined', {
        room: room.getPublicInfo(),
        playerId: playerId
      });

      if (room.status === RoomStatus.PLAYING) {
        const elapsed = Math.floor((Date.now() - room.roundStartTime) / 1000);
        const remaining = Math.max(0, room.roundDuration - elapsed);
        const isCurrentDrawer = room.currentDrawer && room.currentDrawer.id === playerId;

        // #region debug-point H1:reconnect-check-phase
        (()=>{const fs=require('fs'),p='.dbg/round-end-reconnect-bug.env';let u='http://127.0.0.1:7778/event',s='round-end-reconnect-bug';try{const e=fs.readFileSync(p,'utf8');u=e.match(/DEBUG_SERVER_URL=(.+)/)?.[1]||u;s=e.match(/DEBUG_SESSION_ID=(.+)/)?.[1]||s}catch{}fetch(u,{method:'POST',body:JSON.stringify({sessionId:s,runId:'post',hypothesisId:'H1',location:'server/index.js:274',msg:'[DEBUG] Reconnect handling with fix',data:{roomStatus:room.status,roundPhase:room.roundPhase,currentRound:room.currentRound,remaining,playerId}})}).catch(()=>{})})();
        // #endregion

        if (room.roundPhase === RoundPhase.SHOWING) {
          // #region debug-point H4:showing-phase-reconnect
          (()=>{const fs=require('fs'),p='.dbg/round-end-reconnect-bug.env';let u='http://127.0.0.1:7778/event',s='round-end-reconnect-bug';try{const e=fs.readFileSync(p,'utf8');u=e.match(/DEBUG_SERVER_URL=(.+)/)?.[1]||u;s=e.match(/DEBUG_SESSION_ID=(.+)/)?.[1]||s}catch{}fetch(u,{method:'POST',body:JSON.stringify({sessionId:s,runId:'post',hypothesisId:'H4',location:'server/index.js:285',msg:'[DEBUG] SHOWING phase detected, sending correct data',data:{roundPhase:room.roundPhase,currentWord:room.currentWord}})}).catch(()=>{})})();
          // #endregion

          socket.emit('round:end', {
            round: room.currentRound,
            correctAnswer: room.currentWord,
            reason: 'reconnect',
            scores: room.getScoreRankings(),
            guessedPlayers: Array.from(room.guessedPlayers),
            roundPhase: room.roundPhase
          });
        } else {
          socket.emit('game:reconnect', {
            round: room.currentRound,
            totalRounds: room.totalRounds,
            drawer: room.currentDrawer,
            word: isCurrentDrawer ? room.currentWord : '',
            wordLength: room.currentWord ? room.currentWord.length : 0,
            duration: room.roundDuration,
            remaining: remaining,
            guessedPlayers: Array.from(room.guessedPlayers),
            scores: room.scores,
            drawHistory: room.drawHistory,
            roundPhase: room.roundPhase
          });
        }
      }

      io.to(roomId).emit('player:reconnected', {
        player: { id: playerId, name: existing.name, avatar: existing.avatar, score: existing.score },
        players: room.players
      });

      console.log(`玩家 ${playerName} 重新连接房间 ${roomId}`);
      return;
    }

    if (room.status !== 'waiting') {
      socket.emit('error', { message: '游戏已开始，无法加入' });
      return;
    }

    const nameTaken = room.players.some(p => p.name === playerName);
    if (nameTaken) {
      socket.emit('error', { message: '房间已满或已存在同名玩家' });
      return;
    }

    const success = room.addPlayer({ id: playerId, name: playerName, avatar, socketId: socket.id });
    if (!success) {
      socket.emit('error', { message: '房间已满或已存在同名玩家' });
      return;
    }

    socket.join(roomId);
    socket.join(playerId);
    currentRoomId = roomId;
    currentPlayerId = playerId;

    socket.emit('room:joined', {
      room: room.getPublicInfo(),
      playerId: playerId
    });

    io.to(roomId).emit('player:joined', {
      player: { id: playerId, name: playerName, avatar, score: 0 },
      players: room.players
    });

    console.log(`玩家 ${playerName} 加入房间 ${roomId}`);
  });

  socket.on('room:leave', ({ roomId, playerId }) => {
    const room = roomManager.getRoom(roomId);
    if (!room) return;

    const pid = playerId || currentPlayerId;
    const removed = room.removePlayer(pid);
    socket.leave(roomId);

    if (removed) {
      io.to(roomId).emit('player:left', {
        playerId: pid,
        playerName: removed.name,
        players: room.players
      });

      if (room.isEmpty()) {
        gameManager.clearTimer(roomId);
        roomManager.removeRoom(roomId);
      } else if (room.hostId === pid) {
        room.hostId = room.players[0].id;
        io.to(roomId).emit('host:changed', {
          hostId: room.hostId,
          hostName: room.players[0].name
        });
      }

      console.log(`玩家 ${pid} 离开房间 ${roomId}`);
    }

    currentRoomId = null;
    currentPlayerId = null;
  });

  socket.on('game:start', ({ roomId, playerId }) => {
    const room = roomManager.getRoom(roomId);
    if (!room) return;

    const pid = playerId || currentPlayerId;
    if (room.hostId !== pid) {
      socket.emit('error', { message: '只有房主可以开始游戏' });
      return;
    }

    const success = gameManager.startGame(roomId);
    if (!success) {
      socket.emit('error', { message: '无法开始游戏，至少需要2名玩家' });
    }
  });

  socket.on('canvas:draw', ({ roomId, data }) => {
    gameManager.broadcastCanvas(roomId, currentPlayerId, data);
  });

  socket.on('canvas:clear', ({ roomId }) => {
    gameManager.clearCanvas(roomId, currentPlayerId);
  });

  socket.on('chat:send', ({ roomId, message }) => {
    const room = roomManager.getRoom(roomId);
    if (!room) return;
    if (!currentPlayerId) return;

    const player = room.players.find(p => p.id === currentPlayerId);
    if (!player) return;

    if (room.status === RoomStatus.PLAYING && room.roundPhase === RoundPhase.DRAWING) {
      gameManager.handleGuess(roomId, currentPlayerId, message);
    } else {
      io.to(roomId).emit('message:receive', {
        playerId: currentPlayerId,
        playerName: player.name,
        message: message,
        type: 'chat',
        timestamp: Date.now()
      });
    }
  });

  socket.on('emoji:send', ({ roomId, emoji }) => {
    gameManager.sendMessage(roomId, currentPlayerId, emoji, 'emoji');
  });

  socket.on('message:send', ({ roomId, message }) => {
    const room = roomManager.getRoom(roomId);
    if (!room) return;
    if (!currentPlayerId) return;
    if (room.status === RoomStatus.PLAYING) return;

    const player = room.players.find(p => p.id === currentPlayerId);
    if (!player) return;

    io.to(roomId).emit('message:receive', {
      playerId: currentPlayerId,
      playerName: player.name,
      message: message,
      type: 'chat',
      timestamp: Date.now()
    });
  });

  socket.on('disconnect', () => {
    console.log('玩家断开连接:', socket.id);
    
    if (currentRoomId) {
      const room = roomManager.getRoom(currentRoomId);
      if (room) {
        const isDrawer = room.currentDrawer && room.currentDrawer.id === currentPlayerId;
        const pid = currentPlayerId;
        const rid = currentRoomId;

        room.cancelDisconnect(pid);

        const player = room.players.find(p => p.id === pid);
        if (player) {
          player.socketId = null;
        }

        const timeout = setTimeout(() => {
          const r = roomManager.getRoom(rid);
          if (!r) return;

          const wasDrawer = r.currentDrawer && r.currentDrawer.id === pid;
          const removed = r.removePlayer(pid);

          if (removed) {
            io.to(rid).emit('player:left', {
              playerId: pid,
              playerName: removed.name,
              players: r.players
            });

            if (r.isEmpty()) {
              gameManager.clearTimer(rid);
              roomManager.removeRoom(rid);
            } else if (r.hostId === pid) {
              r.hostId = r.players[0].id;
              io.to(rid).emit('host:changed', {
                hostId: r.hostId,
                hostName: r.players[0].name
              });
            }

            if (!r.isEmpty() && r.status === 'playing' && wasDrawer) {
              gameManager.clearTimer(rid);
              gameManager.endRound(rid, 'drawer_left');
            }
          }

          r.disconnectTimeouts.delete(pid);
        }, 30000);

        room.disconnectTimeouts.set(pid, timeout);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 服务器运行在 http://localhost:${PORT}`);
});
