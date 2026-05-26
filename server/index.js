/**
 * 服务器主入口文件
 * 使用Express + Socket.io构建实时在线多人你画我猜游戏
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const { RoomManager } = require('./game/room');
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

    if (room.status !== 'waiting') {
      socket.emit('error', { message: '游戏已开始，无法加入' });
      return;
    }

    const existing = room.players.find(p => p.id === playerId);
    if (existing) {
      existing.socketId = socket.id;
      socket.join(roomId);
      socket.join(playerId);
      currentRoomId = roomId;
      currentPlayerId = playerId;

      socket.emit('room:joined', {
        room: room.getPublicInfo(),
        playerId: playerId
      });

      io.to(roomId).emit('player:joined', {
        player: { id: playerId, name: existing.name, avatar: existing.avatar, score: existing.score },
        players: room.players
      });

      console.log(`玩家 ${playerName} 重新连接房间 ${roomId}`);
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
    gameManager.handleGuess(roomId, currentPlayerId, message);
  });

  socket.on('emoji:send', ({ roomId, emoji }) => {
    gameManager.sendMessage(roomId, currentPlayerId, emoji, 'emoji');
  });

  socket.on('message:send', ({ roomId, message }) => {
    const room = roomManager.getRoom(roomId);
    if (!room || room.status !== 'waiting') return;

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
        const removed = room.removePlayer(currentPlayerId);
        
        if (removed) {
          io.to(currentRoomId).emit('player:left', {
            playerId: currentPlayerId,
            playerName: removed.name,
            players: room.players
          });

          if (room.isEmpty()) {
            roomManager.removeRoom(currentRoomId);
          } else if (room.hostId === currentPlayerId) {
            room.hostId = room.players[0].id;
            io.to(currentRoomId).emit('host:changed', {
              hostId: room.hostId,
              hostName: room.players[0].name
            });
          }
        }
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`🚀 服务器运行在 http://localhost:${PORT}`);
});
