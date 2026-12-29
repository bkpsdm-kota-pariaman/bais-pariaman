const fs = require('fs');
const vm = require('vm');

function loadApp() {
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
    localforage: { getItem: jest.fn(), setItem: jest.fn(), config: jest.fn() },
    Swal: { fire: jest.fn(() => Promise.resolve({})) },
    QRCode: function QRCode() {},
    fetch: jest.fn(),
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
    `${source}\n;globalThis.__appTest = { hitungRentangBulanan, labelBulanIndonesia, warnaStatusKehadiran, htmlKartuRiwayat, ambilRiwayatAbsensi, statusBisaDikonfirmasi };`,
    context
  );
  return context;
}

describe('hitungRentangBulanan', () => {
  it('menghitung rentang 1 bulan penuh untuk bulan 31 hari', () => {
    const app = loadApp();
    expect(app.__appTest.hitungRentangBulanan(2026, 1)).toEqual({
      start_date: '2026-01-01',
      end_date: '2026-01-31',
    });
  });

  it('menangani bulan dengan 28 hari', () => {
    const app = loadApp();
    expect(app.__appTest.hitungRentangBulanan(2026, 2)).toEqual({
      start_date: '2026-02-01',
      end_date: '2026-02-28',
    });
  });

  it('menangani tahun kabisat', () => {
    const app = loadApp();
    expect(app.__appTest.hitungRentangBulanan(2024, 2)).toEqual({
      start_date: '2024-02-01',
      end_date: '2024-02-29',
    });
  });

  it('menangani bulan dengan 30 hari', () => {
    const app = loadApp();
    expect(app.__appTest.hitungRentangBulanan(2026, 4)).toEqual({
      start_date: '2026-04-01',
      end_date: '2026-04-30',
    });
  });

  it('menolak bulan atau tahun tidak valid', () => {
    const app = loadApp();
    expect(app.__appTest.hitungRentangBulanan(2026, 0)).toBeNull();
    expect(app.__appTest.hitungRentangBulanan(2026, 13)).toBeNull();
    expect(app.__appTest.hitungRentangBulanan(0, 5)).toBeNull();
  });
});

describe('riwayat absensi presentation helpers', () => {
  it('label bulan sesuai nama Indonesia', () => {
    const app = loadApp();
    expect(app.__appTest.labelBulanIndonesia(1)).toBe('Januari');
    expect(app.__appTest.labelBulanIndonesia(12)).toBe('Desember');
  });

  it('warna badge mengikuti status kehadiran', () => {
    const app = loadApp();
    expect(app.__appTest.warnaStatusKehadiran('Hadir')).toContain('green');
    expect(app.__appTest.warnaStatusKehadiran('Alpa')).toContain('red');
    expect(app.__appTest.warnaStatusKehadiran('Sakit')).toContain('amber');
    expect(app.__appTest.warnaStatusKehadiran('Cuti')).toContain('blue');
    expect(app.__appTest.warnaStatusKehadiran('Dinas Luar Daerah')).toContain('indigo');
  });

  it('escape HTML pada field dari server', () => {
    const app = loadApp();
    const html = app.__appTest.htmlKartuRiwayat({
      judul: '<script>alert(1)</script>',
      status_kehadiran: 'Hadir',
      waktu_absen: '2026-12-01 08:00:00',
    }, true);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('ambilRiwayatAbsensi', () => {
  it('mengirim query limit dan rentang tanggal ke endpoint', async () => {
    const app = loadApp();
    app.localforage.getItem.mockResolvedValue('header.eyJkYXRhIjp7Im5pcCI6IjEyMyJ9fQ.sig');
    const fetchCalls = [];
    global.fetch = jest.fn((url) => {
      fetchCalls.push(url);
      return Promise.resolve({
        status: 200,
        json: () => Promise.resolve({ status: true, code: 200, message: 'ok', data: { data: [], pagination: { total_rows: 0 } } }),
      });
    });
    app.fetch = global.fetch;

    const result = await app.__appTest.ambilRiwayatAbsensi({
      limit: 5,
      start_date: '2026-12-01',
      end_date: '2026-12-31',
    });

    expect(result.ok).toBe(true);
    expect(fetchCalls).toHaveLength(1);
    expect(fetchCalls[0]).toContain('/riwayat-absensi');
    expect(fetchCalls[0]).toContain('limit=5');
    expect(fetchCalls[0]).toContain('start_date=2026-12-01');
    expect(fetchCalls[0]).toContain('end_date=2026-12-31');
  });

  it('mengembalikan gagal bila token tidak ada', async () => {
    const app = loadApp();
    app.localforage.getItem.mockResolvedValue(null);

    const result = await app.__appTest.ambilRiwayatAbsensi({ limit: 5 });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('Login');
  });
});

function loadAppWithDom(overrides = {}) {
  const source = fs.readFileSync(require.resolve('../../src/Views/pwa/js/app.js'), 'utf8');
  const elements = new Map();
  const el = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        id,
        value: '',
        innerHTML: '',
        innerText: '',
        textContent: '',
        dataset: {},
        style: {},
        classList: {
          add: (...c) => c.forEach(x => classes.add(x)),
          remove: (...c) => c.forEach(x => classes.delete(x)),
          contains: (c) => classes.has(c),
          toggle: (c) => (classes.has(c) ? classes.delete(c) : classes.add(c)),
        },
        appendChild: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      });
    }
    return elements.get(id);
  };
  const store = new Map(Object.entries(overrides.store || {}));
  const context = {
    console: { log: jest.fn(), warn: jest.fn(), error: jest.fn() },
    URL,
    URLSearchParams,
    Date,
    Math,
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
    localforage: {
      getItem: jest.fn((k) => Promise.resolve(store.has(k) ? store.get(k) : null)),
      setItem: jest.fn((k, v) => { store.set(k, v); return Promise.resolve(v); }),
      removeItem: jest.fn((k) => { store.delete(k); return Promise.resolve(); }),
      config: jest.fn(),
    },
    Swal: { fire: jest.fn(() => Promise.resolve({})) },
    QRCode: function QRCode() {},
    fetch: overrides.fetch || jest.fn(),
    navigator: { userAgent: 'Android', vendor: '', mediaDevices: {} },
    location: { hash: '', href: '' },
    history: { back: jest.fn(), pushState: jest.fn() },
    document: {
      getElementById: (id) => el(id),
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
    `${source}\n;globalThis.__appTest = { tandaiRiwayatSedangDiproses, mulaiCountdownRiwayat, hapusRiwayatPending, muatRiwayatAbsensi, RIWAYAT_PENDING_KEY };`,
    context
  );
  return { context, store, elements, el, app: context.__appTest };
}

describe('hitung mundur riwayat setelah submit absensi', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('menyimpan batas waktu (deadline), bukan sisa detik', async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const { app, store, el } = loadAppWithDom();
    el('countdownRiwayat');
    el('countdownRiwayatTeks');
    el('listRiwayatLokal');

    await app.tandaiRiwayatSedangDiproses();

    expect(store.get('riwayat_pending_until')).toBe(now + 20000);
    app.hapusRiwayatPending();
  });

  it('menyembunyikan daftar riwayat dan menampilkan hitung mundur', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const { app, el } = loadAppWithDom({
      store: { riwayat_pending_until: 1_800_000_000_000 + 20000 },
    });
    const box = el('countdownRiwayat');
    const teks = el('countdownRiwayatTeks');
    const list = el('listRiwayatLokal');

    const aktif = await app.mulaiCountdownRiwayat();

    expect(aktif).toBe(true);
    expect(box.classList.contains('hidden-view')).toBe(false);
    expect(list.classList.contains('hidden-view')).toBe(true);
    expect(teks.textContent).toContain('Data absensi kegiatan Anda sedang diproses');
    expect(teks.textContent).toContain('20 detik');
    app.hapusRiwayatPending();
  });

  it('meneruskan hitung mundur dari deadline walau browser ditutup lalu dibuka lagi', async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now + 7000);
    // Deadline tersimpan 7 detik yang lalu → seharusnya tersisa 13 detik.
    const { app, el } = loadAppWithDom({
      store: { riwayat_pending_until: now + 20000 },
    });
    el('countdownRiwayat');
    const teks = el('countdownRiwayatTeks');
    el('listRiwayatLokal');

    const aktif = await app.mulaiCountdownRiwayat();

    expect(aktif).toBe(true);
    expect(teks.textContent).toContain('13 detik');
    app.hapusRiwayatPending();
  });

  it('mereset state dan memuat ulang riwayat setelah hitung mundur selesai', async () => {
    let now = 1_800_000_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const fetchMock = jest.fn(() => Promise.resolve({
      status: 200,
      json: () => Promise.resolve({ status: true, code: 200, data: { data: [], pagination: { total_rows: 0 } } }),
    }));
    const { app, store, el } = loadAppWithDom({
      store: {
        riwayat_pending_until: now + 2000,
        asn_jwt_token: 'header.eyJkYXRhIjp7Im5pcCI6IjEyMyJ9fQ.sig',
      },
      fetch: fetchMock,
    });
    const box = el('countdownRiwayat');
    el('countdownRiwayatTeks');
    const list = el('listRiwayatLokal');

    await app.mulaiCountdownRiwayat();
    expect(box.classList.contains('hidden-view')).toBe(false);

    now += 2000;
    jest.advanceTimersByTime(1000);
    // Callback interval bersifat async (hapus state -> muat ulang -> fetch).
    // Kembali ke timer asli lalu beri kesempatan rantai promise selesai.
    jest.useRealTimers();
    const tunggu = () => new Promise((resolve) => setTimeout(resolve, 0));
    await tunggu();
    await tunggu();
    await tunggu();

    expect(store.has('riwayat_pending_until')).toBe(false);
    expect(box.classList.contains('hidden-view')).toBe(true);
    expect(fetchMock).toHaveBeenCalled();
  });

  it('menganggap deadline kedaluwarsa sudah tidak aktif', async () => {
    const now = 1_800_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const { app, store, el } = loadAppWithDom({
      store: { riwayat_pending_until: now - 1 },
    });
    el('countdownRiwayat');
    el('countdownRiwayatTeks');
    el('listRiwayatLokal');

    const aktif = await app.mulaiCountdownRiwayat();

    expect(aktif).toBe(false);
    expect(store.has('riwayat_pending_until')).toBe(false);
  });
});

describe('konfirmasi ketidakhadiran pada kartu riwayat', () => {
  it('hanya status Alpa yang belum dikonfirmasi yang bisa dikonfirmasi', () => {
    const app = loadApp();
    const { statusBisaDikonfirmasi } = app.__appTest;

    expect(statusBisaDikonfirmasi({ status_kehadiran: 'Alpa', status_verifikasi: 'ALPA' })).toBe(true);
    expect(statusBisaDikonfirmasi({ status_kehadiran: 'Alpa', status_verifikasi: '' })).toBe(true);
    expect(statusBisaDikonfirmasi({ status_kehadiran: 'Hadir', status_verifikasi: 'Terverifikasi Sistem' })).toBe(false);
    // Sudah dikonfirmasi -> menunggu verifikasi admin, tidak boleh dikonfirmasi lagi
    expect(statusBisaDikonfirmasi({ status_kehadiran: 'Alpa', status_verifikasi: 'Menunggu Verifikasi Admin' })).toBe(false);
  });

  it('kartu ringkas (dashboard) tidak menampilkan tombol konfirmasi', () => {
    const app = loadApp();
    const html = app.__appTest.htmlKartuRiwayat({
      judul: 'Apel Pagi',
      status_kehadiran: 'Alpa',
      status_verifikasi: 'ALPA',
      waktu_absen: '2026-12-01 08:00:00',
    }, false);
    expect(html).not.toContain('Konfirmasi Ketidakhadiran');
  });

  it('kartu lengkap Alpa menampilkan tombol konfirmasi dengan kode akses', () => {
    const app = loadApp();
    const html = app.__appTest.htmlKartuRiwayat({
      judul: 'Apel Pagi',
      kode_akses: 'KODE12',
      status_kehadiran: 'Alpa',
      status_verifikasi: 'ALPA',
      waktu_absen: '2026-12-01 08:00:00',
    }, true);
    expect(html).toContain('Konfirmasi Ketidakhadiran');
    expect(html).toContain('bukaModalKonfirmasiKetidakhadiran(this.dataset.kode)');
    expect(html).toContain('data-kode="KODE12"');
  });

  it('kartu lengkap Hadir tidak menampilkan tombol konfirmasi', () => {
    const app = loadApp();
    const html = app.__appTest.htmlKartuRiwayat({
      judul: 'Apel Pagi',
      kode_akses: 'KODE12',
      status_kehadiran: 'Hadir',
      status_verifikasi: 'Terverifikasi Sistem',
      waktu_absen: '2026-12-01 08:00:00',
    }, true);
    expect(html).not.toContain('Konfirmasi Ketidakhadiran');
  });
});
