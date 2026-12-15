import { isIP } from 'node:net';

export type LiferayCollection = 'field-notes' | 'simulations';
export type LiferayAuthMode = 'oauth2' | 'bearer' | 'basic';

export interface LiferayBindingConfig {
  configured: boolean;
  baseUrl: string;
  authMode: LiferayAuthMode;
  hasCredentials: boolean;
  fieldNotesEndpoint: string;
  simulationsEndpoint: string;
  allowPrivateNetwork: boolean;
  validationError: string | null;
}

export interface LiferayRequestResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  endpoint?: string;
}

const ERC_REGEX = /^[a-zA-Z0-9_-]{3,80}$/;
const ENDPOINT_PATH_REGEX = /^\/o\/[a-zA-Z0-9/_-]{2,120}$/;

let cachedOAuthToken: { token: string; expiresAtMs: number; cacheKey: string } | null = null;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower === 'metadata.google.internal' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::'
  ) {
    return true;
  }

  const ipVersion = isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map((p) => Number.parseInt(p, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  if (ipVersion === 6) {
    if (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:169.254.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }

  return false;
}

export function validateLiferayBaseUrl(
  rawUrl: string,
  allowPrivateNetwork: boolean
): { valid: boolean; normalizedUrl: string; error: string | null } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, normalizedUrl: '', error: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalizedUrl: '', error: 'LIFERAY_BASE_URL is not a valid URL.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'LIFERAY_BASE_URL must use https:// or http://.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      normalizedUrl: '',
      error: 'Do not embed credentials inside LIFERAY_BASE_URL.',
    };
  }

  if (!allowPrivateNetwork && isPrivateOrBlockedHost(parsed.hostname)) {
    return {
      valid: false,
      normalizedUrl: '',
      error:
        'Blocked private or loopback host for LIFERAY_BASE_URL. Set LIFERAY_ALLOW_PRIVATE_NETWORK="true" only for trusted internal Liferay instances.',
    };
  }

  const normalized = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  return { valid: true, normalizedUrl: normalized, error: null };
}

function sanitizeEndpointPath(raw: string | undefined, fallback: string): string {
  const candidate = (raw || '').trim();
  if (!candidate) return fallback;
  const cleaned = candidate.replace(/\/+$/, '');
  if (!ENDPOINT_PATH_REGEX.test(cleaned) || cleaned.includes('..')) {
    return fallback;
  }
  return cleaned;
}

export function getLiferayConfig(): LiferayBindingConfig {
  const allowPrivateNetwork = process.env.LIFERAY_ALLOW_PRIVATE_NETWORK === 'true';
  const rawBaseUrl = process.env.LIFERAY_BASE_URL || '';
  const urlCheck = validateLiferayBaseUrl(rawBaseUrl, allowPrivateNetwork);

  const rawAuthMode = (process.env.LIFERAY_AUTH_MODE || 'oauth2').toLowerCase();
  const authMode: LiferayAuthMode =
    rawAuthMode === 'bearer' || rawAuthMode === 'basic' ? rawAuthMode : 'oauth2';

  const hasOAuth = Boolean(
    process.env.LIFERAY_OAUTH_CLIENT_ID?.trim() && process.env.LIFERAY_OAUTH_CLIENT_SECRET?.trim()
  );
  const hasBearer = Boolean(process.env.LIFERAY_API_TOKEN?.trim());
  const hasBasic = Boolean(
    process.env.LIFERAY_BASIC_USER?.trim() && process.env.LIFERAY_BASIC_PASSWORD?.trim()
  );

  const hasCredentials =
    authMode === 'oauth2' ? hasOAuth : authMode === 'bearer' ? hasBearer : hasBasic;

  const fieldNotesEndpoint = sanitizeEndpointPath(
    process.env.LIFERAY_FIELD_NOTES_ENDPOINT,
    '/o/c/auggentfieldnotes'
  );
  const simulationsEndpoint = sanitizeEndpointPath(
    process.env.LIFERAY_SIMULATIONS_ENDPOINT,
    '/o/c/auggentsimulations'
  );

  return {
    configured: urlCheck.valid && hasCredentials,
    baseUrl: urlCheck.normalizedUrl,
    authMode,
    hasCredentials,
    fieldNotesEndpoint,
    simulationsEndpoint,
    allowPrivateNetwork,
    validationError: urlCheck.error,
  };
}

export function isValidCollection(value: string): value is LiferayCollection {
  return value === 'field-notes' || value === 'simulations';
}

export function isValidErc(erc: string): boolean {
  return ERC_REGEX.test(erc);
}

export function getEndpointForCollection(
  config: LiferayBindingConfig,
  collection: LiferayCollection
): string {
  return collection === 'field-notes' ? config.fieldNotesEndpoint : config.simulationsEndpoint;
}

async function resolveAuthHeader(config: LiferayBindingConfig): Promise<string> {
  if (config.authMode === 'bearer') {
    const token = process.env.LIFERAY_API_TOKEN?.trim();
    if (!token) throw new Error('LIFERAY_API_TOKEN is not configured.');
    return `Bearer ${token}`;
  }

  if (config.authMode === 'basic') {
    const user = process.env.LIFERAY_BASIC_USER?.trim() || '';
    const pass = process.env.LIFERAY_BASIC_PASSWORD?.trim() || '';
    if (!user || !pass) {
      throw new Error('LIFERAY_BASIC_USER and LIFERAY_BASIC_PASSWORD are required for basic auth.');
    }
    const encoded = Buffer.from(`${user}:${pass}`, 'utf8').toString('base64');
    return `Basic ${encoded}`;
  }

  // OAuth2 Client Credentials flow against Liferay DXP /o/oauth2/token
  const clientId = process.env.LIFERAY_OAUTH_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.LIFERAY_OAUTH_CLIENT_SECRET?.trim() || '';
  if (!clientId || !clientSecret) {
    throw new Error('LIFERAY_OAUTH_CLIENT_ID and LIFERAY_OAUTH_CLIENT_SECRET are required.');
  }

  const cacheKey = `${config.baseUrl}|${clientId}`;
  if (cachedOAuthToken && cachedOAuthToken.cacheKey === cacheKey && Date.now() < cachedOAuthToken.expiresAtMs) {
    return `Bearer ${cachedOAuthToken.token}`;
  }

  const tokenUrl = `${config.baseUrl}/o/oauth2/token`;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: body.toString(),
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) {
    throw new Error(`Liferay OAuth2 token exchange failed with status ${resp.status}.`);
  }

  const tokenPayload = (await resp.json()) as { access_token?: string; expires_in?: number };
  if (!tokenPayload.access_token) {
    throw new Error('Liferay OAuth2 response did not include an access_token.');
  }

  const ttlMs = Math.max(30, (tokenPayload.expires_in ?? 600) - 30) * 1000;
  cachedOAuthToken = {
    token: tokenPayload.access_token,
    expiresAtMs: Date.now() + ttlMs,
    cacheKey,
  };

  return `Bearer ${tokenPayload.access_token}`;
}

export async function liferayFetch<T = unknown>(
  relativePath: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
  } = {}
): Promise<LiferayRequestResult<T>> {
  const config = getLiferayConfig();
  if (config.validationError) {
    return { ok: false, status: 400, error: config.validationError };
  }
  if (!config.configured) {
    return {
      ok: false,
      status: 503,
      error:
        'Liferay DXP headless binding is not configured on the server. Set LIFERAY_BASE_URL and authentication credentials in your server environment.',
    };
  }

  const url = `${config.baseUrl}${relativePath}`;

  let authHeader: string;
  try {
    authHeader = await resolveAuthHeader(config);
  } catch (err) {
    return {
      ok: false,
      status: 401,
      endpoint: relativePath,
      error: err instanceof Error ? err.message : 'Unable to resolve Liferay credentials.',
    };
  }

  try {
    const headers: Record<string, string> = {
      Authorization: authHeader,
      Accept: 'application/json',
    };
    let serializedBody: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      serializedBody = JSON.stringify(options.body);
    }

    const resp = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: serializedBody,
      signal: AbortSignal.timeout(12000),
    });

    if (resp.status === 204) {
      return { ok: true, status: 204, endpoint: relativePath };
    }

    const contentType = resp.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await resp.json() : await resp.text();

    if (!resp.ok) {
      const detail =
        typeof payload === 'object' && payload !== null && 'title' in payload
          ? String((payload as { title?: unknown }).title)
          : typeof payload === 'object' && payload !== null && 'message' in payload
            ? String((payload as { message?: unknown }).message)
            : `Liferay DXP responded with HTTP ${resp.status}.`;
      return {
        ok: false,
        status: resp.status,
        endpoint: relativePath,
        error: detail,
      };
    }

    return {
      ok: true,
      status: resp.status,
      endpoint: relativePath,
      data: payload as T,
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'TimeoutError'
        ? 'Request to Liferay DXP timed out after 12 seconds.'
        : err instanceof Error
          ? err.message
          : 'Network error communicating with Liferay DXP.';
    return {
      ok: false,
      status: 502,
      endpoint: relativePath,
      error: msg,
    };
  }
}

export function sanitizeFieldNotePayload(input: Record<string, unknown>): Record<string, unknown> {
  const safeStr = (val: unknown, maxLen: number): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
  const safeNum = (val: unknown, fallback = 0): number => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  return {
    title: safeStr(input.title, 180) || 'Untitled Auggent Field Note',
    observation: safeStr(input.observation, 6000),
    chiModality: safeStr(input.chiModality, 48),
    developmentalStage: safeStr(input.developmentalStage, 48),
    eversionHours: safeNum(input.eversionHours, 0),
    opennessIndex: safeNum(input.opennessIndex, 0),
    contemplativePct: safeNum(input.contemplativePct, 0),
    meanVmemMv: safeNum(input.meanVmemMv, 0),
    kuramotoR: safeNum(input.kuramotoR, 0),
    activeCouplings: Math.round(safeNum(input.activeCouplings, 0)),
    liferayRadiusR: safeNum(input.liferayRadiusR, 0),
    ratchetClicks: Math.round(safeNum(input.ratchetClicks, 0)),
    paramsJson: safeStr(input.paramsJson, 12000),
    metricsJson: safeStr(input.metricsJson, 12000),
    recordedAtLabel: safeStr(input.recordedAtLabel, 64),
  };
}

export function sanitizeSimulationPayload(input: Record<string, unknown>): Record<string, unknown> {
  const safeStr = (val: unknown, maxLen: number): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
  const safeNum = (val: unknown, fallback = 0): number => {
    const n = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const simKind = input.simulationKind === 'dish' ? 'dish' : 'liferay-ratchet';

  return {
    title: safeStr(input.title, 180) || 'Auggent Simulation Snapshot',
    simulationKind: simKind,
    summaryNote: safeStr(input.summaryNote, 4000),
    liferayRadiusR: safeNum(input.liferayRadiusR, 0),
    ratchetClicks: Math.round(safeNum(input.ratchetClicks, 0)),
    presenceP: safeNum(input.presenceP, 0),
    couplingKappa: safeNum(input.couplingKappa, 0),
    noiseSigma: safeNum(input.noiseSigma, 0),
    expansionAlpha: safeNum(input.expansionAlpha, 0),
    thresholdThetaP: safeNum(input.thresholdThetaP, 0),
    meanVmemMv: safeNum(input.meanVmemMv, 0),
    kuramotoR: safeNum(input.kuramotoR, 0),
    parametersJson: safeStr(input.parametersJson, 12000),
    telemetryJson: safeStr(input.telemetryJson, 16000),
    recordedAtLabel: safeStr(input.recordedAtLabel, 64),
  };
}

/**
 * Ready-to-import Liferay DXP Object Definition schemas for
 * Control Panel -> Objects -> Import Object Definition.
 */
export function getLiferayObjectDefinitions() {
  return {
    auggentFieldNote: {
      active: true,
      enableCategorization: true,
      enableComments: false,
      enableObjectEntryHistory: true,
      externalReferenceCode: 'AUGGENT_FIELD_NOTE',
      label: { en_US: 'Auggent Field Note' },
      name: 'AuggentFieldNote',
      panelCategoryKey: 'control_panel.object',
      pluralLabel: { en_US: 'Auggent Field Notes' },
      restContextPath: '/o/c/auggentfieldnotes',
      scope: 'company',
      objectFields: [
        { DBType: 'String', businessType: 'Text', indexed: true, label: { en_US: 'Title' }, name: 'title', required: true },
        { DBType: 'Clob', businessType: 'LongText', indexed: true, label: { en_US: 'Observation' }, name: 'observation', required: false },
        { DBType: 'String', businessType: 'Text', indexed: true, label: { en_US: 'Chi Modality' }, name: 'chiModality', required: false },
        { DBType: 'String', businessType: 'Text', indexed: true, label: { en_US: 'Developmental Stage' }, name: 'developmentalStage', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Eversion Hours' }, name: 'eversionHours', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Openness Index' }, name: 'opennessIndex', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Contemplative Percent' }, name: 'contemplativePct', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Mean Vmem (mV)' }, name: 'meanVmemMv', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Kuramoto R' }, name: 'kuramotoR', required: false },
        { DBType: 'Integer', businessType: 'Integer', indexed: false, label: { en_US: 'Active Couplings' }, name: 'activeCouplings', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Liferay Radius R' }, name: 'liferayRadiusR', required: false },
        { DBType: 'Integer', businessType: 'Integer', indexed: false, label: { en_US: 'Ratchet Clicks' }, name: 'ratchetClicks', required: false },
        { DBType: 'Clob', businessType: 'LongText', indexed: false, label: { en_US: 'Parameters JSON' }, name: 'paramsJson', required: false },
        { DBType: 'Clob', businessType: 'LongText', indexed: false, label: { en_US: 'Metrics JSON' }, name: 'metricsJson', required: false },
        { DBType: 'String', businessType: 'Text', indexed: false, label: { en_US: 'Recorded At Label' }, name: 'recordedAtLabel', required: false },
      ],
    },
    auggentSimulation: {
      active: true,
      enableCategorization: true,
      enableComments: false,
      enableObjectEntryHistory: true,
      externalReferenceCode: 'AUGGENT_SIMULATION',
      label: { en_US: 'Auggent Simulation' },
      name: 'AuggentSimulation',
      panelCategoryKey: 'control_panel.object',
      pluralLabel: { en_US: 'Auggent Simulations' },
      restContextPath: '/o/c/auggentsimulations',
      scope: 'company',
      objectFields: [
        { DBType: 'String', businessType: 'Text', indexed: true, label: { en_US: 'Title' }, name: 'title', required: true },
        { DBType: 'String', businessType: 'Text', indexed: true, label: { en_US: 'Simulation Kind' }, name: 'simulationKind', required: true },
        { DBType: 'Clob', businessType: 'LongText', indexed: true, label: { en_US: 'Summary Note' }, name: 'summaryNote', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Liferay Radius R' }, name: 'liferayRadiusR', required: false },
        { DBType: 'Integer', businessType: 'Integer', indexed: false, label: { en_US: 'Ratchet Clicks' }, name: 'ratchetClicks', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Presence P' }, name: 'presenceP', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Coupling Kappa' }, name: 'couplingKappa', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Noise Sigma' }, name: 'noiseSigma', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Expansion Alpha' }, name: 'expansionAlpha', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Threshold Theta P' }, name: 'thresholdThetaP', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Mean Vmem (mV)' }, name: 'meanVmemMv', required: false },
        { DBType: 'Double', businessType: 'PrecisionDecimal', indexed: false, label: { en_US: 'Kuramoto R' }, name: 'kuramotoR', required: false },
        { DBType: 'Clob', businessType: 'LongText', indexed: false, label: { en_US: 'Parameters JSON' }, name: 'parametersJson', required: false },
        { DBType: 'Clob', businessType: 'LongText', indexed: false, label: { en_US: 'Telemetry JSON' }, name: 'telemetryJson', required: false },
        { DBType: 'String', businessType: 'Text', indexed: false, label: { en_US: 'Recorded At Label' }, name: 'recordedAtLabel', required: false },
      ],
    },
  };
}
