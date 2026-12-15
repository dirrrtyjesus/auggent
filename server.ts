import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getEndpointForCollection,
  getLiferayConfig,
  getLiferayObjectDefinitions,
  isValidCollection,
  isValidErc,
  liferayFetch,
  sanitizeFieldNotePayload,
  sanitizeSimulationPayload,
} from './server/liferayClient.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  // 1. Binding configuration status (never exposes secrets)
  app.get('/api/liferay/status', (_req, res) => {
    const config = getLiferayConfig();
    res.json({
      configured: config.configured,
      baseUrl: config.baseUrl || null,
      authMode: config.authMode,
      hasCredentials: config.hasCredentials,
      endpoints: {
        fieldNotes: config.fieldNotesEndpoint,
        simulations: config.simulationsEndpoint,
      },
      validationError: config.validationError,
    });
  });

  // 2. Downloadable Liferay DXP Object Definition JSON schemas
  app.get('/api/liferay/object-definitions', (_req, res) => {
    res.json(getLiferayObjectDefinitions());
  });

  // 3. Test live connection to configured Liferay DXP Headless Object endpoints
  app.post('/api/liferay/test-connection', async (_req, res) => {
    const config = getLiferayConfig();
    if (config.validationError) {
      res.status(400).json({ ok: false, error: config.validationError });
      return;
    }
    if (!config.configured) {
      res.status(503).json({
        ok: false,
        error:
          'Liferay DXP credentials are not set in the server environment. Configure LIFERAY_BASE_URL and OAuth2/Bearer/Basic credentials.',
      });
      return;
    }

    const [notesProbe, simsProbe] = await Promise.all([
      liferayFetch<{ totalCount?: number }>(`${config.fieldNotesEndpoint}?pageSize=1`),
      liferayFetch<{ totalCount?: number }>(`${config.simulationsEndpoint}?pageSize=1`),
    ]);

    const ok = notesProbe.ok && simsProbe.ok;
    res.status(ok ? 200 : 502).json({
      ok,
      baseUrl: config.baseUrl,
      authMode: config.authMode,
      fieldNotes: {
        endpoint: config.fieldNotesEndpoint,
        ok: notesProbe.ok,
        status: notesProbe.status,
        totalCount: notesProbe.data?.totalCount ?? null,
        error: notesProbe.error ?? null,
      },
      simulations: {
        endpoint: config.simulationsEndpoint,
        ok: simsProbe.ok,
        status: simsProbe.status,
        totalCount: simsProbe.data?.totalCount ?? null,
        error: simsProbe.error ?? null,
      },
    });
  });

  // 4. List remote Liferay DXP Object Entries for a collection
  app.get('/api/liferay/objects/:collection', async (req, res) => {
    const { collection } = req.params;
    if (!isValidCollection(collection)) {
      res.status(400).json({ ok: false, error: 'Unsupported Liferay object collection.' });
      return;
    }

    const pageSizeRaw = Number.parseInt(String(req.query.pageSize ?? '50'), 10);
    const pageSize = Number.isFinite(pageSizeRaw) ? Math.min(Math.max(pageSizeRaw, 1), 100) : 50;
    const config = getLiferayConfig();
    const endpoint = getEndpointForCollection(config, collection);

    const result = await liferayFetch<{ items?: unknown[]; totalCount?: number }>(
      `${endpoint}?pageSize=${pageSize}&sort=dateModified:desc`
    );

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, endpoint });
      return;
    }

    res.json({
      ok: true,
      endpoint,
      totalCount: result.data?.totalCount ?? 0,
      items: Array.isArray(result.data?.items) ? result.data.items : [],
    });
  });

  // 5. Idempotent upsert of an Object Entry by External Reference Code (ERC)
  app.put('/api/liferay/objects/:collection/by-external-reference-code/:erc', async (req, res) => {
    const { collection, erc } = req.params;
    if (!isValidCollection(collection)) {
      res.status(400).json({ ok: false, error: 'Unsupported Liferay object collection.' });
      return;
    }
    if (!isValidErc(erc)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid externalReferenceCode. Must be 3-80 alphanumeric, dash, or underscore characters.',
      });
      return;
    }
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      res.status(400).json({ ok: false, error: 'Request body must be a JSON object.' });
      return;
    }

    const sanitized =
      collection === 'field-notes'
        ? sanitizeFieldNotePayload(req.body as Record<string, unknown>)
        : sanitizeSimulationPayload(req.body as Record<string, unknown>);

    const config = getLiferayConfig();
    const endpoint = getEndpointForCollection(config, collection);
    const targetPath = `${endpoint}/by-external-reference-code/${encodeURIComponent(erc)}`;

    const result = await liferayFetch<Record<string, unknown>>(targetPath, {
      method: 'PUT',
      body: sanitized,
    });

    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, endpoint: targetPath });
      return;
    }

    res.json({
      ok: true,
      endpoint: targetPath,
      entry: result.data,
    });
  });

  // 6. Delete a synced Object Entry by External Reference Code
  app.delete('/api/liferay/objects/:collection/by-external-reference-code/:erc', async (req, res) => {
    const { collection, erc } = req.params;
    if (!isValidCollection(collection)) {
      res.status(400).json({ ok: false, error: 'Unsupported Liferay object collection.' });
      return;
    }
    if (!isValidErc(erc)) {
      res.status(400).json({ ok: false, error: 'Invalid externalReferenceCode.' });
      return;
    }

    const config = getLiferayConfig();
    const endpoint = getEndpointForCollection(config, collection);
    const targetPath = `${endpoint}/by-external-reference-code/${encodeURIComponent(erc)}`;

    const result = await liferayFetch(targetPath, { method: 'DELETE' });
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error, endpoint: targetPath });
      return;
    }

    res.json({ ok: true, deletedErc: erc });
  });

  // 7. Bidirectional batch sync: push local field notes & simulations + pull remote Liferay entries
  app.post('/api/liferay/sync', async (req, res) => {
    const config = getLiferayConfig();
    if (config.validationError) {
      res.status(400).json({ ok: false, error: config.validationError });
      return;
    }
    if (!config.configured) {
      res.status(503).json({
        ok: false,
        error:
          'Liferay DXP headless binding is not configured on the server. Configure LIFERAY_BASE_URL and credentials to sync.',
      });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
      fieldNotes?: Array<{ externalReferenceCode?: string; payload?: Record<string, unknown> }>;
      simulations?: Array<{ externalReferenceCode?: string; payload?: Record<string, unknown> }>;
    };

    const noteItems = Array.isArray(body.fieldNotes) ? body.fieldNotes.slice(0, 40) : [];
    const simItems = Array.isArray(body.simulations) ? body.simulations.slice(0, 40) : [];

    const pushResults = {
      fieldNotes: [] as Array<{
        externalReferenceCode: string;
        ok: boolean;
        liferayId?: string | number;
        dateModified?: string;
        error?: string;
      }>,
      simulations: [] as Array<{
        externalReferenceCode: string;
        ok: boolean;
        liferayId?: string | number;
        dateModified?: string;
        error?: string;
      }>,
    };

    for (const item of noteItems) {
      const erc = String(item.externalReferenceCode || '');
      if (!isValidErc(erc) || !item.payload || typeof item.payload !== 'object') {
        pushResults.fieldNotes.push({
          externalReferenceCode: erc,
          ok: false,
          error: 'Invalid ERC or payload.',
        });
        continue;
      }
      const sanitized = sanitizeFieldNotePayload(item.payload);
      const r = await liferayFetch<{ id?: string | number; dateModified?: string }>(
        `${config.fieldNotesEndpoint}/by-external-reference-code/${encodeURIComponent(erc)}`,
        { method: 'PUT', body: sanitized }
      );
      pushResults.fieldNotes.push({
        externalReferenceCode: erc,
        ok: r.ok,
        liferayId: r.data?.id,
        dateModified: r.data?.dateModified,
        error: r.error,
      });
    }

    for (const item of simItems) {
      const erc = String(item.externalReferenceCode || '');
      if (!isValidErc(erc) || !item.payload || typeof item.payload !== 'object') {
        pushResults.simulations.push({
          externalReferenceCode: erc,
          ok: false,
          error: 'Invalid ERC or payload.',
        });
        continue;
      }
      const sanitized = sanitizeSimulationPayload(item.payload);
      const r = await liferayFetch<{ id?: string | number; dateModified?: string }>(
        `${config.simulationsEndpoint}/by-external-reference-code/${encodeURIComponent(erc)}`,
        { method: 'PUT', body: sanitized }
      );
      pushResults.simulations.push({
        externalReferenceCode: erc,
        ok: r.ok,
        liferayId: r.data?.id,
        dateModified: r.data?.dateModified,
        error: r.error,
      });
    }

    const [remoteNotes, remoteSims] = await Promise.all([
      liferayFetch<{ items?: unknown[] }>(`${config.fieldNotesEndpoint}?pageSize=50&sort=dateModified:desc`),
      liferayFetch<{ items?: unknown[] }>(`${config.simulationsEndpoint}?pageSize=50&sort=dateModified:desc`),
    ]);

    res.json({
      ok: true,
      syncedAt: new Date().toISOString(),
      pushResults,
      remote: {
        fieldNotes: remoteNotes.ok && Array.isArray(remoteNotes.data?.items) ? remoteNotes.data.items : [],
        fieldNotesError: remoteNotes.ok ? null : remoteNotes.error ?? null,
        simulations: remoteSims.ok && Array.isArray(remoteSims.data?.items) ? remoteSims.data.items : [],
        simulationsError: remoteSims.ok ? null : remoteSims.error ?? null,
      },
    });
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Auggent server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
