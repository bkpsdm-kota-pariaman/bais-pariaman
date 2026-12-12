const fs = require('fs');
const vm = require('vm');

function loadApp(fetchImpl) {
  const source = fs.readFileSync(require.resolve('../../src/Views/pwa/js/app.js'), 'utf8');
  const context = {
    console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    URL,
    URLSearchParams,
    Date,
    Promise,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    JSON,
    Error,
    Number,
    String,
    RegExp,
    Object,
    Array,
    FormData: class FormData { append() {} },
    File: class File {},
    Blob,
    atob: global.atob,
    localStorage: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
    sessionStorage: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
    localforage: { getItem: jest.fn(() => Promise.resolve('token-uji')), setItem: jest.fn(), config: jest.fn() },
    Swal: { fire: jest.fn(() => Promise.resolve({})) },
    QRCode: function QRCode() {},
    fetch: fetchImpl,
    navigator: { userAgent: 'Android', vendor: '', mediaDevices: {} },
    location: { hash: '', href: '' },
    history: { back: jest.fn(), pushState: jest.fn() },
    document: {
      getElementById: jest.fn(() => null),
      querySelectorAll: jest.fn(() => []),
      querySelector: jest.fn(() => null),
      addEventListener: jest.fn(),
      visibilityState: 'visible',
      body: {},
      createElement: jest.fn(() => ({})),
    },
    window: null,
    module: { exports: {} },
  };
  context.window = context;
  context.window.addEventListener = jest.fn();
  context.window.scrollTo = jest.fn();
  context.window.matchMedia = jest.fn(() => ({ matches: false }));
  vm.createContext(context);
  vm.runInContext(
    `${source}\n;globalThis.__appTest = { handleServerValidation, isWorkerFallbackError, workerErrorWithStatus };`,
    context
  );
  return { context, app: context.__appTest };
}

const JADWAL_DATA = { kode_akses: 'KODE12', judul: 'Apel Pagi', kategori: 'Apel' };

function jsonResponse(status, body) {
  return {
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
    clone: () => jsonResponse(status, body),
  };
}

describe('handleServerValidation fallback Worker → server PHP', () => {
  it('memakai data Worker bila response sukses (tanpa fallback)', async () => {
    const calls = [];
    const fetchImpl = jest.fn((url) => {
      calls.push(url);
      return Promise.resolve(jsonResponse(200, { status: true, code: 200, message: 'ok', data: JADWAL_DATA }));
    });
    const { app } = loadApp(fetchImpl);

    const data = await app.handleServerValidation('KODE12');

    expect(data).toEqual(JADWAL_DATA);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('workers.dev');
  });

  // Inti bug: 504 dulu lolos karena filter hanya mencari substring "500".
  it.each([500, 502, 503, 504, 520, 522, 525])(
    'fallback ke server PHP saat Worker membalas HTTP %i',
    async (status) => {
      const calls = [];
      const fetchImpl = jest.fn((url) => {
        calls.push(url);
        if (url.includes('workers.dev')) {
          return Promise.resolve(jsonResponse(status, { status: false, code: status, message: 'gateway error' }));
        }
        return Promise.resolve(jsonResponse(200, { status: true, code: 200, message: 'ok', data: JADWAL_DATA }));
      });
      const { app } = loadApp(fetchImpl);

      const data = await app.handleServerValidation('KODE12');

      expect(data).toEqual(JADWAL_DATA);
      expect(calls).toHaveLength(2);
      expect(calls[1]).toContain('lila.pariamankota.go.id');
    }
  );

  it('fallback saat Worker tidak bisa dihubungi (Safari: "Load failed")', async () => {
    const calls = [];
    const fetchImpl = jest.fn((url) => {
      calls.push(url);
      if (url.includes('workers.dev')) {
        return Promise.reject(new TypeError('Load failed'));
      }
      return Promise.resolve(jsonResponse(200, { status: true, code: 200, message: 'ok', data: JADWAL_DATA }));
    });
    const { app } = loadApp(fetchImpl);

    const data = await app.handleServerValidation('KODE12');

    expect(data).toEqual(JADWAL_DATA);
    expect(calls).toHaveLength(2);
  });

  it.each([
    'Failed to fetch',
    'Load failed',
    'NetworkError when attempting to fetch resource.',
    'net::ERR_CONNECTION_TIMED_OUT',
    'net::ERR_TIMED_OUT',
    'net::ERR_INTERNET_DISCONNECTED',
  ])('fallback untuk error jaringan "%s"', async (message) => {
    const calls = [];
    const fetchImpl = jest.fn((url) => {
      calls.push(url);
      if (url.includes('workers.dev')) {
        return Promise.reject(new TypeError(message));
      }
      return Promise.resolve(jsonResponse(200, { status: true, code: 200, message: 'ok', data: JADWAL_DATA }));
    });
    const { app } = loadApp(fetchImpl);

    const data = await app.handleServerValidation('KODE12');

    expect(data).toEqual(JADWAL_DATA);
    expect(calls).toHaveLength(2);
  });

  it('tidak fallback saat Worker membalas 4xx bisnis', async () => {
    const calls = [];
    const fetchImpl = jest.fn((url) => {
      calls.push(url);
      return Promise.resolve(jsonResponse(200, { status: false, code: 403, message: 'Absensi belum dibuka.' }));
    });
    const { app } = loadApp(fetchImpl);

    await expect(app.handleServerValidation('KODE12')).rejects.toThrow('Absensi belum dibuka.');
    expect(calls).toHaveLength(1);
  });

  it('fallback saat Cache MISS (404)', async () => {
    const calls = [];
    const fetchImpl = jest.fn((url) => {
      calls.push(url);
      if (url.includes('workers.dev')) {
        return Promise.resolve(jsonResponse(200, { status: false, code: 404, message: 'Jadwal tidak ditemukan.' }));
      }
      return Promise.resolve(jsonResponse(200, { status: true, code: 200, message: 'ok', data: JADWAL_DATA }));
    });
    const { app } = loadApp(fetchImpl);

    const data = await app.handleServerValidation('KODE12');

    expect(data).toEqual(JADWAL_DATA);
    expect(calls).toHaveLength(2);
  });
});

describe('isWorkerFallbackError', () => {
  const { app } = loadApp(jest.fn());

  it('true untuk semua status 5xx', () => {
    [500, 502, 503, 504, 520, 522, 525].forEach((status) => {
      expect(app.isWorkerFallbackError(app.workerErrorWithStatus('x', status))).toBe(true);
    });
  });

  it('false untuk 4xx bisnis', () => {
    [400, 401, 403, 422].forEach((status) => {
      expect(app.isWorkerFallbackError(app.workerErrorWithStatus('x', status))).toBe(false);
    });
  });

  it('true untuk SyntaxError (body bukan JSON)', () => {
    expect(app.isWorkerFallbackError(new SyntaxError('Unexpected token <'))).toBe(true);
  });

  it('false untuk error tanpa status dan tanpa pola jaringan', () => {
    expect(app.isWorkerFallbackError(new Error('Kode akses tidak valid'))).toBe(false);
  });
});