window.__ModuleLoader__.load({
  id: 'dsh-workspace-organizer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef } = React

    const NS = 'workspaceOrganizer'
    const PANEL_ID = 'workspace-organizer'
    const SESSION_DRAG = 'application/x-dsh-workspace-organizer-session'
    const WORKSPACE_DRAG = 'application/x-dsh-workspace-organizer-workspace'

    const tFallback = {
      en: {
        nav: 'Workspace manager',
        title: 'Workspace manager',
        hint: 'Drag conversations to move or reorder them; drag workspaces to reorder or merge. Drop a conversation on a workspace title to move it into that workspace.',
        sessions: 'Conversations', asChild: 'Move as child workspace',
        childName: 'Existing child folder name (optional)',
        dropSession: 'Drop conversation here', dropWorkspace: 'Drop workspace here',
        delete: 'Delete', confirmDelete: 'Delete this workspace registration? Files and conversations are kept.',
        deleteSession: 'Delete conversation',
        confirmDeleteSession: 'Permanently delete this conversation and its sub-conversations? This cannot be undone.',
        kindDir: 'Directory', kindSession: 'Conversation',
        cancel: 'Cancel', error: 'Operation failed', done: 'Done', busy: 'Working…',
        empty: 'No workspaces yet', merge: 'Merge', archived: 'Archived',
      },
      zh: {
        nav: '工作区管理',
        title: '工作区管理',
        hint: '拖动对话可跨工作区移动或排序；拖动工作区可排序或合并；把对话拖到工作区标题上可移入该工作区。',
        sessions: '对话', asChild: '移入子工作区',
        childName: '已存在的子目录名（可选）',
        dropSession: '把对话放在这里', dropWorkspace: '把工作区放在这里',
        delete: '删除', confirmDelete: '删除该工作区登记？文件和对话会保留。',
        deleteSession: '删除对话',
        confirmDeleteSession: '永久删除这条对话及其子对话？删除后无法恢复。',
        kindDir: '目录', kindSession: '会话',
        cancel: '取消', error: '操作失败', done: '已完成', busy: '处理中…',
        empty: '暂无工作区', merge: '合并', archived: '已归档',
      },
    }

    function localeOf(ctx) {
      const locale = ctx.get('locale')
      const active = locale?.getLocale?.().active ?? 'en'
      if (locale?.bind) return locale.bind(NS)
      const dict = tFallback[active] ?? tFallback.en
      return (key) => dict[key] ?? key
    }

    function useLocale(ctx) {
      const locale = ctx.get('locale')
      const [, force] = useState(0)
      useEffect(() => {
        if (!locale || typeof locale.subscribe !== 'function') return undefined
        return locale.subscribe(() => force(n => n + 1))
      }, [locale])
      return localeOf(ctx)
    }

    function basename(path) {
      const clean = String(path || '').replace(/[\\/]+$/, '')
      const parts = clean.split(/[\\/]/)
      return parts[parts.length - 1] || clean
    }

    function childPathOf(parent, name) {
      const sep = parent.includes('\\') ? '\\' : '/'
      const cleanName = String(name || '').trim().replace(/[\\/]/g, '')
      return cleanName ? parent.replace(/[\\/]+$/, '') + sep + cleanName : undefined
    }

    function Icon({ name, size = 14 }) {
      const paths = {
        grip: 'M6 9h.01M6 15h.01M12 9h.01M12 15h.01M18 9h.01M18 15h.01',
        folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
        chat: 'M4 5h18v12H10l-6 4z',
        trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
      }
      const solid = name === 'folder'
      return h('svg', {
        viewBox: name === 'chat' ? '0 0 28 24' : '0 0 24 24',
        fill: solid ? 'currentColor' : (name === 'chat' ? 'var(--wog-session-icon-fill)' : 'none'),
        stroke: 'currentColor', strokeWidth: solid ? 1.2 : 1.7, strokeLinecap: 'round',
        strokeLinejoin: 'round', 'aria-hidden': true, width: size, height: size,
        className: 'wog-ic wog-ic-' + name,
      }, h('path', { d: paths[name] ?? paths.folder }))
    }

    const CSS = `
.wog-page { height: 100%; overflow: auto; box-sizing: border-box; padding: 20px 24px; }
.wog-panel { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column;
  border: 2px solid var(--dsw-alias-state-error-primary); border-radius: 10px;
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-panel, 0 10px 30px rgba(0,0,0,.18)); font-size: 13px; overflow: hidden;
}
.wog-head { display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 12px 14px 8px; font-weight: 600; font-size: 14px;
}
.wog-hint { margin: 0; padding: 0 14px 10px; color: var(--dsw-alias-label-secondary);
  font-size: 12px; line-height: 1.45; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.wog-list { overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
.wog-ws { border: 1px solid var(--dsw-alias-border-l2); border-left: 3px solid var(--dsw-alias-brand-primary);
  border-radius: 8px; background: var(--dsw-alias-bg-layer-1); overflow: hidden;
}
.wog-ws[data-over="true"] { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); }
.wog-ws-head { display: flex; align-items: center; gap: 6px; padding: 7px 8px; cursor: grab; min-height: 32px;
  background: var(--dsw-alias-bg-layer-2);
}
.wog-ws-head:hover { background: var(--dsw-alias-bg-layer-2); }
.wog-ws-head .wog-ic-folder { color: var(--dsw-alias-brand-primary); flex: none; }
.wog-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.wog-kind { flex: none; font-size: 10px; font-weight: 500; line-height: 1; padding: 2px 5px; border-radius: 4px;
  color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1);
}
.wog-path { display: block; color: var(--dsw-alias-label-secondary); font-size: 11px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 8px 6px 28px;
}
.wog-actions { display: flex; gap: 2px; }
.wog-iconbtn { width: 24px; height: 24px; display: inline-flex; align-items: center; justify-content: center;
  border: none; border-radius: 5px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer;
}
.wog-iconbtn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.wog-iconbtn[data-danger="true"]:hover { color: var(--dsw-alias-state-error-primary); }
.wog-iconbtn[data-danger="true"] { color: var(--dsw-alias-label-secondary); }
.wog-sessions { padding: 4px 8px 8px 16px; display: flex; flex-direction: column; gap: 2px; }
.wog-session { display: flex; align-items: center; gap: 6px; min-height: 28px; padding: 3px 4px 3px 6px;
  border-radius: 6px; cursor: grab; color: var(--dsw-alias-label-primary); border: 1px solid transparent;
  --wog-session-icon-fill: transparent;
}
.wog-session:hover { background: var(--dsw-alias-bg-layer-2); }
.wog-session[data-over="true"] { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-brand-primary); }
.wog-session .wog-ic-chat { color: var(--dsw-alias-label-secondary); flex: none; }
.wog-session-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wog-session .wog-iconbtn { flex: none; opacity: .78; }
.wog-session:hover .wog-iconbtn { opacity: 1; }
.wog-badge { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.wog-dialog { padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); display: flex; flex-direction: column; gap: 8px;
}
.wog-field { width: 100%; box-sizing: border-box; height: 30px; padding: 0 8px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 12px;
}
.wog-dialog-btns { display: flex; justify-content: flex-end; gap: 6px; }
.wog-btn { height: 28px; padding: 0 12px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; font-size: 12px;
}
.wog-btn[data-primary="true"] { border-color: transparent; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.wog-error { padding: 8px 14px; color: var(--dsw-alias-state-error-primary); font-size: 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.wog-status { padding: 7px 14px; color: var(--dsw-alias-state-success-primary); font-size: 12px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.wog-draghint { position: fixed; z-index: 9999; left: 12px; bottom: 12px; pointer-events: none;
  padding: 7px 12px; border-radius: 8px; border: 1px dashed var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary);
  font-size: 12px; box-shadow: var(--dsw-elevation-panel, 0 8px 28px rgba(0,0,0,.2));
}
`

    /** Session titles from a Session list snapshot (`byId` dictionary, not an array). */
    function readSessionTitles(snapshot) {
      const titles = {}
      if (!snapshot || typeof snapshot !== 'object') return titles
      if (snapshot.byId && typeof snapshot.byId === 'object') {
        for (const [id, item] of Object.entries(snapshot.byId)) {
          if (item && item.displayTitle) titles[id] = item.displayTitle
        }
        return titles
      }
      if (Array.isArray(snapshot.items)) {
        for (const item of snapshot.items) {
          const id = item?.sessionId ?? item?.id
          if (id && item.displayTitle) titles[id] = item.displayTitle
        }
      }
      return titles
    }

    /** Subscribe to a snapshot source and re-render on change. */
    function useObservable(source, read) {
      const [value, setValue] = useState(() => read(source?.getSnapshot?.()))
      useEffect(() => {
        if (!source || typeof source.subscribe !== 'function') return undefined
        const update = () => setValue(read(source.getSnapshot?.()))
        update()
        return source.subscribe(update)
      }, [source])
      return value
    }

    function useWorkspaceSnapshot(ctx) {
      return useObservable(ctx.get('workspaces')?.list, snap => snap ?? { items: [] })
    }

    function useSessionTitles(ctx) {
      return useObservable(ctx.get('sessions')?.list, readSessionTitles)
    }

    /** POST a method on the plugin's same-origin HTTP API and unwrap the envelope. */
    async function callHost(method, args) {
      const response = await fetch('/workspace-organizer/api/' + encodeURIComponent(method), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args ?? {}),
      })
      let parsed = null
      try { parsed = await response.json() } catch { /* non-JSON response */ }
      if (!response.ok || !parsed || parsed.ok !== true) {
        throw new Error(parsed?.error?.message ?? ('HTTP ' + response.status))
      }
      return parsed.value
    }

    /** Full-page workspace organizer rendered into the `main` keyed slot. */
    function WorkspaceManagerPage(props) {
      const ctx = props.ctx
      const t = useLocale(ctx)
      const snapshot = useWorkspaceSnapshot(ctx)
      const workspaces = snapshot?.items ?? []
      const wsService = ctx.get('workspaces')
      const archived = new Set(snapshot?.archivedSessionIds ?? [])
      const sessionTitles = useSessionTitles(ctx)
      const [error, setError] = useState('')
      const [status, setStatus] = useState('')
      const [busy, setBusy] = useState(false)
      const [drag, setDrag] = useState(null)
      const [over, setOver] = useState(null)
      const [dialog, setDialog] = useState(null)
      const [childName, setChildName] = useState('')
      const dragRef = useRef(null)
      dragRef.current = drag

      const run = async (fn) => {
        setBusy(true)
        setError('')
        setStatus('')
        try {
          await fn()
          setStatus(t('done'))
        } catch (e) {
          setError((e && e.message) ? e.message : String(t('error')))
        } finally {
          setBusy(false)
        }
      }

      const order = workspaces.map(w => w.workspaceId)
      const sessionOrder = (workspaceId) =>
        workspaces.find(w => w.workspaceId === workspaceId)?.sessionIds ?? []

      const commitDrop = (target) => {
        const active = dragRef.current
        setDrag(null)
        setOver(null)
        if (!active || busy) return

        if (active.kind === 'session') {
          const ids = sessionOrder(target.workspaceId)
          const at = ids.indexOf(target.id)
          if (target.kind === 'session') {
            if (target.id === active.id) return
            const anchor = target.pos === 'before'
              ? target.id
              : (at >= 0 && at + 1 < ids.length && ids[at + 1] !== active.id ? ids[at + 1] : undefined)
            void run(() => callHost('moveSession', {
              sessionId: active.id, fromWorkspaceId: active.from,
              toWorkspaceId: target.workspaceId, beforeSessionId: anchor,
            }))
            return
          }
          if (target.workspaceId === active.from) {
            void run(() => wsService.insertSessionBefore(target.workspaceId, active.id))
            return
          }
          void run(() => callHost('moveSession', {
            sessionId: active.id, fromWorkspaceId: active.from, toWorkspaceId: target.workspaceId,
          }))
          return
        }

        if (active.kind === 'workspace') {
          if (active.id === target.workspaceId) return
          if (target.kind === 'session') {
            void run(() => callHost('mergeWorkspace', {
              sourceWorkspaceId: active.id, targetWorkspaceId: target.workspaceId,
            }))
            return
          }
          const at = order.indexOf(target.workspaceId)
          if (over?.pos === 'after') {
            const nextId = at >= 0 && at + 1 < order.length ? order[at + 1] : undefined
            if (nextId !== active.id) {
              void run(() => wsService.insertBefore(active.id, nextId))
              return
            }
          }
          void run(() => wsService.insertBefore(active.id, target.workspaceId))
        }
      }

      const onDragStart = (e, payload) => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData(payload.kind === 'session' ? SESSION_DRAG : WORKSPACE_DRAG,
          JSON.stringify(payload))
        e.dataTransfer.setData('text/plain', payload.id)
        setDrag(payload)
      }

      const readDrag = (e) => {
        try {
          if (e.dataTransfer.types.includes(SESSION_DRAG)) {
            const raw = e.dataTransfer.getData(SESSION_DRAG)
            return raw ? { kind: 'session', ...JSON.parse(raw) } : dragRef.current
          }
          if (e.dataTransfer.types.includes(WORKSPACE_DRAG)) {
            const raw = e.dataTransfer.getData(WORKSPACE_DRAG)
            return raw ? { kind: 'workspace', ...JSON.parse(raw) } : dragRef.current
          }
        } catch { /* fall through to local drag state */ }
        return dragRef.current
      }

      const onDragOver = (e, target) => {
        const active = readDrag(e)
        if (!active || busy) return
        if (active.kind === 'session' && target.kind === 'session' && active.id === target.id) return
        if (active.kind === 'workspace' && active.id === target.workspaceId) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        const rect = e.currentTarget.getBoundingClientRect()
        const pos = (e.clientY > rect.top + rect.height / 2) ? 'after' : 'before'
        if (!over || over.id !== target.id || over.pos !== pos || over.kind !== target.kind) {
          setOver({ ...target, pos })
        }
      }

      const onDrop = (e, target) => {
        const active = readDrag(e)
        if (!active) return
        e.preventDefault()
        e.stopPropagation()
        commitDrop(target)
      }

      const onDragEnd = () => {
        setDrag(null)
        setOver(null)
      }

      return h('div', { className: 'wog-page' },
        h('style', null, CSS),
        h('div', { className: 'wog-panel' },
          h('div', { className: 'wog-head' },
            h('span', null, t('title')),
            busy && h('span', { className: 'wog-badge' }, t('busy')),
          ),
          h('p', { className: 'wog-hint' }, t('hint')),
          h('div', { className: 'wog-list' },
            workspaces.length === 0 && h('div', { className: 'wog-badge' }, t('empty')),
            workspaces.map(ws => {
              const wsOver = over && over.kind === 'workspace' && over.id === ws.workspaceId
              const target = { kind: 'workspace', id: ws.workspaceId, workspaceId: ws.workspaceId }
              return h('div', {
                key: ws.workspaceId, className: 'wog-ws', 'data-over': Boolean(wsOver),
                onDragOver: e => onDragOver(e, target), onDrop: e => onDrop(e, target),
              },
                h('div', {
                  className: 'wog-ws-head', draggable: true,
                  onDragStart: e => onDragStart(e, { ...target, from: ws.workspaceId }),
                  onDragEnd,
                },
                  h(Icon, { name: 'grip', size: 12 }),
                  h(Icon, { name: 'folder', size: 15 }),
                  h('span', { className: 'wog-name', title: ws.title }, ws.title || basename(ws.path)),
                  h('span', { className: 'wog-kind' }, t('kindDir')),
                  h('span', { className: 'wog-actions' },
                    h('button', {
                      type: 'button', className: 'wog-iconbtn',
                      'aria-label': t('delete'), title: t('delete'), 'data-danger': 'true',
                      onClick: () => setDialog({ kind: 'delete', workspaceId: ws.workspaceId, title: ws.title }),
                    }, h(Icon, { name: 'trash' })),
                  ),
                ),
                h('span', { className: 'wog-path', title: ws.path }, ws.path),
                h('div', { className: 'wog-sessions' },
                  ws.sessionIds.length === 0 && h('div', { className: 'wog-badge' }, t('sessions') + ': 0'),
                  ws.sessionIds.map(sid => {
                    const sTarget = { kind: 'session', id: sid, workspaceId: ws.workspaceId }
                    const isOver = over && over.kind === 'session' && over.id === sid
                    const title = sessionTitles[sid] || sid.slice(0, 8)
                    return h('div', {
                      key: sid, className: 'wog-session', 'data-over': Boolean(isOver),
                      draggable: true, title: ws.path + ' | ' + sid,
                      onDragStart: e => onDragStart(e, { ...sTarget, from: ws.workspaceId }),
                      onDragEnd,
                      onDragOver: e => onDragOver(e, sTarget), onDrop: e => onDrop(e, sTarget),
                    },
                      h(Icon, { name: 'chat', size: 13 }),
                      h('span', { className: 'wog-kind wog-kind-session' }, t('kindSession')),
                      h('span', { className: 'wog-session-title' }, title),
                      archived.has(sid) && h('span', { className: 'wog-badge' }, t('archived')),
                      h('button', {
                        type: 'button', className: 'wog-iconbtn',
                        'aria-label': t('deleteSession'), title: t('deleteSession'), 'data-danger': 'true',
                        onClick: e => {
                          e.stopPropagation()
                          if (typeof window !== 'undefined' && typeof window.confirm === 'function'
                            && !window.confirm(t('confirmDeleteSession') + '\n' + title)) return
                          void run(() => callHost('deleteSession', { sessionId: sid }))
                        },
                      }, h(Icon, { name: 'trash', size: 13 })),
                    )
                  }),
                ),
              )
            })
          ),
          dialog && h(Dialog, {
            dialog, t, workspaces, childName, setChildName,
            onClose: () => setDialog(null),
            onMerge: (source, target) => {
              setDialog(null)
              void run(() => callHost('mergeWorkspace', { sourceWorkspaceId: source, targetWorkspaceId: target }))
            },
            onAsChild: (source, target, name) => {
              setDialog(null)
              void run(() => callHost('moveWorkspaceToChild', {
                sourceWorkspaceId: source, targetWorkspaceId: target,
                childPath: childPathOf(target.path, name.trim()), title: name.trim(),
              }))
            },
            onDeleteWorkspace: id => {
              setDialog(null)
              void run(() => wsService.delete(id))
            },
          }),
          error && h('div', { className: 'wog-error', role: 'alert' }, error),
          status && !error && h('div', { className: 'wog-status', role: 'status' }, status),
        ),
        drag && h('div', { className: 'wog-draghint', 'aria-hidden': true },
          drag.kind === 'session' ? t('dropSession') : t('dropWorkspace'),
        ),
      )
    }

    /** Confirmation and merge/sub-child dialog bar shown under the list. */
    function Dialog({ dialog, t, workspaces, childName, setChildName, onClose, onMerge, onAsChild, onDeleteWorkspace }) {
      if (dialog.kind === 'delete') {
        return h('div', { className: 'wog-dialog' },
          h('div', null, t('confirmDelete')),
          h('div', { className: 'wog-path' }, dialog.title),
          h('div', { className: 'wog-dialog-btns' },
            h('button', { type: 'button', className: 'wog-btn', onClick: onClose }, t('cancel')),
            h('button', {
              type: 'button', className: 'wog-btn', 'data-primary': 'true',
              onClick: () => onDeleteWorkspace(dialog.workspaceId),
            }, t('delete')),
          ),
        )
      }
      if (dialog.kind !== 'workspace-target') return null
      const target = workspaces.find(w => w.workspaceId === dialog.target)
      return h('div', { className: 'wog-dialog' },
        h('div', null, t('asChild') + ': ' + (target ? target.title : '')),
        h('input', {
          className: 'wog-field', placeholder: t('childName'), value: childName,
          onChange: e => setChildName(e.target.value),
        }),
        h('div', { className: 'wog-dialog-btns' },
          h('button', { type: 'button', className: 'wog-btn', onClick: onClose }, t('cancel')),
          h('button', {
            type: 'button', className: 'wog-btn',
            onClick: () => onMerge(dialog.source, dialog.target),
          }, t('merge')),
          h('button', {
            type: 'button', className: 'wog-btn', 'data-primary': 'true',
            onClick: () => {
              if (target) onAsChild(dialog.source, target, childName)
            },
          }, t('asChild')),
        ),
      )
    }

    return {
      inject: ['slots', 'locale', 'workspaces', 'sessions'],
      apply(ctx) {
        const locale = ctx.get('locale')
        if (locale) {
          ctx.effect(() => locale.register(NS, 'en', tFallback.en))
          ctx.effect(() => locale.register(NS, 'zh', tFallback.zh))
        }
        const t = localeOf(ctx)
        // Sidebar list row (same mechanism XD Pool uses), above it (order 20).
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 15,
          label: () => t('nav'),
        }, (props) => h(Icon, { name: 'folder', size: props.size || 16 })))
        // Dedicated full page shown in the main column.
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, (props) => h(WorkspaceManagerPage, { ...props, ctx })))
      },
    }
  },
})
