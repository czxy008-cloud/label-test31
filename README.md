# 🎨 你画我猜 - 实时在线多人游戏

一个基于 Node.js + Socket.io + Vue3 构建的实时在线多人你画我猜游戏。

## 功能特性

- 🎮 实时多人游戏房间
- 🎨 画笔轨迹实时同步（支持颜色、笔刷粗细、清空画布
- 💬 聊天室实时聊天与猜词交互
- 🏆 积分排名系统
- 😊 表情互动
- 📊 PostgreSQL 数据持久化

## 技术栈

### 后端
- Node.js
- Express
- Socket.io (WebSocket)
- PostgreSQL

### 前端
- Vue 3
- Vite
- Vue Router
- Socket.io-client

## 项目结构

```
test31/
├── server/                 # 后端服务
│   ├── db/
│   │   ├── init.sql     # 数据库初始化脚本
│   │   └── pool.js      # 数据库连接配置
│   ├── game/
│   │   ├── room.js    # 房间管理模块
│   │   └── game.js    # 游戏状态管理
│   ├── index.js       # 服务器入口
│   ├── package.json
│   └── .env.example
├── client/             # 前端应用
│   ├── src/
│   │   ├── views/
│   │   │   ├── HomeView.vue    # 首页（房间列表）
│   │   │   └── RoomView.vue    # 游戏房间
│   │   ├── router/
│   │   │   └── index.js       # 路由配置
│   │   ├── App.vue
│   │   ├── main.js
│   │   └── style.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
└── .gitignore
```

## 快速开始

### 1. 安装依赖

```bash
# 后端
cd server
npm install

# 前端
cd ../client
npm install
```

### 2. 配置数据库

确保已安装并启动 PostgreSQL，然后执行初始化脚本：

```bash
psql -U postgres -f server/db/init.sql
```

或手动创建数据库：

```sql
CREATE DATABASE draw_guess_db;
```

### 3. 配置环境变量

```bash
cd server
cp .env.example .env
```

修改 `.env` 文件中的数据库配置：

```
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=draw_guess_db
```

### 4. 启动服务

```bash
# 启动后端（端口 3000）
cd server
npm start

# 启动前端（端口 5173）
cd ../client
npm run dev
```

### 5. 访问游戏

打开浏览器访问：http://localhost:5173

## 游戏玩法

1. **创建房间**：设置房间名称、最大人数、回合数和每轮时长
2. **加入房间**：从房间列表中选择等待中的房间
3. **开始游戏**：房主点击"开始游戏"按钮
4. **绘画阶段**：系统随机分配画师，画师根据提示词作画
5. **猜词阶段**：其他玩家在聊天框输入猜测内容
6. **得分规则**：猜对得分，第一个猜对的玩家获得最高分
7. **游戏结束**：显示最终排名

## API 接口

### 获取房间列表
```
GET /api/rooms
```

### 获取房间详情
```
GET /api/rooms/:roomId
```

### 创建房间
```
POST /api/rooms
Content-Type: application/json

{
  "hostId": "user_xxx",
  "hostName": "玩家昵称",
  "roomName": "房间名称",
  "maxPlayers": 6,
  "totalRounds": 5,
  "roundDuration": 60
}
```

## Socket 事件

### 客户端发送

| 事件 | 说明 |
|------|------|
| `room:join` | 加入房间 |
| `room:leave` | 离开房间 |
| `game:start` | 开始游戏 |
| `canvas:draw` | 同步画布数据 |
| `canvas:clear` | 清空画布 |
| `chat:send` | 发送猜测/聊天 |
| `emoji:send` | 发送表情 |

### 服务端推送

| 事件 | 说明 |
|------|------|
| `room:joined` | 加入成功 |
| `room:info` | 房间信息更新 |
| `player:joined` | 玩家加入 |
| `player:left` | 玩家离开 |
| `game:start` | 游戏开始 |
| `round:start` | 回合开始 |
| `word:assign` | 分配词语 |
| `timer:tick` | 计时器更新 |
| `canvas:draw` | 画布同步 |
| `guess:correct` | 猜对 |
| `guess:wrong` | 猜错 |
| `round:end` | 回合结束 |
| `game:end` | 游戏结束 |

## 数据库表结构

- `user_profiles` - 用户画像表
- `room_history` - 房间历史表
- `drawing_history` - 画作历史表
- `score_board` - 积分榜表
- `game_records` - 游戏记录表

详细表结构请查看 [init.sql](file:///c:/Users/happy/LabelingProject/test31/server/db/init.sql)

## 许可证

MIT
