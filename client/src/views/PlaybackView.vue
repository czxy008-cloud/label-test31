<template>
  <div class="playback">
    <div class="playback-header">
      <div class="header-left">
        <button class="btn btn-secondary" @click="goBack">
          ← 返回画廊
        </button>
        <div class="drawing-meta" v-if="drawing">
          <h1 class="word-title">{{ drawing.word }}</h1>
          <div class="meta-row">
            <span class="category-tag">{{ drawing.category }}</span>
            <span>🎨 画师: {{ drawing.drawer_name }}</span>
            <span>🏠 {{ drawing.room_name || drawing.room_id }}</span>
            <span>🔄 第 {{ drawing.round_number }} 回合</span>
            <span>📅 {{ formatDate(drawing.created_at) }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="playback-content" v-if="drawing">
      <div class="main-area">
        <div class="canvas-wrapper">
          <canvas 
            ref="canvasRef"
            class="playback-canvas"
          ></canvas>
          <div class="canvas-overlay" v-if="isFinished">
            <span class="finished-badge">🎬 播放完成</span>
          </div>
        </div>

        <div class="timeline-section">
          <div class="timeline">
            <div class="timeline-track" @click="seekTo($event)">
              <div class="timeline-progress" :style="{ width: progressPercent + '%' }"></div>
              <div class="timeline-handle" :style="{ left: progressPercent + '%' }"></div>
            </div>
            <div class="time-display">
              <span>{{ formatTime(currentTime) }}</span>
              <span>/</span>
              <span>{{ formatTime(totalDuration) }}</span>
            </div>
          </div>

          <div class="controls">
            <button class="btn btn-control" @click="restart" title="重新开始">
              ⏮️
            </button>
            <button class="btn btn-control" @click="stepBackward" title="后退一笔">
              ⏪
            </button>
            <button class="btn btn-control btn-play" @click="togglePlay" :title="isPlaying ? '暂停' : '播放'">
              {{ isPlaying ? '⏸️' : '▶️' }}
            </button>
            <button class="btn btn-control" @click="stepForward" title="前进一笔">
              ⏩
            </button>
            <button class="btn btn-control" @click="skipToEnd" title="跳到结尾">
              ⏭️
            </button>
            
            <div class="speed-control">
              <span class="speed-label">速度:</span>
              <div class="speed-buttons">
                <button 
                  v-for="speed in speedOptions" 
                  :key="speed"
                  class="btn btn-speed"
                  :class="{ active: playbackSpeed === speed }"
                  @click="setSpeed(speed)"
                >
                  {{ speed }}x
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="side-panel card">
        <div class="guessers-section">
          <h3>🏆 正确猜词者</h3>
          <div class="guessers-list" v-if="correctGuessers.length > 0">
            <div 
              v-for="(guesser, index) in correctGuessers" 
              :key="guesser.playerId"
              class="guesser-item"
              :class="{ 'highlighted': activeGuesserIndex === index }"
            >
              <span class="guesser-rank">{{ index + 1 }}</span>
              <span class="guesser-name">{{ guesser.playerName }}</span>
              <span class="guesser-score">+{{ guesser.score }}分</span>
            </div>
          </div>
          <div class="no-guessers" v-else>
            <p>本轮无人猜对</p>
          </div>
        </div>

        <div class="strokes-section">
          <h3>📊 笔画信息</h3>
          <div class="stroke-stats">
            <div class="stat-item">
              <span class="stat-label">总笔画数</span>
              <span class="stat-value">{{ strokes.length }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">当前笔画</span>
              <span class="stat-value">{{ currentStrokeIndex + 1 }} / {{ strokes.length }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">播放速度</span>
              <span class="stat-value">{{ playbackSpeed }}x</span>
            </div>
          </div>
        </div>

        <div class="hint-section">
          <h3>💡 提示</h3>
          <p class="hint-text">点击时间轴可以跳转到任意位置</p>
          <p class="hint-text">使用方向键可以逐笔查看</p>
        </div>
      </div>
    </div>

    <div class="loading" v-if="loading">
      <div class="spinner"></div>
      <p>加载中...</p>
    </div>

    <div class="error-state" v-if="error">
      <p>❌ {{ error }}</p>
      <button class="btn btn-primary" @click="goBack">返回画廊</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()

const drawing = ref(null)
const strokes = ref([])
const correctGuessers = ref([])
const loading = ref(true)
const error = ref(null)

const canvasRef = ref(null)
let ctx = null

const isPlaying = ref(false)
const currentStrokeIndex = ref(-1)
const playbackSpeed = ref(1)
const speedOptions = [0.25, 0.5, 1, 2, 4]
const totalDuration = ref(0)
const currentTime = ref(0)
const isFinished = ref(false)
const activeGuesserIndex = ref(-1)

let animationFrameId = null
let lastTimestamp = 0
let strokeStartTime = 0
let firstStrokeTimestamp = 0

const progressPercent = computed(() => {
  if (totalDuration.value === 0) return 0
  return (currentTime.value / totalDuration.value) * 100
})

const goBack = () => {
  router.push('/gallery')
}

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const date = new Date(dateStr)
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const formatTime = (ms) => {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${minutes}:${secs.toString().padStart(2, '0')}`
}

const loadDrawing = async () => {
  loading.value = true
  error.value = null
  try {
    const response = await fetch(`/api/gallery/drawing/${route.params.id}`)
    const data = await response.json()
    
    if (!data.drawing) {
      error.value = '画作不存在'
      return
    }
    
    drawing.value = data.drawing
    
    const strokeData = data.drawing.stroke_data
    strokes.value = strokeData.strokes || []
    
    const rawGuessers = strokeData.correctGuessers || strokeData.correct_guessers || []
    correctGuessers.value = rawGuessers.map((g, index) => ({
      playerId: g.playerId || g.player_id || g.id || `guesser_${index}`,
      playerName: g.playerName || g.player_name || g.name || `猜词者${index + 1}`,
      score: g.score || g.score_awarded || 0,
      timestamp: g.timestamp || g.guess_time || null,
      order: g.order || index + 1
    }))
    
    if (strokes.value.length > 0) {
      firstStrokeTimestamp = strokes.value[0].timestamp || Date.now()
      const lastTimestamp = strokes.value[strokes.value.length - 1].timestamp || firstStrokeTimestamp
      
      let maxTimestamp = lastTimestamp
      for (let i = 0; i < correctGuessers.value.length; i++) {
        const guesser = correctGuessers.value[i]
        if (!guesser.timestamp) {
          guesser.timestamp = firstStrokeTimestamp + Math.floor((lastTimestamp - firstStrokeTimestamp) * ((i + 1) / (correctGuessers.value.length + 1)))
        }
        if (guesser.timestamp > maxTimestamp) {
          maxTimestamp = guesser.timestamp
        }
      }
      
      totalDuration.value = Math.max(1000, maxTimestamp - firstStrokeTimestamp + 2000)
    }
    
    await nextTick()
    initCanvas()
  } catch (e) {
    console.error('加载画作失败:', e)
    error.value = '加载失败，请重试'
  } finally {
    loading.value = false
  }
}

const initCanvas = () => {
  if (!canvasRef.value) return
  const canvas = canvasRef.value
  const wrapper = canvas.parentElement
  canvas.width = wrapper.clientWidth
  canvas.height = wrapper.clientHeight
  ctx = canvas.getContext('2d')
  if (currentStrokeIndex.value >= 0) {
    renderToStroke(currentStrokeIndex.value)
  } else {
    clearCanvas()
  }
}

const clearCanvas = () => {
  if (!ctx || !canvasRef.value) return
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvasRef.value.width, canvasRef.value.height)
}

const drawStroke = (stroke) => {
  if (!ctx || !canvasRef.value) return
  
  if (stroke.type === 'clear') {
    clearCanvas()
    return
  }
  
  if (stroke.type === 'line') {
    ctx.beginPath()
    ctx.moveTo(
      stroke.fromX * canvasRef.value.width,
      stroke.fromY * canvasRef.value.height
    )
    ctx.lineTo(
      stroke.toX * canvasRef.value.width,
      stroke.toY * canvasRef.value.height
    )
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.size
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()
  }
}

const renderToStroke = (index) => {
  clearCanvas()
  for (let i = 0; i <= index; i++) {
    if (strokes.value[i]) {
      drawStroke(strokes.value[i])
    }
  }
}

const playAnimation = (timestamp) => {
  if (!isPlaying.value) return
  
  if (!lastTimestamp) {
    lastTimestamp = timestamp
    strokeStartTime = currentTime.value
  }
  
  const delta = (timestamp - lastTimestamp) * playbackSpeed.value
  lastTimestamp = timestamp
  
  currentTime.value += delta
  
  if (strokes.value.length > 0) {
    while (currentStrokeIndex.value < strokes.value.length - 1) {
      const nextStroke = strokes.value[currentStrokeIndex.value + 1]
      const nextStrokeTime = (nextStroke.timestamp || firstStrokeTimestamp) - firstStrokeTimestamp
      
      if (currentTime.value >= nextStrokeTime) {
        currentStrokeIndex.value++
        drawStroke(strokes.value[currentStrokeIndex.value])
      } else {
        break
      }
    }
  }
  
  updateActiveGuesser()
  
  if (currentTime.value >= totalDuration.value) {
    currentTime.value = totalDuration.value
    isPlaying.value = false
    isFinished.value = true
    return
  }
  
  animationFrameId = requestAnimationFrame(playAnimation)
}

const togglePlay = () => {
  if (isFinished.value) {
    restart()
    return
  }
  
  if (isPlaying.value) {
    isPlaying.value = false
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId)
    }
  } else {
    isPlaying.value = true
    lastTimestamp = 0
    animationFrameId = requestAnimationFrame(playAnimation)
  }
}

const restart = () => {
  stopPlayback()
  currentStrokeIndex.value = -1
  currentTime.value = 0
  isFinished.value = false
  activeGuesserIndex.value = -1
  clearCanvas()
  isPlaying.value = true
  lastTimestamp = 0
  animationFrameId = requestAnimationFrame(playAnimation)
}

const stepForward = () => {
  stopPlayback()
  if (currentStrokeIndex.value < strokes.value.length - 1) {
    currentStrokeIndex.value++
    drawStroke(strokes.value[currentStrokeIndex.value])
    updateCurrentTime()
    updateActiveGuesser()
  }
  checkFinished()
}

const stepBackward = () => {
  stopPlayback()
  if (currentStrokeIndex.value >= 0) {
    currentStrokeIndex.value--
    renderToStroke(currentStrokeIndex.value)
    updateCurrentTime()
    updateActiveGuesser()
  }
  isFinished.value = false
}

const skipToEnd = () => {
  stopPlayback()
  currentStrokeIndex.value = strokes.value.length - 1
  renderToStroke(currentStrokeIndex.value)
  currentTime.value = totalDuration.value
  isFinished.value = true
  updateActiveGuesser()
}

const stopPlayback = () => {
  isPlaying.value = false
  if (animationFrameId) {
    cancelAnimationFrame(animationFrameId)
    animationFrameId = null
  }
  lastTimestamp = 0
}

const updateCurrentTime = () => {
  if (strokes.value.length === 0) return
  if (currentStrokeIndex.value < 0) {
    currentTime.value = 0
  } else if (currentStrokeIndex.value >= strokes.value.length) {
    currentTime.value = totalDuration.value
  } else {
    const stroke = strokes.value[currentStrokeIndex.value]
    currentTime.value = (stroke.timestamp || firstStrokeTimestamp) - firstStrokeTimestamp
  }
}

const updateActiveGuesser = () => {
  if (correctGuessers.value.length === 0) {
    activeGuesserIndex.value = -1
    return
  }
  
  let count = 0
  for (let i = 0; i < correctGuessers.value.length; i++) {
    const guesser = correctGuessers.value[i]
    const relativeGuessTime = (guesser.timestamp || firstStrokeTimestamp) - firstStrokeTimestamp
    if (currentTime.value >= relativeGuessTime) {
      count = i + 1
    } else {
      break
    }
  }
  
  activeGuesserIndex.value = count - 1
}

const checkFinished = () => {
  isFinished.value = currentStrokeIndex.value >= strokes.value.length - 1
}

const seekTo = (event) => {
  const track = event.currentTarget
  const rect = track.getBoundingClientRect()
  const x = event.clientX - rect.left
  const percent = Math.max(0, Math.min(1, x / rect.width))
  
  stopPlayback()
  currentTime.value = percent * totalDuration.value
  
  if (strokes.value.length > 0) {
    let newIndex = -1
    
    for (let i = 0; i < strokes.value.length; i++) {
      const strokeTime = (strokes.value[i].timestamp || firstStrokeTimestamp) - firstStrokeTimestamp
      if (strokeTime <= currentTime.value) {
        newIndex = i
      } else {
        break
      }
    }
    
    currentStrokeIndex.value = newIndex
    renderToStroke(currentStrokeIndex.value)
    updateActiveGuesser()
    checkFinished()
  }
}

const setSpeed = (speed) => {
  playbackSpeed.value = speed
}

const handleKeydown = (e) => {
  if (e.code === 'Space') {
    e.preventDefault()
    togglePlay()
  } else if (e.code === 'ArrowRight') {
    e.preventDefault()
    stepForward()
  } else if (e.code === 'ArrowLeft') {
    e.preventDefault()
    stepBackward()
  } else if (e.code === 'KeyR') {
    restart()
  }
}

watch(playbackSpeed, () => {
  if (isPlaying.value) {
    lastTimestamp = 0
  }
})

onMounted(() => {
  loadDrawing()
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('resize', initCanvas)
})

onUnmounted(() => {
  stopPlayback()
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('resize', initCanvas)
})
</script>

<style scoped>
.playback {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.playback-header {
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
  flex: 1;
}

.word-title {
  font-size: 24px;
  font-weight: 700;
  margin: 0;
  background: linear-gradient(135deg, var(--primary), #a855f7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.meta-row {
  display: flex;
  gap: 16px;
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 4px;
  flex-wrap: wrap;
  align-items: center;
}

.category-tag {
  padding: 2px 10px;
  border-radius: 12px;
  background: rgba(99, 102, 241, 0.2);
  color: var(--primary-light);
  font-weight: 500;
}

.playback-content {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 300px;
  gap: 16px;
  padding: 16px;
  overflow: hidden;
}

.main-area {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.canvas-wrapper {
  flex: 1;
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  position: relative;
  overflow: hidden;
  min-height: 0;
}

.playback-canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.canvas-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

.finished-badge {
  font-size: 24px;
  font-weight: 600;
  color: white;
  background: var(--success);
  padding: 12px 24px;
  border-radius: 12px;
}

.timeline-section {
  background: var(--bg-secondary);
  border-radius: 12px;
  border: 1px solid var(--border);
  padding: 16px;
}

.timeline {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.timeline-track {
  flex: 1;
  height: 8px;
  background: var(--bg-tertiary);
  border-radius: 4px;
  position: relative;
  cursor: pointer;
}

.timeline-progress {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: var(--primary);
  border-radius: 4px;
  transition: width 0.05s linear;
}

.timeline-handle {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 16px;
  height: 16px;
  background: var(--primary);
  border-radius: 50%;
  border: 2px solid white;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
  transition: left 0.05s linear;
}

.time-display {
  display: flex;
  gap: 8px;
  font-size: 13px;
  color: var(--text-secondary);
  font-family: monospace;
  min-width: 100px;
  justify-content: flex-end;
}

.controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-control {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid var(--border);
  background: var(--bg-tertiary);
  font-size: 20px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  padding: 0;
}

.btn-control:hover {
  background: var(--bg-secondary);
  border-color: var(--primary);
}

.btn-play {
  width: 56px;
  height: 56px;
  background: var(--primary);
  border-color: var(--primary);
  color: white;
  font-size: 24px;
}

.btn-play:hover {
  background: var(--primary-light);
  border-color: var(--primary-light);
}

.speed-control {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
}

.speed-label {
  font-size: 13px;
  color: var(--text-secondary);
}

.speed-buttons {
  display: flex;
  gap: 4px;
}

.btn-speed {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-speed:hover {
  border-color: var(--primary);
}

.btn-speed.active {
  background: var(--primary);
  border-color: var(--primary);
  color: white;
}

.side-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
}

.side-panel h3 {
  font-size: 14px;
  color: var(--text-secondary);
  margin-bottom: 12px;
}

.guessers-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.guesser-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: var(--bg-tertiary);
  border-radius: 8px;
  border: 2px solid transparent;
  transition: all 0.3s;
}

.guesser-item.highlighted {
  border-color: var(--success);
  background: rgba(16, 185, 129, 0.1);
  transform: scale(1.02);
}

.guesser-rank {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--primary);
  color: white;
  font-size: 12px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.guesser-name {
  flex: 1;
  font-weight: 500;
}

.guesser-score {
  color: var(--success);
  font-weight: 600;
  font-size: 13px;
}

.no-guessers {
  text-align: center;
  padding: 20px;
  color: var(--text-secondary);
}

.stroke-stats {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-item {
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--bg-tertiary);
  border-radius: 6px;
}

.stat-label {
  color: var(--text-secondary);
  font-size: 13px;
}

.stat-value {
  font-weight: 600;
  color: var(--primary-light);
}

.hint-section .hint-text {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.loading, .error-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  color: var(--text-secondary);
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 1024px) {
  .playback-content {
    grid-template-columns: 1fr;
    overflow-y: auto;
  }
  
  .side-panel {
    flex-direction: row;
    flex-wrap: wrap;
  }
  
  .side-panel > div {
    flex: 1;
    min-width: 250px;
  }
}

@media (max-width: 768px) {
  .meta-row {
    gap: 8px;
  }
  
  .controls {
    justify-content: center;
  }
  
  .speed-control {
    margin-left: 0;
    width: 100%;
    justify-content: center;
    margin-top: 8px;
  }
}
</style>
