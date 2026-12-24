import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createAudiobookService } from './audiobook.js'
import { createAppleBooksRoutes } from './host/apple-books-routes.js'
import { createAssetRoutes } from './host/assets-route.js'
import { createAudiobookRoutes } from './host/audiobook-routes.js'
import { createDiscussionRoutes } from './host/discussion-routes.js'
import { ROUTE_PREFIX, createHttp } from './host/http.js'
import { createLibraryHandlers } from './host/library.js'
import { createLinkRoutes } from './host/link-routes.js'
import { createBookkeepingRoutes, createRouteHandler } from './host/routes.js'
import { createStore } from './host/store.js'
import { createTtsRoutes, createTtsSecrets } from './host/tts-routes.js'
import {
  ShelfSidebarSnapshotController,
  SIDEBAR_SNAPSHOT_KEY,
  createSidebarSnapshotCommand,
  sidebarSnapshotProjection,
} from './sidebar.js'
import { createTagStore } from './tags.js'
import { createTtsService } from './tts.js'

/**
 * Local bookshelf library for the DSH Web GUI.
 *
 * The Host half owns the durable library: imported files live under
 * `$DSH_HOME/bookshelf/books`, metadata lives in `$DSH_HOME/bookshelf/library.json`,
 * and a small HTTP surface under `/bookshelf` serves the shelf and the file
 * bytes the browser readers need. Admission is delegated to DSH Connection
 * before any of the bookshelf handlers run.
 *
 * This entry point only composes the pieces: `host/**` holds the requests and
 * durable stores, `tts.js` and `audiobook.js` hold the speech services.
 */

export const inject = ['webServer', 'connection', 'directoryPickerController', 'commands', 'sessionProjections']

export function apply(ctx, options = {}) {
  const connection = ctx.connection
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const rootDir = join(home, 'bookshelf')
  const assetsDir = fileURLToPath(new URL('./assets', import.meta.url))

  const http = createHttp({ webServer: ctx.webServer })
  const store = createStore({ rootDir, tagStore: createTagStore({ rootDir }), logger: ctx.logger })
  const ttsSecrets = createTtsSecrets({
    rootDir,
    getService: (name) => (typeof ctx.get === 'function' ? ctx.get(name) : undefined),
  })
  const tts = createTtsService({
    rootDir,
    resolveSecret: ttsSecrets.resolveSecret,
    logger: ctx.logger,
    ...(options.tts || {}),
  })
  ctx.effect(() => () => tts.moss.dispose(), 'bookshelf: offline speech worker')
  const audiobooks = createAudiobookService({ rootDir, tts, logger: ctx.logger })

  const library = createLibraryHandlers({ http, store, audiobooks, logger: ctx.logger })
  const appleBooks = createAppleBooksRoutes({ http, store, logger: ctx.logger })

  // Dispatch order mirrors the original Host if-chain: link and Apple Books
  // routes first, then the bookkeeping endpoints, then read-aloud and
  // audiobook routes, then the book records and finally static assets.
  const routes = [
    ...createLinkRoutes({ http, store, directoryPickerController: ctx.directoryPickerController, logger: ctx.logger }),
    ...appleBooks.routes,
    ...createBookkeepingRoutes({ http, store }),
    ...createTtsRoutes({ http, tts, secrets: ttsSecrets, directoryPickerController: ctx.directoryPickerController }),
    ...createAudiobookRoutes({ http, audiobooks, findBook: library.findBook }),
    ...createDiscussionRoutes(),
    ...library.routes,
    ...createAssetRoutes({ http, assetsDir }),
  ]
  const handler = createRouteHandler({ http, routes, logger: ctx.logger, connection })

  // The Host composition injects both services. Tests that mount only the HTTP
  // shelf pass a minimal context, so keep the sidebar capability optional there.
  if (ctx.sessionProjections && ctx.commands) {
    // DSH 0.3.0 returns an effect-owned registration that is also awaitable for
    // a retained ProjectionHandle; reading through that handle replaces the
    // deprecated registry-level `stateOf`. DSH 0.2.x returns only a disposer and
    // keeps serving registry reads, so the reader falls back to the registry.
    let projectionHandle = null
    const readSidebarSnapshot = (session) => {
      if (projectionHandle !== null && typeof projectionHandle.stateOf === 'function') {
        return projectionHandle.stateOf(session)
      }
      return ctx.sessionProjections.stateOf(session, SIDEBAR_SNAPSHOT_KEY)
    }
    const sidebarSnapshots = new ShelfSidebarSnapshotController(readSidebarSnapshot, rootDir)
    ctx.effect(() => {
      const registration = ctx.sessionProjections.register(sidebarSnapshotProjection)
      if (registration && typeof registration.then === 'function') {
        Promise.resolve(registration).then((handle) => {
          if (handle && typeof handle.stateOf === 'function') projectionHandle = handle
        }).catch((error) => {
          ctx.logger.warn(error instanceof Error ? error : new Error(String(error)))
        })
      }
      return () => {
        projectionHandle = null
        return typeof registration === 'function' ? registration() : undefined
      }
    }, 'bookshelf: sidebar snapshot projection')
    ctx.effect(() => ctx.commands.register(createSidebarSnapshotCommand(sidebarSnapshots)), 'bookshelf: sidebar snapshot command')
  }
  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler }),
    'bookshelf: http routes',
  )
  void tts.load().catch((error) => ctx.logger.warn(error instanceof Error ? error : new Error(String(error))))
  ctx.logger.info(`bookshelf: library at ${rootDir}`)
  void appleBooks.migrateAppleLinks().catch((error) => {
    ctx.logger.warn(error instanceof Error ? error : new Error(String(error)))
  })
}
