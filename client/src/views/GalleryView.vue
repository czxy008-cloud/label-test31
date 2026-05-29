<template>
  <div class="gallery">
    <div class="gallery-header">
      <div class="header-left">
        <button class="btn btn-secondary" @click="goBack">
          ← 返回
        </button>
        <h1 class="gallery-title">🎨 历史画作画廊</h1>
      </div>
      <div class="header-right">
        <div class="view-toggle">
          <button 
            class="btn btn-toggle" 
            :class="{ active: viewMode === 'rooms' }"
            @click="viewMode = 'rooms'"
          >
            按房间
          </button>
          <button 
            class="btn btn-toggle" 
            :class="{ active: viewMode === 'all' }"
            @click="viewMode = 'all'"
          >
            全部画作
          </button>
        </div>
      </div>
    </div>

    <div class="gallery-content" v-if="viewMode === 'rooms'">
      <div class="rooms-list" v-if="rooms.length > 0">
        <div v-for="room in rooms" :key="room.room_id" class="room-section card">
          <div class="room-header" @click="toggleRoom(room.room_id)">
            <div class="room-info">
              <h3>{{ room.room_name }}</h3>
              <div class="room-meta">
                <span>🏠 房间号: {{ room.room_id }}</span>
                <span>🎨 {{ room.drawing_count }} 幅画作</span>
                <span>👥 {{ room.drawers ? room.drawers.join(', ') : '' }}</span>
                <span>📅 {{ formatDate(room.finished_at) }}</span>
              </div>
            </div>
            <span class="expand-icon">{{ expandedRooms.includes(room.room_id) ? '▼' : '▶' }}</span>
          </div>
          
          <div class="drawings-grid" v-if="expandedRooms.includes(room.room_id)">
            <div 
              v-for="drawing in roomDrawings[room.room_id]" 
              :key="drawing.id" 
              class="drawing-card"
              @click="viewPlayback(drawing.id)"
            >
              <div class="drawing-thumbnail">
                <canvas :ref="el => setThumbnailCanvas(el, drawing.id)" width="200" height="150"></canvas>
                <div class="drawing-overlay">
                  <span class="play-icon">▶</span>
                </div>
              </div>
              <div class="drawing-info">
                <div class="drawing-word">{{ drawing.word }}</div>
                <div class="drawing-meta">
                  <span>第 {{ drawing.round_number }} 回合</span>
                  <span>🎨 {{ drawing.drawer_name }}</span>
                </div>
                <div class="drawing-category">
                  <span class="category-tag">{{ drawing.category }}</span>
                  <span v-if="drawing.correct_guesser_count > 0" class="success-tag">
                    ✓ {{ drawing.correct_guesser_count }} 人猜对
                  </span>
                </div>
              </div>
            </div>
            <div v-if="!roomDrawings[room.room_id] || roomDrawings[room.room_id].length === 0" class="empty-drawings">
              <p>暂无画作数据</p>
            </div>
          </div>
        </div>
      </div>
      
      <div class="empty-state" v-else>
        <p>暂无历史画作</p>
        <p>完成一局游戏后，画作将自动保存到这里</p>
      </div>
    </div>

    <div class="gallery-content" v-else>
      <div v-if="allDrawings.length > 0">
        <div class="drawings-grid all-drawings">
          <div 
            v-for="drawing in allDrawings" 
            :key="drawing.id" 
            class="drawing-card"
            @click="viewPlayback(drawing.id)"
          >
            <div class="drawing-thumbnail">
              <canvas :ref="el => setThumbnailCanvas(el, drawing.id)" width="200" height="150"></canvas>
              <div class="drawing-overlay">
                <span class="play-icon">▶</span>
              </div>
            </div>
            <div class="drawing-info">
              <div class="drawing-word">{{ drawing.word }}</div>
              <div class="drawing-meta">
                <span>{{ drawing.room_name || drawing.room_id }}</span>
                <span>🎨 {{ drawing.drawer_name }}</span>
              </div>
              <div class="drawing-category">
                <span class="category-tag">{{ drawing.category }}</span>
                <span class="round-tag">第 {{ drawing.round_number }} 回合</span>
              </div>
            </div>
          </div>
        </div>
        
        <div class="pagination" v-if="pagination && pagination.totalPages > 1">
          <button 
            class="btn btn-secondary" 
            :disabled="pagination.page <= 1"
            @click="loadPage(pagination.page - 1)"
          >
            上一页
          </button>
          <span class="page-info">{{ pagination.page }} / {{ pagination.totalPages }}</span>
          <button 
            class="btn btn-secondary" 
            :disabled="pagination.page >= pagination.totalPages"
            @click="loadPage(pagination.page + 1)"
          >
            下一页
          </button>
        </div>
      </div>
      
      <div class="empty-state" v-else>
        <p>暂无历史画作</p>
        <p>完成一局游戏后，画作将自动保存到这里</p>
      </div>
    </div>

    <div class="loading" v-if="loading">
      <div class="spinner"></div>
      <p>加载中...</p>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

const viewMode = ref('rooms')
const rooms = ref([])
const roomDrawings = ref({})
const allDrawings = ref([])
const expandedRooms = ref([])
const loading = ref(false)
const pagination = ref(null)

const thumbnailCanvases = ref(new Map())

const goBack = () => {
  router.push('/')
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

const toggleRoom = async (roomId) => {
  const index = expandedRooms.value.indexOf(roomId)
  if (index > -1) {
    expandedRooms.value.splice(index, 1)
  } else {
    expandedRooms.value.push(roomId)
    if (!roomDrawings.value[roomId]) {
      await loadRoomDrawings(roomId)
    }
  }
}

const loadRooms = async () => {
  try {
    const response = await fetch('/api/gallery/rooms')
    const data = await response.json()
    rooms.value = data.rooms || []
  } catch (error) {
    console.error('加载房间列表失败:', error)
    rooms.value = []
  }
}

const loadRoomDrawings = async (roomId) => {
  try {
    const response = await fetch(`/api/gallery/room/${roomId}`)
    const data = await response.json()
    roomDrawings.value[roomId] = data.drawings || []
    await nextTick()
    for (const drawing of data.drawings || []) {
      await renderThumbnail(drawing.id)
    }
  } catch (error) {
    console.error('加载房间画作失败:', error)
    roomDrawings.value[roomId] = []
  }
}

const loadAllDrawings = async (page = 1) => {
  loading.value = true
  try {
    const response = await fetch(`/api/gallery/drawings?page=${page}&limit=12`)
    const data = await response.json()
    allDrawings.value = data.drawings || []
    pagination.value = data.pagination
    await nextTick()
    for (const drawing of data.drawings || []) {
      await renderThumbnail(drawing.id)
    }
  } catch (error) {
    console.error('加载全部画作失败:', error)
    allDrawings.value = []
  } finally {
    loading.value = false
  }
}

const loadPage = (page) => {
  loadAllDrawings(page)
}

const setThumbnailCanvas = (el, drawingId) => {
  if (el) {
    thumbnailCanvases.value.set(drawingId, el)
  }
}

const renderThumbnail = async (drawingId) => {
  const canvas = thumbnailCanvases.value.get(drawingId)
  if (!canvas) return
  
  try {
    const response = await fetch(`/api/gallery/drawing/${drawingId}`)
    const data = await response.json()
    if (!data.drawing || !data.drawing.stroke_data) return
    
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    
    const strokes = data.drawing.stroke_data.strokes || []
    
    for (let i = 0; i < strokes.length; i++) {
      const stroke = strokes[i]
      if (stroke.type === 'clear') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
      } else if (stroke.type === 'line') {
        ctx.beginPath()
        ctx.moveTo(stroke.fromX * canvas.width, stroke.fromY * canvas.height)
        ctx.lineTo(stroke.toX * canvas.width, stroke.toY * canvas.height)
        ctx.strokeStyle = stroke.color
        ctx.lineWidth = Math.max(1, stroke.size * 0.6)
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.stroke()
      }
    }
  } catch (error) {
    console.error('渲染缩略图失败:', error)
  }
}

const viewPlayback = (drawingId) => {
  router.push(`/gallery/playback/${drawingId}`)
}

const renderAllThumbnails = async (drawingList) => {
  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 50))
  for (const drawing of drawingList) {
    await renderThumbnail(drawing.id)
  }
}

watch(viewMode, async (newMode) => {
  if (newMode === 'all') {
    await loadAllDrawings(pagination.value?.page || 1)
  } else {
    await loadRooms()
  }
})

onMounted(() => {
  loadRooms()
})
</script>

<style scoped>
.gallery {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.gallery-header {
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

.gallery-title {
  font-size: 20px;
  font-weight: 600;
}

.view-toggle {
  display: flex;
  gap: 8px;
}

.btn-toggle {
  background: var(--bg-tertiary);
  border: 1px solid var(--border);
  color: var(--text-secondary);
}

.btn-toggle.active {
  background: var(--primary);
  border-color: var(--primary);
  color: white;
}

.gallery-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
}

.rooms-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.room-section {
  padding: 0;
  overflow: hidden;
}

.room-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  cursor: pointer;
  transition: background 0.2s;
}

.room-header:hover {
  background: var(--bg-tertiary);
}

.room-info h3 {
  font-size: 18px;
  font-weight: 600;
  margin-bottom: 8px;
}

.room-meta {
  display: flex;
  gap: 20px;
  font-size: 13px;
  color: var(--text-secondary);
  flex-wrap: wrap;
}

.expand-icon {
  color: var(--text-secondary);
  font-size: 12px;
}

.drawings-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
  padding: 0 20px 20px;
}

.all-drawings {
  padding: 0;
}

.drawing-card {
  background: var(--bg-tertiary);
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
  border: 1px solid var(--border);
}

.drawing-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
}

.drawing-thumbnail {
  position: relative;
  background: #ffffff;
  aspect-ratio: 4 / 3;
}

.drawing-thumbnail canvas {
  width: 100%;
  height: 100%;
  display: block;
}

.drawing-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s;
}

.drawing-card:hover .drawing-overlay {
  opacity: 1;
}

.play-icon {
  font-size: 32px;
  color: white;
}

.drawing-info {
  padding: 12px;
}

.drawing-word {
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 8px;
}

.drawing-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.drawing-category {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.category-tag, .round-tag, .success-tag {
  padding: 2px 8px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 500;
}

.category-tag {
  background: rgba(99, 102, 241, 0.2);
  color: var(--primary-light);
}

.round-tag {
  background: rgba(148, 163, 184, 0.2);
  color: var(--text-secondary);
}

.success-tag {
  background: rgba(16, 185, 129, 0.2);
  color: var(--success);
}

.empty-drawings {
  grid-column: 1 / -1;
  text-align: center;
  padding: 40px;
  color: var(--text-secondary);
}

.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  margin-top: 24px;
}

.page-info {
  color: var(--text-secondary);
  font-size: 14px;
}

.empty-state {
  text-align: center;
  padding: 80px 20px;
  color: var(--text-secondary);
}

.empty-state p {
  margin-bottom: 8px;
}

.loading {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(15, 23, 42, 0.8);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  z-index: 1000;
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

@media (max-width: 768px) {
  .drawings-grid {
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: 12px;
    padding: 0 12px 12px;
  }
  
  .room-meta {
    gap: 12px;
  }
}
</style>
