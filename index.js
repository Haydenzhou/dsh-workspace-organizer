/**
 * Host half of dsh-workspace-organizer.
 *
 * Profile-installed bundles run outside the shipped package tree, so this
 * module imports only Node built-ins and reaches Cordis services through ctx.
 * The Client half calls these methods over the plugin's own same-origin HTTP
 * API (`/workspace-organizer/api/<method>`) registered below.
 *
 * All commands serialize through a private write chain and verify canonical
 * directory paths before committing, keeping workspace records consistent with
 * the registry's session header cwd index.
 */
import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, sep } from 'node:path'

/** Base path for the plugin's same-origin HTTP API. */
const API_PATH = '/workspace-organizer/api'

/** A same-origin browser request (no cross-site pages can drive the API). */
function requestIsTrusted(req) {
  const origin = req.headers && req.headers.origin
  // Chromium omits Origin on some same-origin GET/HEAD; our API is POST-only,
  // so a missing Origin means a non-browser caller (curl, another local app) —
  // allow those; the Host/Origin pair is what a browser always supplies.
  if (typeof origin !== 'string' || origin === '') return true
  if (origin === 'null') return true
  try {
    const url = new URL(origin)
    const host = typeof req.headers.host === 'string' ? req.headers.host : ''
    // Same-origin: the Origin authority must match the Host the request reached.
    return host !== '' && url.host === host
  } catch {
    return false
  }
}

async function readJsonBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    total += buffer.length
    if (total > 1024 * 1024) throw new Error('request body too large')
    chunks.push(buffer)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (!text.trim()) return {}
  const value = JSON.parse(text)
  return value !== null && typeof value === 'object' ? value : {}
}

function writeJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function writeError(res, status, code, message) {
  writeJson(res, status, { ok: false, error: { code, message } })
}

/** Resolve and canonicalize an existing directory. */
async function resolveDirectory(path) {
  if (typeof path !== 'string' || !path.trim() || !isAbsolute(path)) {
    throw new Error('a fully qualified directory path is required')
  }
  const canonical = await realpath(path)
  if (!(await stat(canonical)).isDirectory()) {
    throw new Error(`'${canonical}' is not a directory`)
  }
  return canonical
}

/** A path is a strict child of `parent` (both canonicalized). */
function isChildPath(parent, child) {
  if (typeof child !== 'string' || typeof parent !== 'string') return false
  const root = parent.endsWith(sep) ? parent : parent + sep
  return child.startsWith(root) && child.length > root.length
}

/** Compare two directory paths independent of slash style. */
function samePath(a, b) {
  return typeof a === 'string' && typeof b === 'string'
    && a.replace(/[\\/]+$/, '').replace(/\\/g, '/') === b.replace(/[\\/]+$/, '').replace(/\\/g, '/')
}

/** Resolve a Workspace's main directory from its default environment. */
function workspacePath(ctx, workspace) {
  const direct = workspace?.path
  if (typeof direct === 'string' && direct) return direct
  const envId = workspace?.defaultEnvironmentId
  if (envId && ctx.workspaceRegistry?.environments?.mainDirectory) {
    return ctx.workspaceRegistry.environments.mainDirectory(envId)
  }
  return undefined
}

/** Project one live registry Workspace into the plain value shape. */
function view(ctx, workspace) {
  return {
    workspaceId: workspace.id,
    path: workspacePath(ctx, workspace),
    title: workspace.title,
    sessionIds: [...workspace.sessionIds],
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  }
}

export const inject = ['workspaceRegistry', 'sessionPersistence', 'webServer']

export function apply(ctx) {
  const tail = { current: Promise.resolve() }
  const enqueue = (operation) => {
    const result = tail.current.then(operation)
    tail.current = result.then(() => undefined, () => undefined)
    return result
  }

  const readHeader = async (sessionId) => {
    const live = ctx.get('sessions')?.get?.(sessionId)
    if (live !== undefined) return live.header
    const persistence = ctx.get('sessionPersistence')
    if (!persistence) throw new Error('sessionPersistence service is unavailable')
    const headers = await persistence.list()
    const found = headers.find(snapshot => snapshot.header.id === sessionId)
    if (found === undefined) throw new Error(`session '${sessionId}' not found`)
    return found.header
  }

  const resolveMergeTarget = async (workspace, childPath, childTitle) => {
    if (childPath === undefined) return { workspace, beforeSessionId: undefined }
    const canonical = await resolveDirectory(childPath)
    if (!isChildPath(workspacePath(ctx, workspace), canonical)) {
      throw new Error('child directory must be inside the destination workspace')
    }
    const existing = await ctx.workspaceRegistry.resolveByPath(canonical)
    if (existing !== undefined) {
      const current = view(ctx, existing)
      return { workspace: existing, beforeSessionId: current.sessionIds[0] }
    }
    await ctx.workspaceRegistry.create(canonical, childTitle)
    const created = await ctx.workspaceRegistry.resolveByPath(canonical)
    const current = view(ctx, created)
    return { workspace: created, beforeSessionId: current.sessionIds[0] }
  }

  const api = {
    /** Move one session to another workspace, optionally before an anchor session. */
    moveSession(request) {
      return enqueue(async () => {
        const registry = ctx.workspaceRegistry
        const sessionId = request.sessionId
        const source = registry.get(request.fromWorkspaceId)
        const target = registry.get(request.toWorkspaceId)
        if (source === undefined || target === undefined) throw new Error('workspace not found')
        if (!source.sessionIds.includes(sessionId)) {
          throw new Error('session is not accounted by its source workspace')
        }
        const header = await readHeader(sessionId)
        if (header.cwd === undefined) throw new Error('cannot move session: its header carries no cwd')
        const cwd = await resolveDirectory(header.cwd)
        if (!samePath(workspacePath(ctx, target), cwd)) {
          throw new Error(`cannot move session into workspace '${workspacePath(ctx, target)}': its cwd resolves to '${cwd}'`)
        }
        const beforeId = request.beforeSessionId
        if (beforeId !== undefined && beforeId !== sessionId && !target.sessionIds.includes(beforeId)) {
          throw new Error('anchor session is not accounted by the target workspace')
        }
        if (source.id === target.id) {
          await target.insertSessionBefore(sessionId, beforeId)
          return { workspace: view(ctx, target) }
        }
        await source.detachSession(sessionId)
        try {
          await target.attachSession(sessionId)
          if (beforeId !== undefined) await target.insertSessionBefore(sessionId, beforeId)
        } catch (error) {
          await source.attachSession(sessionId)
          throw error
        }
        return { workspace: view(ctx, target) }
      })
    },

    /**
     * Merge one workspace's sessions into another workspace, preserving order,
     * then delete the source registration. Files and session logs stay intact.
     * With `childPath`, the target moves into that child directory first.
     */
    mergeWorkspace(request) {
      return enqueue(async () => {
        const registry = ctx.workspaceRegistry
        const source = registry.get(request.sourceWorkspaceId)
        const target = registry.get(request.targetWorkspaceId)
        if (source === undefined || target === undefined) throw new Error('workspace not found')
        if (source.id === target.id) throw new Error('cannot merge a workspace into itself')
        const resolved = await resolveMergeTarget(target, request.childPath, request.title)
        let anchor = resolved.beforeSessionId
        const entries = source.getSessionHeaders()
        for (let index = entries.length - 1; index >= 0; index--) {
          const sessionId = entries[index].id
          const header = await readHeader(sessionId)
          if (header.cwd === undefined) continue
          const cwd = await resolveDirectory(header.cwd)
          if (!samePath(cwd, workspacePath(ctx, resolved.workspace))) continue
          await source.detachSession(sessionId)
          await resolved.workspace.attachSession(sessionId)
          await resolved.workspace.insertSessionBefore(sessionId, anchor)
          anchor = sessionId
        }
        const remaining = source.sessionIds.length
        await registry.delete(source.id)
        return { workspace: view(ctx, resolved.workspace), remainingSessions: remaining }
      })
    },

    /**
     * Permanently delete one session (and its subagent/side descendants) via
     * the registry's native deleteSession. Workspace references and stored
     * history are removed by the registry itself.
     */
    deleteSession(request) {
      return enqueue(async () => {
        const sessionId = request && request.sessionId
        if (typeof sessionId !== 'string' || !sessionId) throw new Error('sessionId is required')
        const deleted = await ctx.workspaceRegistry.deleteSession(sessionId)
        return { deleted }
      })
    },

    /**
     * Move a workspace into a subdirectory of another workspace, creating a
     * nested child workspace registration there if none exists yet. Sessions
     * whose cwd matches the child become part of that child workspace.
     */
    moveWorkspaceToChild(request) {
      return enqueue(async () => {
        const registry = ctx.workspaceRegistry
        const source = registry.get(request.sourceWorkspaceId)
        const target = registry.get(request.targetWorkspaceId)
        if (source === undefined || target === undefined) throw new Error('workspace not found')
        if (source.id === target.id) throw new Error('cannot move a workspace into itself')
        const canonical = request.childPath === undefined
          ? workspacePath(ctx, target)
          : await resolveDirectory(request.childPath)
        if (!isChildPath(workspacePath(ctx, target), canonical)) {
          throw new Error('child directory must be inside the destination workspace')
        }
        const existing = await registry.resolveByPath(canonical)
        if (existing !== undefined && existing.id !== source.id) {
          const result = await api.mergeWorkspace({
            sourceWorkspaceId: source.id,
            targetWorkspaceId: existing.id,
          })
          return { ...result, childWorkspaceId: existing.id }
        }
        if (existing === undefined) await registry.create(canonical, request.title)
        const child = await registry.resolveByPath(canonical)
        for (const sessionId of source.sessionIds) {
          const header = await readHeader(sessionId)
          if (header.cwd === undefined) continue
          const cwd = await resolveDirectory(header.cwd)
          if (!samePath(cwd, workspacePath(ctx, child))) continue
          await source.detachSession(sessionId)
          await child.attachSession(sessionId)
        }
        return { workspace: view(ctx, child), childWorkspaceId: child.id }
      })
    },
  }

  // Same-origin HTTP API for the Client half (no global `host` object exists).
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PATH,
    handler: async (req, res) => {
      if (!requestIsTrusted(req)) {
        writeError(res, 403, 'forbidden', 'forbidden')
        return
      }
      if (req.method !== 'POST') {
        writeError(res, 405, 'method', 'method not allowed')
        return
      }
      const pathname = new URL(req.url || '/', 'http://dsh.internal').pathname
      let method = pathname.startsWith(API_PATH + '/') ? pathname.slice(API_PATH.length + 1) : ''
      try { method = decodeURIComponent(method) } catch { method = '' }
      const fn = Object.prototype.hasOwnProperty.call(api, method) ? api[method] : undefined
      if (typeof fn !== 'function' || method.includes('/')) {
        writeError(res, 404, 'not-found', 'unknown method')
        return
      }
      try {
        writeJson(res, 200, { ok: true, value: await fn(await readJsonBody(req)) })
      } catch (error) {
        writeError(res, 400, 'error', error instanceof Error ? error.message : String(error))
      }
    },
  }), 'workspace-organizer: api routes')
  return api
}
