-- ============================================================================
-- 数据库初始化脚本
-- 适用于 PostgreSQL 12+
-- 用于实时在线多人你画我猜游戏的数据存储
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 删除已存在的表（如果需要重新初始化）
-- 注意：生产环境请谨慎使用 DROP TABLE
-- ---------------------------------------------------------------------------
DROP TABLE IF EXISTS game_records CASCADE;
DROP TABLE IF EXISTS score_board CASCADE;
DROP TABLE IF EXISTS drawing_history CASCADE;
DROP TABLE IF EXISTS user_profiles CASCADE;
DROP TABLE IF EXISTS room_history CASCADE;

-- ---------------------------------------------------------------------------
-- 用户画像表
-- 存储玩家的基本信息和统计数据
-- ---------------------------------------------------------------------------
CREATE TABLE user_profiles (
    id              SERIAL PRIMARY KEY,
    user_id         VARCHAR(64) NOT NULL UNIQUE,
    nickname        VARCHAR(50) NOT NULL,
    avatar_url      VARCHAR(512),
    total_games     INTEGER NOT NULL DEFAULT 0,
    total_wins      INTEGER NOT NULL DEFAULT 0,
    total_score     INTEGER NOT NULL DEFAULT 0,
    best_score      INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 用户昵称索引（加速搜索）
CREATE INDEX idx_user_profiles_nickname ON user_profiles(nickname);

-- ---------------------------------------------------------------------------
-- 房间历史表
-- 记录每个游戏房间的配置和状态
-- ---------------------------------------------------------------------------
CREATE TABLE room_history (
    id              SERIAL PRIMARY KEY,
    room_id         VARCHAR(16) NOT NULL UNIQUE,
    room_name       VARCHAR(100) NOT NULL,
    host_id         VARCHAR(64) NOT NULL,
    max_players     INTEGER NOT NULL DEFAULT 6,
    total_rounds    INTEGER NOT NULL DEFAULT 5,
    round_duration  INTEGER NOT NULL DEFAULT 60,
    status          VARCHAR(20) NOT NULL DEFAULT 'waiting',
    player_count    INTEGER NOT NULL DEFAULT 0,
    started_at      TIMESTAMP WITH TIME ZONE,
    finished_at     TIMESTAMP WITH TIME ZONE,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 房间ID索引
CREATE INDEX idx_room_history_room_id ON room_history(room_id);

-- 房间状态索引
CREATE INDEX idx_room_history_status ON room_history(status);

-- ---------------------------------------------------------------------------
-- 历史画作快照表
-- 保存每轮游戏的绘画轨迹数据
-- ---------------------------------------------------------------------------
CREATE TABLE drawing_history (
    id              SERIAL PRIMARY KEY,
    room_id         VARCHAR(16) NOT NULL,
    round_number    INTEGER NOT NULL,
    drawer_id       VARCHAR(64) NOT NULL,
    drawer_name     VARCHAR(50) NOT NULL,
    word            VARCHAR(100) NOT NULL,
    category        VARCHAR(50),
    stroke_data     JSONB NOT NULL DEFAULT '[]',
    thumbnail_url   VARCHAR(512),
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 房间ID和回合索引（复合索引）
CREATE INDEX idx_drawing_history_room_round ON drawing_history(room_id, round_number);

-- 绘画者索引
CREATE INDEX idx_drawing_history_drawer ON drawing_history(drawer_id);

-- ---------------------------------------------------------------------------
-- 积分榜表
-- 记录每局游戏的最终积分排名
-- ---------------------------------------------------------------------------
CREATE TABLE score_board (
    id              SERIAL PRIMARY KEY,
    room_id         VARCHAR(16) NOT NULL,
    user_id         VARCHAR(64) NOT NULL,
    user_name       VARCHAR(50) NOT NULL,
    score           INTEGER NOT NULL DEFAULT 0,
    rank_position   INTEGER NOT NULL,
    correct_guesses INTEGER NOT NULL DEFAULT 0,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 房间ID索引
CREATE INDEX idx_score_board_room ON score_board(room_id);

-- 用户ID索引
CREATE INDEX idx_score_board_user ON score_board(user_id);

-- 分数索引（降序）
CREATE INDEX idx_score_board_score ON score_board(score DESC);

-- ---------------------------------------------------------------------------
-- 游戏记录表
-- 记录详细的游戏过程数据
-- ---------------------------------------------------------------------------
CREATE TABLE game_records (
    id              SERIAL PRIMARY KEY,
    room_id         VARCHAR(16) NOT NULL,
    round_number    INTEGER NOT NULL,
    drawer_id       VARCHAR(64) NOT NULL,
    word            VARCHAR(100) NOT NULL,
    guesser_id      VARCHAR(64) NOT NULL,
    guesser_name    VARCHAR(50) NOT NULL,
    is_correct      BOOLEAN NOT NULL DEFAULT FALSE,
    guess_content   VARCHAR(100),
    score_awarded   INTEGER NOT NULL DEFAULT 0,
    guess_time      INTEGER,
    created_at      TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 房间ID和回合索引
CREATE INDEX idx_game_records_room_round ON game_records(room_id, round_number);

-- 猜测者索引
CREATE INDEX idx_game_records_guesser ON game_records(guesser_id);

-- ---------------------------------------------------------------------------
-- 更新时间戳触发器函数
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 为user_profiles表添加触发器
CREATE TRIGGER trigger_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ---------------------------------------------------------------------------
-- 示例数据（可选，用于测试）
-- ---------------------------------------------------------------------------
INSERT INTO user_profiles (user_id, nickname, avatar_url, total_games, total_wins, total_score, best_score) VALUES
    ('user_demo_001', '画家小王', 'https://api.dicebear.com/7.x/adventurer/svg?seed=painter', 15, 5, 3200, 450),
    ('user_demo_002', '猜词高手', 'https://api.dicebear.com/7.x/adventurer/svg?seed=guesser', 23, 12, 5100, 620),
    ('user_demo_003', '快乐玩家', 'https://api.dicebear.com/7.x/adventurer/svg?seed=happy', 8, 2, 1800, 380);

-- ---------------------------------------------------------------------------
-- 数据库初始化完成
-- ---------------------------------------------------------------------------
