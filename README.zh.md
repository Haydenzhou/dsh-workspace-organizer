# 工作区管理（Workspace manager）

DSH 插件：在侧边栏新增「工作区管理」入口，点击后打开独立页面，通过拖拽整理工作区与对话。

## 安装

```sh
dsh plugin --profile web add github:Haydenzhou/dsh-workspace-organizer
```

指定版本安装：

```sh
dsh plugin --profile web add github:Haydenzhou/dsh-workspace-organizer#v1.2.0
```

兼容版本：DSH `0.4.0-rc.1` 及以上（`engines.dsh: ^0.4.0-rc.1`）。

## 功能

- **跨工作区移动对话**：把一条对话拖到另一个工作区。
- **排序**：拖动工作区调整顺序；拖动对话调整对话顺序。
- **合并工作区**：把工作区标题拖到另一个工作区的对话上。
- **移入子工作区**：把工作区拖到目标工作区标题上，登记为目标工作区下的子工作区。
- **删除工作区**：只删除工作区登记，文件与对话保留。
- **删除单条对话**：确认后永久删除该对话及其子对话，无法恢复。

## 结构

- `index.js`：Host 端，注册 `/workspace-organizer/api/*` 路由，提供移动、合并、子工作区、删除会话的实现。
- `client.js`：Client 端，注册 `sidebar.panellist`（侧边栏入口）与 `main`（独立页面）。
- `locale/`：中英文标题与描述。
- `docs/`：中英文详情文档与 README。
- `icon.svg`：插件图标。

## 许可

MIT
