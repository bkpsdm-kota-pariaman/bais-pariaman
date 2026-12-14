/**
 * Unit test helper autosuggest "Lokasi Kegiatan" di modal Jadwal Baru/Edit
 * (BAIS Pariaman admin). Sejak issue #19 autosuggest memakai TomSelect;
 * unit test menguji logic cache yang terisolasi: loadLokasiKegiatanCache()
 * dengan parameter force (refetch paksa saat modal jadwal dibuka).
 *
 * File: tests/js/admin-lokasi-saran.test.js
 */

const fs = require('fs');
const path = require('path');

// admin.js membuat instance bootstrap.Modal di top-level; sediakan stub.
global.bootstrap = {
  Modal: class {
    constructor() {}
    show() {}
    hide() {}
  }
};

const SUMBER = fs.readFileSync(
  path.join(__dirname, '../../src/Views/admin/js/admin.js'),
  'utf8'
);

// Helper dievaluasi per-instance (state cache terpisah). admin.js mendefinisikan
// fetchWithAuth sendiri yang memanggil fetch() global + localStorage, jadi stub
// diletakkan di global, bukan parameter.
function buatHelper(responder) {
  let fetchCount = 0;
  global.fetch = async () => {
    fetchCount++;
    return {
      status: 200,
      ok: true,
      json: async () => responder(),
    };
  };
  global.localStorage = { getItem: () => 'token-test', setItem: () => {}, removeItem: () => {} };
  const factory = new Function(
    'document',
    'window',
    SUMBER + '\nreturn { loadLokasiKegiatanCache, terapkanLokasiKegiatan };'
  );
  const helpers = factory(
    { getElementById: () => null, addEventListener: () => {} }, // admin.js memasang listener top-level
    { location: { origin: 'http://localhost', href: 'http://localhost/admin/index.html' } }
  );
  return { ...helpers, getFetchCount: () => fetchCount };
}

const DATA = [
  { id: 1, nama_lokasi: 'Balai Kota Pariaman', lat: '-0.62', lng: '100.12' },
  { id: 2, nama_lokasi: 'Kantor Camat Pariaman Utara', lat: '-0.58', lng: '100.10' },
];

describe('loadLokasiKegiatanCache', () => {
  it('fetch sekali, lalu panggilan berikutnya memakai cache (tanpa force)', async () => {
    const h = buatHelper(() => ({ status: true, data: DATA }));
    const a = await h.loadLokasiKegiatanCache();
    const b = await h.loadLokasiKegiatanCache();
    expect(a).toBe(DATA);
    expect(b).toBe(DATA);
    expect(h.getFetchCount()).toBe(1);
  });

  it('force=true memaksa fetch ulang dan mengganti cache', async () => {
    const DATA2 = [{ id: 9, nama_lokasi: 'Lokasi Baru', lat: '0', lng: '0' }];
    let hasil = DATA;
    const h = buatHelper(() => ({ status: true, data: hasil }));
    await h.loadLokasiKegiatanCache();
    hasil = DATA2;
    const ulang = await h.loadLokasiKegiatanCache(true);
    expect(h.getFetchCount()).toBe(2);
    expect(ulang).toBe(DATA2);
  });

  it('response gagal (status false) menghasilkan array kosong', async () => {
    const h = buatHelper(() => ({ status: false, message: 'err' }));
    await expect(h.loadLokasiKegiatanCache()).resolves.toEqual([]);
  });

  it('exception fetch menghasilkan array kosong (tidak melempar)', async () => {
    const h = buatHelper(() => { throw new Error('network'); });
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(h.loadLokasiKegiatanCache()).resolves.toEqual([]);
    spy.mockRestore();
  });
});

describe('terapkanLokasiKegiatan', () => {
  it('fungsi tersedia dan no-op untuk item null / koordinat non-numerik', () => {
    const h = buatHelper(() => ({ status: true, data: [] }));
    expect(() => h.terapkanLokasiKegiatan('add', null)).not.toThrow();
    expect(() => h.terapkanLokasiKegiatan('edit', { lat: 'abc', lng: null })).not.toThrow();
  });
});