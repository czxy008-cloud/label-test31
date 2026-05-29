<template>
  <div class="home">
    <div class="home-container">
      <div class="home-header">
        <div class="header-top">
          <h1 class="title">🎨 你画我猜</h1>
          <button class="btn btn-secondary gallery-btn" @click="goToGallery">
            🖼️ 历史画廊
          </button>
        </div>
        <p class="subtitle">实时多人在线猜图游戏</p>
      </div>

      <div class="home-content">
        <div class="section">
          <div class="section-header">
            <h2>加入房间</h2>
          </div>
          
          <div class="player-input">
            <input 
              v-model="playerName" 
              class="input" 
              placeholder="请输入你的昵称"
              maxlength="20"
            />
          </div>

          <div class="room-list" v-if="rooms.length > 0">
            <div v-for="room in rooms" :key="room.id" class="room-card">
              <div class="room-info">
                <h3 class="room-name">{{ room.name }}</h3>
                <div class="room-meta">
                  <span>👥 {{ room.playerCount }}/{{ room.maxPlayers }}</span>
                  <span>🔄 {{ room.totalRounds }} 回合</span>
                  <span>⏱️ {{ room.roundDuration }}秒</span>
                </div>
              </div>
              <button 
                class="btn btn-primary"
                :disabled="room.playerCount >= room.maxPlayers"
                @click="joinRoom(room.id)"
              >
                {{ room.playerCount >= room.maxPlayers ? '已满' : '加入' }}
              </button>
            </div>
          </div>
          
          <div class="empty-state" v-else>
            <p>暂无等待中的房间</p>
            <p>点击下方按钮创建新房间</p>
          </div>
        </div>

        <div class="section">
          <div class="section-header">
            <h2>创建房间</h2>
          </div>
          
          <div class="create-form">
            <div class="form-group">
              <label>房间名称</label>
              <input 
                v-model="createForm.roomName" 
                class="input" 
                placeholder="给你的房间起个名字"
                maxlength="50"
              />
            </div>
            
            <div class="form-row">
              <div class="form-group">
                <label>最大人数</label>
                <select v-model="createForm.maxPlayers" class="input">
                  <option :value="2">2人</option>
                  <option :value="4">4人</option>
                  <option :value="6">6人</option>
                  <option :value="8">8人</option>
                </select>
              </div>
              
              <div class="form-group">
                <label>回合数</label>
                <select v-model="createForm.totalRounds" class="input">
                  <option :value="3">3回合</option>
                  <option :value="5">5回合</option>
                  <option :value="8">8回合</option>
                  <option :value="10">10回合</option>
                </select>
              </div>
            </div>
            
            <div class="form-group">
              <label>每轮时长</label>
              <select v-model="createForm.roundDuration" class="input">
                <option :value="45">45秒</option>
                <option :value="60">60秒</option>
                <option :value="90">90秒</option>
                <option :value="120">120秒</option>
              </select>
            </div>
            
            <button 
              class="btn btn-primary create-btn"
              :disabled="!playerName"
              @click="createRoom"
            >
              🎮 创建房间
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const playerName = ref('')
const rooms = ref([])

const createForm = ref({
  roomName: '',
  maxPlayers: 6,
  totalRounds: 5,
  roundDuration: 60
})

let refreshInterval = null

const fetchRooms = async () => {
  try {
    const response = await fetch('/api/rooms')
    const data = await response.json()
    rooms.value = data.rooms
  } catch (error) {
    console.error('获取房间列表失败:', error)
  }
}

const createRoom = async () => {
  if (!playerName.value) {
    alert('请先输入昵称')
    return
  }

  const userId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  localStorage.setItem('playerId', userId)
  localStorage.setItem('playerName', playerName.value)

  try {
    const response = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostId: userId,
        hostName: playerName.value,
        roomName: createForm.value.roomName || `${playerName.value}的房间`,
        maxPlayers: createForm.value.maxPlayers,
        totalRounds: createForm.value.totalRounds,
        roundDuration: createForm.value.roundDuration
      })
    })

    const data = await response.json()
    router.push(`/room/${data.room.id}`)
  } catch (error) {
    console.error('创建房间失败:', error)
    alert('创建房间失败，请重试')
  }
}

const joinRoom = (roomId) => {
  if (!playerName.value) {
    alert('请先输入昵称')
    return
  }

  const userId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  localStorage.setItem('playerId', userId)
  localStorage.setItem('playerName', playerName.value)

  router.push(`/room/${roomId}`)
}

const goToGallery = () => {
  router.push('/gallery')
}

onMounted(() => {
  const savedName = localStorage.getItem('playerName')
  if (savedName) {
    playerName.value = savedName
  }
  
  fetchRooms()
  refreshInterval = setInterval(fetchRooms, 3000)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
  }
})
</script>

<style scoped>
.home {
  min-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  overflow-y: auto;
}

.home-container {
  max-width: 900px;
  width: 100%;
}

.home-header {
  text-align: center;
  margin-bottom: 40px;
}

.header-top {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
}

.gallery-btn {
  position: absolute;
  right: 20px;
  top: 20px;
}

.title {
  font-size: 48px;
  font-weight: 700;
  margin: 0;
  background: linear-gradient(135deg, var(--primary), #a855f7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.subtitle {
  font-size: 16px;
  color: var(--text-secondary);
}

.home-content {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}

@media (max-width: 768px) {
  .home-content {
    grid-template-columns: 1fr;
  }
}

.section {
  background: var(--bg-secondary);
  border-radius: 16px;
  border: 1px solid var(--border);
  padding: 24px;
}

.section-header {
  margin-bottom: 20px;
}

.section-header h2 {
  font-size: 20px;
  font-weight: 600;
}

.player-input {
  margin-bottom: 20px;
}

.room-list {
  max-height: 400px;
  overflow-y: auto;
}

.room-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px;
  background: var(--bg-tertiary);
  border-radius: 12px;
  margin-bottom: 12px;
}

.room-info {
  flex: 1;
}

.room-name {
  font-size: 16px;
  font-weight: 500;
  margin-bottom: 8px;
}

.room-meta {
  display: flex;
  gap: 16px;
  font-size: 13px;
  color: var(--text-secondary);
}

.empty-state {
  text-align: center;
  padding: 40px 20px;
  color: var(--text-secondary);
}

.empty-state p {
  margin-bottom: 8px;
}

.create-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-group label {
  font-size: 14px;
  color: var(--text-secondary);
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.create-btn {
  margin-top: 8px;
  padding: 14px;
  font-size: 16px;
}
</style>
