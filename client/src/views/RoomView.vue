<template>
  <div class="room">
    <div class="room-header">
      <div class="header-left">
        <button class="btn btn-secondary" @click="goBack">
          ← 返回
        </button>
        <h1 class="room-title">{{ roomInfo?.name || '加载中...' }}</h1>
      </div>
      
      <div class="header-center">
        <div class="game-status" v-if="gamePhase === 'waiting'">
          <span class="status-waiting">等待开始</span>
          <span class="players-count">{{ players.length }}/{{ roomInfo?.maxPlayers }}</span>
        </div>
        
        <div class="game-status" v-else-if="gamePhase === 'drawing'">
          <span class="round-info">第 {{ currentRound }}/{{ roomInfo?.totalRounds }} 回合</span>
          <div class="timer">
            <span class="timer-icon">⏱️</span>
            <span :class="{ 'timer-warning': timer <= 10 }">{{ timer }}s</span>
          </div>
        </div>
        
        <div class="game-status" v-else-if="gamePhase === 'round_end'">
          <span class="status-round-end">回合结束</span>
        </div>
        
        <div class="game-status" v-else-if="gamePhase === 'game_end'">
          <span class="status-game-end">游戏结束</span>
        </div>
      </div>
      
      <div class="header-right">
        <button 
          v-if="isHostRef && (gamePhase === 'waiting' || gamePhase === 'game_end')"
          class="btn btn-primary"
          :disabled="players.length < 2"
          @click="startGame"
        >
          🎮 {{ gamePhase === 'game_end' ? '再来一局' : '开始游戏' }}
        </button>
      </div>
    </div>

    <div class="room-content">
      <div class="left-panel">
        <div class="players-panel card">
          <h3>玩家列表</h3>
          <div class="players-list">
            <div 
              v-for="player in players" 
              :key="player.id" 
              class="player-item"
              :class="{ 
                'is-drawer': gamePhase === 'drawing' && currentDrawer?.id === player.id,
                'is-host': roomInfo?.hostId === player.id,
                'is-me': player.id === playerId
              }"
            >
              <div class="player-avatar">
                <div class="avatar-placeholder">{{ player.name.charAt(0) }}</div>
                <span class="host-badge" v-if="roomInfo?.hostId === player.id">👑</span>
              </div>
              <div class="player-info">
                <span class="player-name">{{ player.name }}</span>
                <span v-if="gamePhase !== 'waiting'" class="player-score">{{ player.score }} 分</span>
              </div>
              <div class="player-status" v-if="gamePhase === 'drawing'">
                <span v-if="guessedPlayers.includes(player.id)" class="status-correct">✓</span>
                <span v-else-if="currentDrawer?.id === player.id" class="status-drawing">🎨</span>
              </div>
            </div>
          </div>
        </div>
        
        <div class="score-panel card" v-if="gamePhase !== 'waiting'">
          <h3>积分排名</h3>
          <div class="score-list">
            <div 
              v-for="(player, index) in sortedPlayers" 
              :key="player.id" 
              class="score-item"
            >
              <span class="rank">{{ index + 1 }}</span>
              <span class="name">{{ player.name }}</span>
              <span class="score">{{ player.score }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="center-panel">
        <div class="canvas-container" v-if="gamePhase === 'drawing'">
          <canvas 
            ref="canvasRef"
            class="game-canvas"
            @mousedown="startDrawing"
            @mousemove="draw"
            @mouseup="stopDrawing"
            @mouseleave="stopDrawing"
            @touchstart.prevent="handleTouchStart"
            @touchmove.prevent="handleTouchMove"
            @touchend="stopDrawing"
          ></canvas>
          
          <div class="word-hint" v-if="isDrawer">
            <span class="hint-label">你画的是：</span>
            <span class="hint-word">{{ currentWord }}</span>
          </div>
          <div class="word-hint" v-else>
            <span class="hint-label">提示：</span>
            <span class="hint-word">{{ wordHint }}</span>
          </div>
        </div>
        
        <div class="canvas-container" v-else-if="gamePhase === 'round_end'">
          <div class="round-result">
            <h2>回合结束</h2>
            <p class="correct-answer">正确答案：<span>{{ roundEndData?.correctAnswer }}</span></p>
            <p class="round-reason" v-if="roundEndData?.reason === 'timeout'">⏰ 时间到！</p>
            <p class="round-reason" v-else-if="roundEndData?.reason === 'all_guessed'">🎉 所有人都猜对了！</p>
          </div>
        </div>
        
        <div class="canvas-container" v-else-if="gamePhase === 'game_end'">
          <div class="game-result">
            <h2>🎉 游戏结束！</h2>
            <div class="final-rankings">
              <div 
                v-for="(player, index) in gameEndRankings" 
                :key="player.playerId" 
                class="ranking-item"
                :class="`rank-${index + 1}`"
              >
                <span class="rank-medal">
                  {{ index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : index + 1 }}
                </span>
                <span class="rank-name">{{ player.playerName }}</span>
                <span class="rank-score">{{ player.score }} 分</span>
              </div>
            </div>
          </div>
        </div>
        
        <div class="canvas-container" v-else-if="gamePhase === 'waiting'">
          <div class="waiting-hall">
            <h2>等待大厅</h2>
            <p class="waiting-tip">等待玩家加入和房主开始游戏...</p>
            <div class="waiting-players">
              <div 
                v-for="player in players" 
                :key="player.id" 
                class="waiting-player"
              >
                <div class="waiting-avatar">{{ player.name.charAt(0) }}</div>
                <span>{{ player.name }}</span>
                <span class="ready-icon" v-if="roomInfo?.hostId === player.id">👑</span>
              </div>
            </div>
          </div>
        </div>
        
        <div class="drawing-tools" v-if="isDrawer && gamePhase === 'drawing'">
          <div class="colors">
            <button 
              v-for="color in colors" 
              :key="color" 
              class="color-btn"
              :class="{ active: currentColor === color }"
              :style="{ backgroundColor: color }"
              @click="currentColor = color"
            ></button>
          </div>
          <div class="sizes">
            <button 
              v-for="size in brushSizes" 
              :key="size"
              class="size-btn"
              :class="{ active: currentSize === size }"
              @click="currentSize = size"
            >
              <span :style="{ width: size + 'px', height: size + 'px' }"></span>
            </button>
          </div>
          <button class="btn btn-secondary" @click="clearCanvas">🗑️ 清空</button>
        </div>
      </div>

      <div class="right-panel">
        <div class="chat-container card">
          <h3>聊天/猜词</h3>
          
          <div class="messages" ref="messagesRef">
            <div 
              v-for="(msg, index) in messages" 
              :key="index" 
              class="message"
              :class="[
                msg.type === 'system' ? 'message-system' : '',
                msg.type === 'correct' ? 'message-correct' : '',
                msg.type === 'emoji' ? 'message-emoji' : '',
                msg.playerId === playerId ? 'message-self' : ''
              ]"
            >
              <span class="msg-name" v-if="msg.playerName">{{ msg.playerName }}:</span>
              <span class="msg-content">{{ msg.message }}</span>
            </div>
          </div>
          
          <div class="chat-input">
            <input 
              v-model="chatInput" 
              class="input"
              :placeholder="gamePhase === 'drawing' ? '输入猜测或聊天内容...' : '输入聊天内容...'"
              @keyup.enter="sendMessage"
            />
            <button 
              class="btn btn-primary"
              @click="sendMessage"
            >
              发送
            </button>
          </div>
          
          <div class="emoji-bar">
            <button 
              v-for="emoji in emojis" 
              :key="emoji" 
              class="emoji-btn"
              @click="sendEmoji(emoji)"
            >
              {{ emoji }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { io } from 'socket.io-client'

const route = useRoute()
const router = useRouter()

const playerId = ref(localStorage.getItem('playerId') || '')
const playerName = ref(localStorage.getItem('playerName') || '')

const socket = ref(null)
const canvasRef = ref(null)
const messagesRef = ref(null)

const roomInfo = ref(null)
const players = ref([])
const gamePhase = ref('waiting')
const isHostRef = ref(false)
const currentRound = ref(0)
const timer = ref(60)
const currentDrawer = ref(null)
const currentWord = ref('')
const wordLength = ref(0)
const guessedPlayers = ref([])
const roundEndData = ref(null)
const gameEndRankings = ref([])
const messages = ref([])
const chatInput = ref('')

const isDrawing = ref(false)
const lastX = ref(0)
const lastY = ref(0)
const currentColor = ref('#000000')
const currentSize = ref(3)

const colors = ['#000000', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#ffffff']
const brushSizes = [2, 4, 6, 8, 12]
const emojis = ['😂', '👏', '❤️', '👍', '🎉', '🤔', '😮', '💯']

const isDrawer = computed(() => currentDrawer.value?.id === playerId.value)

const sortedPlayers = computed(() => {
  return [...players.value].sort((a, b) => b.score - a.score)
})

const wordHint = computed(() => {
  if (wordLength.value > 0) {
    return new Array(wordLength.value).fill('_').join(' ')
  }
  return ''
})

let ctx = null

const CANVAS_WIDTH = 800
const CANVAS_HEIGHT = 600

const initCanvas = () => {
  if (!canvasRef.value) return
  const canvas = canvasRef.value
  canvas.width = CANVAS_WIDTH
  canvas.height = CANVAS_HEIGHT
  ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
}

const startDrawing = (e) => {
  if (!isDrawer.value || !ctx) return
  isDrawing.value = true
  const rect = canvasRef.value.getBoundingClientRect()
  const scaleX = canvasRef.value.width / rect.width
  const scaleY = canvasRef.value.height / rect.height
  lastX.value = (e.clientX - rect.left) * scaleX
  lastY.value = (e.clientY - rect.top) * scaleY
}

const handleTouchStart = (e) => {
  if (!isDrawer.value || !ctx) return
  const touch = e.touches[0]
  const rect = canvasRef.value.getBoundingClientRect()
  const scaleX = canvasRef.value.width / rect.width
  const scaleY = canvasRef.value.height / rect.height
  isDrawing.value = true
  lastX.value = (touch.clientX - rect.left) * scaleX
  lastY.value = (touch.clientY - rect.top) * scaleY
}

const draw = (e) => {
  if (!isDrawing.value || !isDrawer.value || !ctx) return
  
  const rect = canvasRef.value.getBoundingClientRect()
  const scaleX = canvasRef.value.width / rect.width
  const scaleY = canvasRef.value.height / rect.height
  const x = (e.clientX - rect.left) * scaleX
  const y = (e.clientY - rect.top) * scaleY
  
  ctx.beginPath()
  ctx.moveTo(lastX.value, lastY.value)
  ctx.lineTo(x, y)
  ctx.strokeStyle = currentColor.value
  ctx.lineWidth = currentSize.value
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
  
  socket.value.emit('canvas:draw', {
    roomId: route.params.roomId,
    data: {
      type: 'line',
      fromX: lastX.value / canvasRef.value.width,
      fromY: lastY.value / canvasRef.value.height,
      toX: x / canvasRef.value.width,
      toY: y / canvasRef.value.height,
      color: currentColor.value,
      size: currentSize.value,
      timestamp: Date.now()
    }
  })
  
  lastX.value = x
  lastY.value = y
}

const handleTouchMove = (e) => {
  if (!isDrawing.value || !isDrawer.value || !ctx) return
  
  const touch = e.touches[0]
  const rect = canvasRef.value.getBoundingClientRect()
  const scaleX = canvasRef.value.width / rect.width
  const scaleY = canvasRef.value.height / rect.height
  const x = (touch.clientX - rect.left) * scaleX
  const y = (touch.clientY - rect.top) * scaleY
  
  ctx.beginPath()
  ctx.moveTo(lastX.value, lastY.value)
  ctx.lineTo(x, y)
  ctx.strokeStyle = currentColor.value
  ctx.lineWidth = currentSize.value
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
  
  socket.value.emit('canvas:draw', {
    roomId: route.params.roomId,
    data: {
      type: 'line',
      fromX: lastX.value / canvasRef.value.width,
      fromY: lastY.value / canvasRef.value.height,
      toX: x / canvasRef.value.width,
      toY: y / canvasRef.value.height,
      color: currentColor.value,
      size: currentSize.value,
      timestamp: Date.now()
    }
  })
  
  lastX.value = x
  lastY.value = y
}

const stopDrawing = () => {
  isDrawing.value = false
}

const clearCanvas = () => {
  if (!ctx) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
  socket.value.emit('canvas:clear', { roomId: route.params.roomId })
}

const drawRemote = (data) => {
  if (!ctx || !canvasRef.value) return
  
  if (data.type === 'clear') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
    return
  }
  
  ctx.beginPath()
  ctx.moveTo(
    data.fromX * canvasRef.value.width,
    data.fromY * canvasRef.value.height
  )
  ctx.lineTo(
    data.toX * canvasRef.value.width,
    data.toY * canvasRef.value.height
  )
  ctx.strokeStyle = data.color
  ctx.lineWidth = data.size
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
}

const addMessage = (msg) => {
  messages.value.push(msg)
  nextTick(() => {
    if (messagesRef.value) {
      messagesRef.value.scrollTop = messagesRef.value.scrollHeight
    }
  })
}

const sendMessage = () => {
  if (!chatInput.value.trim() || !socket.value) return
  
  socket.value.emit('chat:send', {
    roomId: route.params.roomId,
    message: chatInput.value
  })
  
  chatInput.value = ''
}

const sendEmoji = (emoji) => {
  if (!socket.value) return
  socket.value.emit('emoji:send', { roomId: route.params.roomId, emoji })
}

const startGame = () => {
  if (socket.value) {
    socket.value.emit('game:start', { roomId: route.params.roomId, playerId: playerId.value })
  }
}

const setupSocket = () => {
  socket.value = io({
    transports: ['websocket', 'polling']
  })

  socket.value.on('connect', () => {
    socket.value.emit('room:join', {
      roomId: route.params.roomId,
      playerId: playerId.value,
      playerName: playerName.value
    })
  })

  socket.value.on('room:joined', (data) => {
    roomInfo.value = data.room
    players.value = data.room.players
    isHostRef.value = data.room.hostId === playerId.value

    // #region debug-point H2:room-joined-status
    fetch("http://127.0.0.1:7778/event",{method:"POST",body:JSON.stringify({sessionId:"round-end-reconnect-bug",runId:"post",hypothesisId:"H2",location:"RoomView.vue:484",msg:"[DEBUG] room:joined received with fix",data:{roomStatus:data.room.status,currentRound:data.room.currentRound,roundPhase:data.room.roundPhase,gamePhaseBefore:gamePhase.value}})}).catch(()=>{});
    // #endregion

    if (data.room.status === 'playing' && data.room.currentRound > 0) {
      if (data.room.roundPhase === 'showing') {
        // #region debug-point H2:room-joined-set-round-end
        fetch("http://127.0.0.1:7778/event",{method:"POST",body:JSON.stringify({sessionId:"round-end-reconnect-bug",runId:"post",hypothesisId:"H2",location:"RoomView.vue:490",msg:"[DEBUG] Setting gamePhase to round_end from room:joined",data:{roundPhase:data.room.roundPhase}})}).catch(()=>{});
        // #endregion
        gamePhase.value = 'round_end'
        currentRound.value = data.room.currentRound
      } else {
        // #region debug-point H2:room-joined-set-drawing
        fetch("http://127.0.0.1:7778/event",{method:"POST",body:JSON.stringify({sessionId:"round-end-reconnect-bug",runId:"post",hypothesisId:"H2",location:"RoomView.vue:490",msg:"[DEBUG] Setting gamePhase to drawing from room:joined",data:{roundPhase:data.room.roundPhase}})}).catch(()=>{});
        // #endregion
        gamePhase.value = 'drawing'
        currentRound.value = data.room.currentRound
        currentDrawer.value = data.room.currentDrawer
        wordLength.value = data.room.currentWord || 0
      }
    }
  })

  socket.value.on('game:reconnect', (data) => {
    // #region debug-point H3:game-reconnect-hardcoded
    fetch("http://127.0.0.1:7778/event",{method:"POST",body:JSON.stringify({sessionId:"round-end-reconnect-bug",runId:"post",hypothesisId:"H3",location:"RoomView.vue:504",msg:"[DEBUG] game:reconnect received with fix",data:{roundPhase:data.roundPhase,gamePhaseBefore:gamePhase.value,remaining:data.remaining}})}).catch(()=>{});
    // #endregion

    if (data.roundPhase === 'showing') {
      // #region debug-point H3:showing-phase-detected
      fetch("http://127.0.0.1:7778/event",{method:"POST",body:JSON.stringify({sessionId:"round-end-reconnect-bug",runId:"post",hypothesisId:"H3",location:"RoomView.vue:510",msg:"[DEBUG] SHOWING phase detected, setting round_end",data:{roundPhase:data.roundPhase}})}).catch(()=>{});
      // #endregion
      gamePhase.value = 'round_end'
      currentRound.value = data.round
    } else {
      gamePhase.value = 'drawing'
      currentRound.value = data.round
      currentDrawer.value = data.drawer
      guessedPlayers.value = data.guessedPlayers
      timer.value = data.remaining
      wordLength.value = data.wordLength
      currentWord.value = data.word || ''

      nextTick(() => {
        initCanvas()
        if (data.drawHistory && data.drawHistory.length > 0) {
          data.drawHistory.forEach(stroke => {
            drawRemote(stroke)
          })
        }
      })
    }
  })

  socket.value.on('room:info', (info) => {
    roomInfo.value = info
    players.value = info.players
    isHostRef.value = info.hostId === playerId.value
    
    if (info.status === 'waiting') {
      if (gamePhase.value !== 'waiting' && gamePhase.value !== 'game_end') {
        gamePhase.value = 'waiting'
        gameEndRankings.value = []
      }
      currentRound.value = 0
      currentDrawer.value = null
      currentWord.value = ''
      wordLength.value = 0
      guessedPlayers.value = []
      roundEndData.value = null
    }
  })

  socket.value.on('player:joined', (data) => {
    players.value = data.players
    addMessage({
      type: 'system',
      message: `🎮 ${data.player.name} 加入了房间`
    })
  })

  socket.value.on('player:reconnected', (data) => {
    players.value = data.players
    addMessage({
      type: 'system',
      message: `🔄 ${data.player.name} 重新连接了房间`
    })
  })

  socket.value.on('player:left', (data) => {
    players.value = data.players
    addMessage({
      type: 'system',
      message: `👋 ${data.playerName} 离开了房间`
    })
  })

  socket.value.on('host:changed', (data) => {
    if (roomInfo.value) {
      roomInfo.value.hostId = data.hostId
    }
    isHostRef.value = data.hostId === playerId.value
    addMessage({
      type: 'system',
      message: `👑 房主已变更为 ${data.hostName}`
    })
  })

  socket.value.on('game:start', (data) => {
    gamePhase.value = 'drawing'
    currentRound.value = data.currentRound
    players.value = data.players
    addMessage({
      type: 'system',
      message: '🎮 游戏开始！'
    })
  })

  socket.value.on('round:start', (data) => {
    gamePhase.value = 'drawing'
    currentRound.value = data.round
    currentDrawer.value = data.drawer
    guessedPlayers.value = []
    timer.value = data.duration
    wordLength.value = data.wordLength || 0
    currentWord.value = ''
    
    if (ctx && canvasRef.value) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
    }
    
    addMessage({
      type: 'system',
      message: `🔄 第 ${data.round} 回合开始！画师是 ${data.drawer.name}`
    })
  })

  socket.value.on('word:assign', (data) => {
    currentWord.value = data.word
  })

  socket.value.on('timer:tick', (data) => {
    timer.value = data.remaining
  })

  socket.value.on('canvas:draw', (data) => {
    if (data.drawerId !== playerId.value) {
      drawRemote(data)
    }
  })

  socket.value.on('canvas:clear', (data) => {
    if (data.drawerId !== playerId.value && ctx && canvasRef.value) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
    }
  })

  socket.value.on('guess:correct', (data) => {
    guessedPlayers.value.push(data.playerId)
    players.value = players.value.map(p => 
      p.id === data.playerId ? { ...p, score: data.scores[p.id] } : p
    )
    
    if (data.playerId === playerId.value) {
      addMessage({
        type: 'correct',
        message: '🎉 你猜对了！'
      })
    } else {
      addMessage({
        type: 'correct',
        message: `🎉 ${data.playerName} 猜对了！+${data.score}分`
      })
    }
  })

  socket.value.on('guess:wrong', (data) => {
    if (data.playerId !== playerId.value) {
      addMessage({
        type: 'chat',
        playerId: data.playerId,
        playerName: data.playerName,
        message: data.guess
      })
    }
  })

  socket.value.on('message:receive', (data) => {
    addMessage(data)
  })

  socket.value.on('round:end', (data) => {
    gamePhase.value = 'round_end'
    roundEndData.value = data
    addMessage({
      type: 'system',
      message: `⏰ 回合结束！正确答案是：${data.correctAnswer}`
    })
  })

  socket.value.on('game:end', (data) => {
    gamePhase.value = 'game_end'
    gameEndRankings.value = data.rankings
    currentRound.value = 0
    addMessage({
      type: 'system',
      message: '🏆 游戏结束！'
    })
  })

  socket.value.on('error', (data) => {
    alert(data.message)
    if (data.message === '房间不存在' || data.message === '游戏已开始，无法加入') {
      router.push('/')
    }
  })
}

onMounted(() => {
  if (!playerId.value || !playerName.value) {
    router.push('/')
    return
  }
  
  nextTick(() => {
    if (gamePhase.value === 'drawing') {
      initCanvas()
    }
  })
  
  setupSocket()
})

watch(gamePhase, (newPhase) => {
  if (newPhase === 'drawing') {
    nextTick(() => {
      initCanvas()
    })
  }
})

let isLeavingRoom = false

const leaveRoom = () => {
  if (socket.value) {
    isLeavingRoom = true
    socket.value.emit('room:leave', { roomId: route.params.roomId, playerId: playerId.value })
    socket.value.disconnect()
  }
}

const goBack = () => {
  leaveRoom()
  router.push('/')
}

onUnmounted(() => {
  if (socket.value && !isLeavingRoom) {
    socket.value.disconnect()
  }
})
</script>

<style scoped>
.room {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.room-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.room-title {
  font-size: 20px;
  font-weight: 600;
}

.game-status {
  display: flex;
  align-items: center;
  gap: 16px;
}

.status-waiting {
  color: var(--warning);
  font-weight: 500;
}

.players-count {
  color: var(--text-secondary);
  font-size: 14px;
}

.round-info {
  font-weight: 500;
}

.timer {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 18px;
  font-weight: 600;
  color: var(--success);
}

.timer-warning {
  color: var(--error);
  animation: pulse 1s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.status-round-end, .status-game-end {
  color: var(--primary-light);
  font-weight: 500;
}

.room-content {
  flex: 1;
  display: grid;
  grid-template-columns: 250px 1fr 300px;
  gap: 16px;
  padding: 16px;
  overflow: hidden;
}

@media (max-width: 1024px) {
  .room-content {
    grid-template-columns: 200px 1fr 250px;
  }
}

@media (max-width: 768px) {
  .room-content {
    grid-template-columns: 1fr;
    grid-template-rows: auto 1fr auto;
    overflow-y: auto;
  }
}

.left-panel, .right-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow: hidden;
}

.center-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  padding: 16px;
}

.card h3 {
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: 12px;
}

.players-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 300px;
  overflow-y: auto;
}

.player-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--bg-tertiary);
  border-radius: 8px;
  border: 2px solid transparent;
}

.player-item.is-drawer {
  border-color: var(--primary);
}

.player-item.is-host {
  border-color: var(--warning);
}

.player-item.is-me {
  background: rgba(99, 102, 241, 0.2);
}

.player-avatar {
  position: relative;
}

.avatar-placeholder {
  width: 36px;
  height: 36px;
  background: var(--primary);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}

.host-badge {
  position: absolute;
  bottom: -4px;
  right: -4px;
  font-size: 14px;
}

.player-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.player-name {
  font-size: 14px;
  font-weight: 500;
}

.player-score {
  font-size: 12px;
  color: var(--text-secondary);
}

.player-status {
  font-size: 16px;
}

.status-correct {
  color: var(--success);
}

.score-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.score-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.rank {
  width: 20px;
  font-weight: 600;
  color: var(--text-secondary);
}

.name {
  flex: 1;
}

.score {
  font-weight: 600;
  color: var(--primary-light);
}

.canvas-container {
  flex: 1;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.game-canvas {
  width: 100%;
  height: 100%;
  cursor: crosshair;
}

.word-hint {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--bg-tertiary);
  padding: 8px 16px;
  border-radius: 8px;
  display: flex;
  gap: 8px;
}

.hint-label {
  color: var(--text-secondary);
}

.hint-word {
  font-weight: 600;
  letter-spacing: 4px;
  font-size: 18px;
}

.drawing-tools {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 12px;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
}

.colors, .sizes {
  display: flex;
  gap: 8px;
}

.color-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
}

.color-btn.active {
  border-color: var(--primary);
  transform: scale(1.2);
}

.size-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid var(--border);
  background: var(--bg-tertiary);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}

.size-btn.active {
  border-color: var(--primary);
}

.size-btn span {
  background: var(--text-primary);
  border-radius: 50%;
}

.waiting-hall, .round-result, .game-result {
  text-align: center;
  padding: 40px;
}

.waiting-hall h2, .round-result h2, .game-result h2 {
  font-size: 24px;
  margin-bottom: 16px;
}

.waiting-tip {
  color: var(--text-secondary);
  margin-bottom: 24px;
}

.waiting-players {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
}

.waiting-player {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  background: var(--bg-tertiary);
  border-radius: 12px;
}

.waiting-avatar {
  width: 48px;
  height: 48px;
  background: var(--primary);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 18px;
}

.correct-answer {
  font-size: 18px;
  margin-bottom: 8px;
}

.correct-answer span {
  font-weight: 600;
  color: var(--primary-light);
}

.round-reason {
  color: var(--text-secondary);
}

.final-rankings {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 24px;
}

.ranking-item {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 24px;
  background: var(--bg-tertiary);
  border-radius: 12px;
}

.ranking-item.rank-1 {
  background: linear-gradient(135deg, #fbbf2420, #fbbf2440);
  border: 1px solid #fbbf24;
}

.ranking-item.rank-2 {
  background: linear-gradient(135deg, #94a3b820, #94a3b840);
  border: 1px solid #94a3b8;
}

.ranking-item.rank-3 {
  background: linear-gradient(135deg, #f9731620, #f9731640);
  border: 1px solid #f97316;
}

.rank-medal {
  font-size: 24px;
  min-width: 40px;
}

.rank-name {
  flex: 1;
  font-size: 16px;
  font-weight: 500;
}

.rank-score {
  font-weight: 600;
  color: var(--primary-light);
}

.chat-container {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.messages {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 12px;
  max-height: 400px;
}

.message {
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 14px;
  word-break: break-word;
}

.msg-name {
  font-weight: 500;
  margin-right: 8px;
}

.message-system {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  text-align: center;
  font-size: 12px;
}

.message-correct {
  background: rgba(16, 185, 129, 0.2);
  color: var(--success);
  text-align: center;
}

.message-emoji {
  text-align: center;
  font-size: 24px;
}

.message-self {
  background: rgba(99, 102, 241, 0.2);
}

.chat-input {
  display: flex;
  gap: 8px;
}

.chat-input .input {
  flex: 1;
}

.emoji-bar {
  display: flex;
  gap: 4px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.emoji-btn {
  padding: 4px 8px;
  background: var(--bg-tertiary);
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 18px;
  transition: background 0.2s;
}

.emoji-btn:hover {
  background: #475569;
}
</style>
