/**
 * Unit test helper autosuggest "Lokasi Kegiatan" di modal Jadwal Baru/Edit
 * (BAIS Pariaman admin). Menguji logic filter client-side yang terisolasi.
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

const { filterLokasiKegiatan } = new Function(
  SUMBER + '\nreturn { filterLokasiKegiatan };'
)();

const DATA = [
  { nama_lokasi: 'Balai Kota Pariaman', lat: -0.62, lng: 100.12 },
  { nama_lokasi: 'Kantor Camat Pariaman Utara', lat: -0.58, lng: 100.10 },
  { nama_lokasi: 'Lapangan Merdeka', lat: -0.63, lng: 100.13 },
];

describe('filterLokasiKegiatan', () => {
  it('mencocokkan substring nama lokasi tanpa peduli huruf besar/kecil', () => {
    expect(filterLokasiKegiatan(DATA, 'PARIAMAN').map(i => i.nama_lokasi)).toEqual([
      'Balai Kota Pariaman',
      'Kantor Camat Pariaman Utara',
    ]);
  });

  it('mengembalikan seluruh data saat query kosong', () => {
    expect(filterLokasiKegiatan(DATA, '')).toHaveLength(3);
    expect(filterLokasiKegiatan(DATA, '   ')).toHaveLength(3);
  });

  it('mengembalikan array kosong bila tidak ada yang cocok', () => {
    expect(filterLokasiKegiatan(DATA, 'zzz')).toEqual([]);
  });

  it('menghormati batas limit hasil', () => {
    expect(filterLokasiKegiatan(DATA, '', 2)).toHaveLength(2);
  });

  it('aman terhadap input non-array dan item tanpa nama_lokasi', () => {
    expect(filterLokasiKegiatan(null, 'x')).toEqual([]);
    expect(filterLokasiKegiatan([{ lat: 1, lng: 2 }], 'a')).toEqual([]);
  });
});
