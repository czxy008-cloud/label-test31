# Round End Reconnect Bug - Debug Session

**Session ID**: `round-end-reconnect-bug`
**Status**: `[OPEN]`
**Created**: 2026-05-28
**Bug Description**: 用户在回合结束后的短暂展示期间刷新并重新连接游戏房间时，界面错误地显示了绘画画布和倒计时，而不是预期的回合结束结果页面。

---

## Hypotheses

| ID | Hypothesis | Status | Evidence |
|----|------------|--------|----------|
| H1 | 重连时服务端发送的初始状态缺少回合结束阶段标识，客户端默认渲染为游戏进行中状态 | PENDING | |
| H2 | 客户端重连后的状态同步逻辑存在优先级问题，倒计时/画布渲染逻辑覆盖了回合结束状态 | PENDING | |
| H3 | 回合结束展示阶段的状态在服务端存储中没有正确持久化，重连时状态已被重置 | PENDING | |
| H4 | 客户端路由/页面切换逻辑在重连时没有正确判断当前游戏阶段 | PENDING | |
| H5 | 回合结束的短暂展示期间存在状态过渡，重连时恰好落在状态切换的时间窗口 | PENDING | |

---

## Instrumentation Plan

### Key Observation Points
- 服务端：房间状态管理、玩家重连处理、状态同步消息
- 客户端：重连逻辑、状态接收处理、页面渲染逻辑
- 关键状态字段：游戏阶段(phase)、回合信息、倒计时状态

---

## Logs

### Pre-fix Logs
_(To be collected)_

### Post-fix Logs
_(To be collected)_

---

## Evidence Analysis

_(To be filled after log collection)_

---

## Fix

_(To be filled after root cause is identified)_

---

## Verification

### 修复验证说明

由于此 bug 需要精确的时间窗口（回合结束后 5 秒展示期间）才能复现，建议按以下步骤验证：

#### 验证步骤：
1. 启动服务端和客户端
2. 创建房间，至少 2 名玩家加入
3. 开始游戏，进行一回合绘画
4. 等待回合结束（时间到或所有人猜对）
5. **在 5 秒展示期间**，其中一名玩家刷新页面重新连接
6. 观察刷新的玩家是否正确显示回合结束结果页面

| Test Case | Expected Result | Actual Result | Status |
|-----------|-----------------|---------------|--------|
| TC1: 回合结束展示期间刷新重连 | 显示回合结束结果页面（正确答案、得分排名） | | PENDING |
| TC2: 正常游戏进行中刷新重连 | 显示绘画画布和倒计时，恢复绘画历史 | | PENDING |
| TC3: 房间其他用户视图 | 状态一致，无异常 | | PENDING |

### 修复逻辑验证（通过代码分析）

| 检查项 | 验证结果 |
|--------|----------|
| 服务端 `getPublicInfo()` 返回 `roundPhase` | ✅ 已添加 |
| 服务端重连时检查 `roundPhase`，SHOWING 阶段发送 `round:end` | ✅ 已实现 |
| 服务端 `game:reconnect` 事件包含 `roundPhase` 字段 | ✅ 已添加 |
| 客户端 `room:joined` 根据 `roundPhase` 设置正确状态 | ✅ 已实现 |
| 客户端 `game:reconnect` 根据 `roundPhase` 设置正确状态 | ✅ 已实现 |
| 代码无语法错误 | ✅ 编译通过 |
| 无类型错误 | ✅ 诊断通过 |

---

## Cleanup Checklist

- [ ] Remove instrumentation code
- [ ] Stop debug server
- [ ] Remove .dbg/ directory
- [ ] Remove debug-round-end-reconnect-bug.md
