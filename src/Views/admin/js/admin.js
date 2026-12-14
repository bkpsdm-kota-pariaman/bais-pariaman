let currentJadwalData = [];
let currentPegawaiData = [];
let currentOpdData = [];
// File: public_html/admin.js

const ORIGIN_SERVER_URL = 'https://lila.pariamankota.go.id/bais-pariaman';
const API_BASE_URL = `${ORIGIN_SERVER_URL}/api`;
const WORKER_URL = "https://absensi-kegiatan-asn-worker.bidpp-bkpsdm.workers.dev";
let allOpdList = [];
let qrCodeInstance = null;
let currentRekapData = { jadwal: null, filtered_pegawai: [] };
let mapAdd, circleAdd, markerAdd;
let mapEdit, circleEdit, markerEdit;
let currentQrData = { kode: '', judul: '' };
let opdState = { add: { available: [], selected: [] }, edit: { available: [], selected: [] } };
let lastRekapPagination = null;
let lastKeseluruhanPagination = null;


let paginasiState = { page: 1, limit: 10 };

function resetPaginasi() {
    paginasiState.page = 1;
    paginasiState.limit = 10;

    const containers = [
        'jadwalPagination', 'jadwalPaginationTop',
        'pegawaiPagination', 'pegawaiPaginationTop',
        'rekapPagination', 'rekapPaginationTop',
        'rekapKeseluruhanPagination', 'rekapKeseluruhanPaginationTop',
        'statistikPagination', 'statistikPaginationTop'
    ];

    containers.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('d-none');
    });
}

function gantiPage(fitur, page, limit) {
    paginasiState.page = page;
    paginasiState.limit = limit;

    switch (fitur) {
        case 'jadwal': loadJadwalKegiatan(true); break;
        case 'pegawai': loadPegawai(true); break;
        case 'rekap': terapkanFilterRekap(true); break;
        case 'rekapKeseluruhan': terapkanFilterRekapKeseluruhan(true); break;
        case 'statistik': terapkanFilterStatistik(true); break;
        case 'logAbsensi': terapkanFilterLogAbsensi(true); break;
    }
}

function renderPaginationControls(containerId, paginationData, onPageChangeName) {
    if (!paginationData) return;

    const { current_page: currentPage, limit, total_pages: totalPages, total_rows: totalRows } = paginationData;
    const containerBottom = document.getElementById(containerId);
    const containerTop = document.getElementById(containerId + "Top");

    if (!containerBottom) return;

    if (totalRows === 0) {
        if (containerTop) containerTop.classList.add('d-none');
        containerBottom.classList.add('d-none');
        return;
    }

    if (containerTop) containerTop.classList.remove('d-none');
    containerBottom.classList.remove('d-none');


    const exportMap = {
        jadwal: { fn: 'exportJadwalToExcel()' },
        pegawai: { fn: 'exportPegawaiToExcel()' },
        rekap: { id: 'btnExportRekapToExcel', fn: 'exportRekapToExcel()' },
        rekapKeseluruhan: { fn: 'exportRekapKeseluruhanToExcel()' },
        statistik: { fn: 'exportStatistikToExcel()' },
        logAbsensi: { fn: 'exportLogAbsensiToExcel()' }
    };
    const exportConfig = exportMap[onPageChangeName];
    const exportBtnHtml = exportConfig
        ? `<button ${exportConfig.id ? `id="${exportConfig.id}" ` : ''}class="btn btn-outline-success btn-sm fw-bold ms-3" onclick="${exportConfig.fn}"><i class="bi bi-file-earmark-excel-fill"></i> Download Excel</button>`
        : '';

    let htmlTop = `
        <div class="d-flex flex-wrap gap-3 justify-content-between align-items-center bg-white py-2 px-3 border rounded shadow-sm mb-3">
            <div class="small text-muted mb-2 mb-md-0 d-flex align-items-center">
                <span>Total Data: <span class="fw-bold text-dark">${totalRows}</span></span>
                ${exportBtnHtml}
            </div>
            <div class="d-flex flex-wrap align-items-center gap-2">
                <span class="small text-muted">Tampilkan</span>
                <select class="form-select form-select-sm" style="width: auto;" onchange="gantiPage('${onPageChangeName}', 1, this.value)">
                    <option value="10" ${limit == 10 ? 'selected' : ''}>10</option>
                    <option value="25" ${limit == 25 ? 'selected' : ''}>25</option>
                    <option value="50" ${limit == 50 ? 'selected' : ''}>50</option>
                    <option value="100" ${limit == 100 ? 'selected' : ''}>100</option>
                    <option value="999999" ${limit == 999999 ? 'selected' : ''}>Semua Data</option>
                </select>
                <span class="small text-muted">baris</span>
            </div>
        </div>
    `;


    let htmlBottom = `
        <nav aria-label="Page navigation" class="mt-3 overflow-auto">
            <ul class="pagination justify-content-center mb-0 flex-wrap gap-1">
                <li class="page-item ${currentPage <= 1 ? 'disabled' : ''}">
                    <button class="page-link" onclick="gantiPage('${onPageChangeName}', ${currentPage - 1}, ${limit})" tabindex="-1">&laquo; Prev</button>
                </li>
    `;

    let startPage = Math.max(1, currentPage - 2);
    let endPage = Math.min(totalPages, currentPage + 2);

    if (startPage > 1) {
        htmlBottom += `
                <li class="page-item">
                    <button class="page-link" onclick="gantiPage('${onPageChangeName}', 1, ${limit})">1</button>
                </li>
        `;
        if (startPage > 2) {
            htmlBottom += `<li class="page-item disabled"><span class="page-link bg-light border-0">...</span></li>`;
        }
    }

    for (let i = startPage; i <= endPage; i++) {
        htmlBottom += `
                <li class="page-item ${i === currentPage ? 'active' : ''}">
                    <button class="page-link" onclick="gantiPage('${onPageChangeName}', ${i}, ${limit})">${i}</button>
                </li>
        `;
    }

    if (endPage < totalPages) {
        if (endPage < totalPages - 1) {
            htmlBottom += `<li class="page-item disabled"><span class="page-link bg-light border-0">...</span></li>`;
        }
        htmlBottom += `
                <li class="page-item">
                    <button class="page-link" onclick="gantiPage('${onPageChangeName}', ${totalPages}, ${limit})">${totalPages}</button>
                </li>
        `;
    }

    htmlBottom += `
                <li class="page-item ${currentPage >= totalPages ? 'disabled' : ''}">
                    <button class="page-link" onclick="gantiPage('${onPageChangeName}', ${currentPage + 1}, ${limit})">Next &raquo;</button>
                </li>
            </ul>
        </nav>
    `;

    if (containerTop) containerTop.innerHTML = htmlTop;
    containerBottom.innerHTML = htmlBottom;
}

const modalBuatKegiatan = new bootstrap.Modal(document.getElementById('modalBuatKegiatan'));
const modalEditKegiatan = new bootstrap.Modal(document.getElementById('modalEditKegiatan'));
const modalQrCode = new bootstrap.Modal(document.getElementById('modalQrCode'));
const modalVerifikasi = new bootstrap.Modal(document.getElementById('modalVerifikasi'));
const modalRingkasan = new bootstrap.Modal(document.getElementById('modalRingkasan'));
const modalPegawai = new bootstrap.Modal(document.getElementById('modalPegawai'));
const modalTambahPeserta = new bootstrap.Modal(document.getElementById('modalTambahPeserta'));
const modalEditPesertaBulk = new bootstrap.Modal(document.getElementById('modalEditPesertaBulk'));
const modalOpd = new bootstrap.Modal(document.getElementById('modalOpd'));
const modalLokasiKegiatan = new bootstrap.Modal(document.getElementById('modalLokasiKegiatan'));
const modalImportAbsen = new bootstrap.Modal(document.getElementById('modalImportAbsen'));

function showAdminLoading(show, title = 'Memproses...') {
    if (show) {
        Swal.fire({
            title: title,
            text: 'Mohon tunggu sebentar...',
            allowOutsideClick: false,
            didOpen: () => {
                Swal.showLoading();
            }
        });
    } else {
        Swal.close();
    }
}

let currentPegawaiMode = 'add';
let tambahPesertaSearchTimeout = null;
let tambahPesertaState = { available: [], selected: [] }; // State untuk modal tambah peserta dual-list
/**
 * Menangani proses login admin.
 * Fungsi ini dipanggil oleh tombol "Masuk" di admin.html.
 */
async function prosesLogin() {
    const usernameInput = document.getElementById('adminUser');
    const passwordInput = document.getElementById('adminPass');

    const username = usernameInput.value.trim();
    const password = passwordInput.value.trim();

    if (!username || !password) {
        Swal.fire('Peringatan', 'Username dan Password harus diisi.', 'warning');
        return;
    }

    await withButtonLoading('btnLogin', '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Memproses...', async () => {
        try {
            const result = await fetchAdmin(`${API_BASE_URL}/admin/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const adminToken = result?.data?.access_token;
            if (result.status && adminToken) {
                localStorage.setItem('admin_jwt_token', adminToken);
                checkSuperAdminUI();

                document.getElementById('loginOverlay').style.display = 'none';
                document.getElementById('dashboardContainer').classList.remove('d-none');
                if (document.getElementById('adminNavbar')) document.getElementById('adminNavbar').classList.remove('d-none');

                loadJadwalKegiatan();
            } else {
                Swal.fire('Gagal', `Login Gagal: ${result.message}`, 'error');
            }
        } catch (error) {
            console.error('Error proses login:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat login.', 'error');
        }
    });
}

/**
 * Menangani proses logout admin.
 */
function logout() {
    if (confirm('Apakah Anda yakin ingin keluar?')) {
        localStorage.removeItem('admin_jwt_token');
        // Tampilkan kembali halaman login
        window.location.reload();
    }
}

/**
 * Memaksa logout tanpa konfirmasi, biasanya karena sesi berakhir.
 */
function forceLogout() {
    localStorage.removeItem('admin_jwt_token');
    window.location.reload();
}

/**
 * Cek status login saat halaman dimuat.
 */
document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem('admin_jwt_token');
    if (token) {
        // Periksa role untuk menu navigasi super admin
        checkSuperAdminUI();

        // Jika token ada, anggap sudah login. Sembunyikan overlay.
        document.getElementById('loginOverlay').style.display = 'none';
        document.getElementById('dashboardContainer').classList.remove('d-none');
        if (document.getElementById('adminNavbar')) document.getElementById('adminNavbar').classList.remove('d-none');
        loadJadwalKegiatan();
    }
    // Jika tidak ada token, overlay login akan tampil secara default.

    // Inisialisasi Flatpickr
    flatpickr("#newTanggal", { locale: "id", altInput: true, altFormat: "j F Y", dateFormat: "Y-m-d" });
    flatpickr("#editTanggal", { locale: "id", altInput: true, altFormat: "j F Y", dateFormat: "Y-m-d" });

    // Inisialisasi peta saat modal ditampilkan untuk menghindari masalah blank map
    const modalBuatElement = document.getElementById('modalBuatKegiatan');
    modalBuatElement.addEventListener('shown.bs.modal', () => { initMap('add'); initLokasiSaran('add'); });

    const modalEditElement = document.getElementById('modalEditKegiatan');
    modalEditElement.addEventListener('shown.bs.modal', () => { initMap('edit'); initLokasiSaran('edit'); });

    // Peta Lokasi Kegiatan: inisialisasi saat modal tampil
    const modalLokasiElement = document.getElementById('modalLokasiKegiatan');
    if (modalLokasiElement) {
        modalLokasiElement.addEventListener('shown.bs.modal', () => {
            initMapLokasiKegiatan(
                document.getElementById('lokasiKegiatanLat').value,
                document.getElementById('lokasiKegiatanLng').value
            );
        });
    }
    const lokasiLatInput = document.getElementById('lokasiKegiatanLat');
    const lokasiLngInput = document.getElementById('lokasiKegiatanLng');
    if (lokasiLatInput) lokasiLatInput.addEventListener('change', syncLokasiKegiatanMarkerFromInput);
    if (lokasiLngInput) lokasiLngInput.addEventListener('change', syncLokasiKegiatanMarkerFromInput);

    // Add event listener for search on Enter key
    document.getElementById('pegawaiSearchInput').addEventListener('keypress', function (e) {
        if (e.key === 'Enter') {
            loadPegawai(); // Memungkinkan pencarian dengan tombol Enter
        }
    });

    // Event listener untuk modal QR code, untuk memastikan QR code dibuat setelah modal sepenuhnya terlihat.
    // Ini memperbaiki bug di mana qrcode.js gagal karena elemen container belum memiliki dimensi.
    const modalQrElement = document.getElementById('modalQrCode');
    modalQrElement.addEventListener('shown.bs.modal', () => {
        const qrContainer = document.getElementById('qrcode');
        const qrText = qrContainer.dataset.qrText;

        if (qrText && qrContainer) {
            if (qrContainer.querySelector('img') || qrContainer.querySelector('canvas')) {
                return; // Already rendered by fetch callback
            }
            // Gunakan timeout kecil untuk memastikan DOM modal telah sepenuhnya di-render oleh browser.
            // Ini adalah workaround untuk race condition di mana elemen container belum memiliki dimensi yang dapat diukur.
            setTimeout(() => {
                qrContainer.innerHTML = ''; // Hapus spinner
                try {
                    qrCodeInstance = new QRCode(qrContainer, {
                        text: qrText,
                        width: 256,
                        height: 256,
                        colorDark: "#000000",
                        colorLight: "#ffffff",
                        correctLevel: QRCode.CorrectLevel.M
                    });
                } catch (error) {
                    console.error('Error generating QR in modal event:', error);
                    qrContainer.innerHTML = '<div class="alert alert-danger">Gagal membuat QR Code. Kesalahan internal.</div>';
                }
            }, 50);
        }
    });

    modalQrElement.addEventListener('hidden.bs.modal', () => {
        const qrContainer = document.getElementById('qrcode');
        if (qrCodeInstance) qrCodeInstance.clear();
        if (qrContainer) qrContainer.removeAttribute('data-qr-text');
        qrCodeInstance = null;
    });
});

/**
 * Helper untuk menambahkan query parameter cache buster agar browser tidak mengecash respon API
 */
function appendCacheBuster(url) {
    if (!url) return url;
    try {
        const urlObj = new URL(url, window.location.origin);
        if (!urlObj.searchParams.has('_t') && !urlObj.searchParams.has('cb') && !urlObj.searchParams.has('_')) {
            urlObj.searchParams.append('_t', Date.now());
        }
        return urlObj.toString();
    } catch (e) {
        const sep = url.includes('?') ? '&' : '?';
        return (url.includes('_t=') || url.includes('cb=') || url.includes('_=')) ? url : (url + sep + '_t=' + Date.now());
    }
}

/**
 * Helper untuk melakukan fetch request dengan token admin.
 */
async function fetchWithAuth(url, options = {}) {
    const finalUrl = appendCacheBuster(url);
    const token = localStorage.getItem('admin_jwt_token');
    const headers = {
        'Authorization': `Bearer ${token}`,
        ...options.headers,
    };

    // Auto set application/json if body is string, else let browser set it (for FormData)
    if (typeof options.body === 'string' && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    const overlay = document.getElementById('adminLoadingOverlay');
    const controller = new AbortController();
    const fetchOptions = {
        cache: 'no-store', // Prevent aggressive caching of JSON responses
        ...options,
        headers,
        signal: controller.signal
    };

    if (overlay) overlay.style.display = 'flex';
    let timedOut = false;
    const abortTimeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, 30000);

    try {
        const response = await fetch(finalUrl, fetchOptions);
        clearTimeout(abortTimeout);

        // Jika server mengembalikan HTTP Status 500 (Server Error / Crash)
        if (response.status >= 500) {
            throw new Error(`Terjadi kesalahan internal pada server (HTTP ${response.status}).`);
        }

        let result = null;
        try {
            result = await response.json();
        } catch (jsonErr) {
            throw new Error('Respons dari server tidak valid (Bukan JSON).');
        }

        // Token expired atau unauthorized
        if (result && (result.code === 401 || (result.code === 403 && result.message && result.message.toLowerCase().includes('login')))) {
            Swal.fire('Sesi Berakhir', 'Waktu login Anda sudah habis. Silahkan login ulang.', 'warning');
            forceLogout();
            throw new Error('Unauthorized');
        }

        // Hanya lempar exception ke catch block jika terjadi server error 500 di payload JSON
        if (result && result.status === false && Number(result.code) >= 500) {
            throw new Error(result.message || 'Terjadi kesalahan internal pada server (500).');
        }

        // Respon 200 OK (termasuk status: false untuk error 4xx data/validasi) dikembalikan utuh ke pemanggil
        return result;
    } catch (e) {
        throw e;
    } finally {
        if (overlay) overlay.style.display = 'none';
    }
}

// Helper fetch dengan timeout + loading + SweetAlert error
async function fetchAdmin(url, options = {}) {
    const finalUrl = appendCacheBuster(url);
    const overlay = document.getElementById('adminLoadingOverlay');
    let abortTimeout;
    const controller = new AbortController();
    options.signal = controller.signal;
    if (overlay) overlay.style.display = 'flex';
    let timedOut = false;
    abortTimeout = setTimeout(() => { timedOut = true; controller.abort(); }, 30000);
    try {
        const resp = await fetch(finalUrl, options);
        clearTimeout(abortTimeout);

        let result = null;
        try {
            result = await resp.json();
        } catch (jsonErr) {
            // Bukan respon JSON
        }

        if (!result) {
            throw new Error('Respons dari server tidak valid (Bukan JSON).');
        }

        if (!resp.ok) {
            const errMsg = result.message ? result.message : ('HTTP ' + resp.status);
            throw new Error(errMsg);
        }
        return result;
    } catch (e) {
        throw e;
    } finally {
        if (overlay) overlay.style.display = 'none';
    }
}
/**
 * Memuat daftar jadwal kegiatan dari server.
 */
async function loadJadwalKegiatan(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const pt = document.getElementById("jadwalPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("jadwalPagination"); if (pb) pb.classList.add("d-none");
    const loading = document.getElementById('loading');
    const container = document.getElementById('dashboardContainer');
    loading.classList.remove('d-none');
    container.classList.add('d-none');

    const searchInput = document.getElementById('filterJadwalSearch');
    const kategoriSelect = document.getElementById('filterJadwalKategori');

    const searchVal = searchInput ? encodeURIComponent(searchInput.value.trim()) : '';
    const kategoriVal = (kategoriSelect && kategoriSelect.value !== 'semua') ? encodeURIComponent(kategoriSelect.value) : '';

    let url = `${API_BASE_URL}/admin/jadwal?page=${paginasiState.page}&limit=${paginasiState.limit}`;
    if (searchVal) url += `&search=${searchVal}`;
    if (kategoriVal) url += `&kategori=${kategoriVal}`;
    url += `&_=${new Date().getTime()}`;

    try {
        const result = await fetchWithAuth(url);
        if (result.status) {
            currentJadwalData = result.data.data;
            renderJadwalTable(currentJadwalData);
            renderPaginationControls('jadwalPagination', result.data.pagination, 'jadwal');
        } else {
            Swal.fire('Gagal', 'Gagal memuat jadwal: ' + result.message, 'error');
        }
    } catch (error) {
        console.error('Error loading jadwal:', error);
        Swal.fire('Gagal', 'Terjadi kesalahan saat memuat data jadwal.', 'error');
    } finally {
        loading.classList.add('d-none');
        container.classList.remove('d-none');
    }
}

function terapkanFilterJadwal() {
    loadJadwalKegiatan(false);
}

function resetFilterJadwal() {
    const searchInput = document.getElementById('filterJadwalSearch');
    const kategoriSelect = document.getElementById('filterJadwalKategori');
    if (searchInput) searchInput.value = '';
    if (kategoriSelect) kategoriSelect.value = 'semua';
    loadJadwalKegiatan(false);
}

/**
 * Merender tabel jadwal kegiatan dari data yang diterima.
 */
function renderJadwalTable(jadwalList) {
    const tbody = document.getElementById('listKegiatanBody');
    tbody.innerHTML = '';
    if (jadwalList.length === 0) {
        setTableEmpty(tbody, 5, 'Belum ada jadwal kegiatan.');
        return;
    }

    jadwalList.forEach((jadwal, index) => {
        let rulesBadges = [];
        if (jadwal.is_strict_location == 1) {
            rulesBadges.push('<span class="badge bg-warning text-dark mb-1 me-1"><i class="bi bi-geo-alt-fill"></i> Wajib di Lokasi</span>');
        }
        if (jadwal.is_strict_time == 1) {
            rulesBadges.push('<span class="badge bg-info text-dark mb-1 me-1"><i class="bi bi-clock-fill"></i> Wajib Tepat Waktu</span>');
        }
        if (jadwal.is_strict_opd == 1) {
            rulesBadges.push('<span class="badge bg-primary mb-1 me-1"><i class="bi bi-building-fill"></i> Wajib Target OPD</span>');
        }
        if (jadwal.aktifkan_antrian === '1') {
            rulesBadges.push('<span class="badge bg-danger mb-1 me-1"><i class="bi bi-people-fill"></i> Antrian: Aktif</span>');
        } else if (jadwal.aktifkan_antrian === '0') {
            rulesBadges.push('<span class="badge bg-secondary mb-1 me-1"><i class="bi bi-people-fill"></i> Antrian: Non-Aktif</span>');
        }

        let rulesHtml = rulesBadges.length > 0 ? `<div class="d-flex flex-column gap-1 align-items-center">${rulesBadges.join('')}</div>` : '<span class="text-muted small">-</span>'; let syncStatusHtml = '';
        if (jadwal.kv_sync_status == 1) {
            syncStatusHtml = `
                <div class="d-flex flex-column align-items-center gap-1">
                    <span class="badge bg-danger"><i class="bi bi-check-circle-fill"></i> Sinkron</span>
                    <button class="btn btn-sm btn-outline-info mt-1" onclick="syncJadwalKv(${jsArg(jadwal.kode_akses)}, ${jsArg(jadwal.judul)})" title="Sinkron Ulang Cache"><i class="bi bi-arrow-repeat"></i> Sinkron Ulang</button>
                </div>
            `;
        } else {
            syncStatusHtml = `
                <div class="d-flex flex-column align-items-center gap-1">
                    <span class="badge bg-warning text-dark"><i class="bi bi-exclamation-triangle-fill"></i> Belum Sinkron</span>
                    <button class="btn btn-sm btn-outline-danger mt-1" onclick="syncJadwalKv(${jsArg(jadwal.kode_akses)}, ${jsArg(jadwal.judul)})" title="Sinkronkan Cache"><i class="bi bi-arrow-repeat"></i> Sinkronkan</button>
                </div>
            `;
        }
        const row = `
            <tr>
                <td class="text-center">${(paginasiState.page - 1) * paginasiState.limit + index + 1}</td>
                <td>
                    <strong class="d-block">${jadwal.judul}</strong>
                    <small class="text-muted d-block">${new Date(jadwal.tanggal).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</small>
                </td>
                <td class="text-center"><span class="badge bg-info">${jadwal.kategori}</span></td>
                <td>${jadwal.jam_mulai} - ${jadwal.jam_selesai} WIB</td>
                <td class="text-center">
                    ${rulesHtml}
                </td>
                <td class="text-center">${syncStatusHtml}</td>
                <td class="text-center" style="min-width: 160px;">
                    <div class="d-flex flex-column gap-2">
                        <button class="btn btn-danger btn-sm" onclick="lihatRekap(${jsArg(jadwal.kode_akses)})"><i class="bi bi-pie-chart-fill"></i> Lihat Rekap</button>
                        <div class="btn-group btn-group-sm w-100">
                            <button class="btn btn-outline-danger" onclick="cetakQrCode(${jsArg(jadwal.kode_akses)}, ${jsArg(jadwal.judul)}, ${jsArg(jadwal.tanggal)}, ${jsArg(jadwal.jam_mulai)}, ${jsArg(jadwal.jam_selesai)})" title="Cetak QR Code"><i class="bi bi-qr-code"></i> QR</button>
                            <button class="btn btn-outline-warning" onclick="bukaModalEdit(${jsArg(jadwal.kode_akses)})" title="Edit Jadwal"><i class="bi bi-pencil-fill"></i> Edit</button>
                            <button class="btn btn-outline-danger" onclick="hapusKegiatan(${jsArg(jadwal.kode_akses)})" title="Hapus Jadwal"><i class="bi bi-trash-fill"></i> Hapus</button>
                        </div>
                    </div>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

/**
 * Membuka modal untuk membuat kegiatan baru.
 */
async function bukaModalBuatKegiatan() {
    document.getElementById('formKegiatanBaru').reset();
    // Sembunyikan dan reset pengaturan lanjutan
    document.getElementById('advancedSettingsAdd').classList.add('d-none');
    if (document.getElementById('newAktifkanAntrian')) document.getElementById('newAktifkanAntrian').value = '1';
    // Reset map state jika sudah ada

    if (mapAdd) {
        const pariamanCoords = [-0.6276, 100.1209];
        document.getElementById('geoLatLang').value = '';
        document.getElementById('geoRadius').value = '100';
        document.getElementById('addStrictLocation').checked = false;
        document.getElementById('addStrictTime').checked = false;
        if (document.getElementById('addStrictOpd')) document.getElementById('addStrictOpd').checked = false;
        markerAdd.setLatLng(pariamanCoords);
        circleAdd.setLatLng(pariamanCoords);
        circleAdd.setRadius(100);
        mapAdd.setView(pariamanCoords, 13);
    }
    await initOpdSelector('add', []);
    modalBuatKegiatan.show();
}

async function tampilkanPengaturanLanjutan(mode) {
    const result = await Swal.fire({
        title: 'Pengaturan Lanjutan',
        html: "Opsi ini ditujukan untuk administrator teknis. Mengubah pengaturan ini dapat memengaruhi performa server saat absensi.<br><br><strong>Anda yakin ingin melanjutkan?</strong>",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Ya, Lanjutkan!',
        cancelButtonText: 'Batal'
    });

    if (result.isConfirmed) {
        const containerId = mode === 'add' ? 'advancedSettingsAdd' : 'advancedSettingsEdit';
        const container = document.getElementById(containerId);
        container.classList.remove('d-none');
        container.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

/**
 * =================================================
 * FUNGSI-FUNGSI UNTUK SELEKTOR OPD (DUAL LIST)
 * =================================================
 */

/**
 * Mengirim data jadwal baru ke server.
 */
async function submitKegiatanBaru(event) {
    event.preventDefault();
    const btn = document.getElementById('btnSimpanKegiatan');

    const payload = {
        judul: document.getElementById('newJudul').value,
        kategori: document.getElementById('newKategori').value,
        tanggal: document.getElementById('newTanggal').value,
        jam_mulai: document.getElementById('newJamMulai').value,
        jam_selesai: document.getElementById('newJamSelesai').value,
        koordinat: document.getElementById('geoLatLang').value || '-',
        radius_meter: document.getElementById('geoRadius').value || '100',

        target_opd: opdState.add.selected,
        is_strict_time: document.getElementById('addStrictTime').checked ? 1 : 0,
        is_strict_location: document.getElementById('addStrictLocation').checked ? 1 : 0,
        is_strict_opd: (document.getElementById('addStrictOpd') && document.getElementById('addStrictOpd').checked) ? 1 : 0,
        aktifkan_antrian: (document.getElementById('newAktifkanAntrian') && document.getElementById('newAktifkanAntrian').value !== '') ? document.getElementById('newAktifkanAntrian').value : 0
    };

    await withButtonLoading(btn, '<span class="spinner-border spinner-border-sm"></span> Menyimpan...', async () => {
        try {
            const result = await fetchWithAuth(`${API_BASE_URL}/admin/jadwal`, {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (result.status) {
                modalBuatKegiatan.hide();
                showAdminToast(result.message);
                loadJadwalKegiatan();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        } catch (error) {
            console.error('Error creating schedule:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan jadwal.', 'error');
        }
    });
}

/**
 * Menghapus jadwal kegiatan.
 */
async function hapusKegiatan(kodeAkses) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Apakah Anda yakin ingin menghapus jadwal dengan kode <b>${escapeHtml(kodeAkses)}</b>?<br>Aksi ini tidak dapat dibatalkan.`,
        icon: 'warning',
        confirmButtonColor: '#d33',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/jadwal/${kodeAkses}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Sukses', result.message, 'success');
                loadJadwalKegiatan();
            } else {
                Swal.fire('Gagal', 'Gagal menghapus: ' + result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting schedule:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus jadwal.', 'error');
        }
    });
}

/**
 * Menampilkan QR code untuk dicetak.
 */
async function cetakQrCode(kodeAkses, judul, tanggal, jamMulai, jamSelesai) {
    currentQrData = { kode: kodeAkses, judul: judul };
    const qrContainer = document.getElementById('qrcode');
    qrContainer.innerHTML = '<div class="spinner-border text-danger" role="status"><span class="visually-hidden">Loading...</span></div><p class="mt-2">Membuat QR Code...</p>';
    qrContainer.removeAttribute('data-qr-text');

    modalQrCode.show();

    // Format tanggal dan waktu untuk ditampilkan
    const tanggalFormatted = new Date(tanggal).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const detailText = `${tanggalFormatted} | ${jamMulai} - ${jamSelesai} WIB`;

    // Update detail di modal
    document.getElementById('qrJudulKegiatan').innerText = judul;
    document.getElementById('qrDetailKegiatan').innerText = detailText;
    document.getElementById('qrKodeAkses').innerText = kodeAkses;

    // Update link install aplikasi secara dinamis
    const installLink = document.getElementById('qrInstallLink');
    const installUrl = window.location.href.replace('admin.html', 'index.html');
    installLink.href = installUrl;
    installLink.innerText = installUrl;

    // Generate QR Code langsung berbasis Kode Akses format BP-JADWAL:<KODE_AKSES>
    const qrText = `BP-JADWAL:${kodeAkses}`;
    qrContainer.dataset.qrText = qrText;
    qrContainer.innerHTML = '';
    try {
        if (qrCodeInstance) qrCodeInstance.clear();
        qrCodeInstance = new QRCode(qrContainer, {
            text: qrText,
            width: 256,
            height: 256,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.M
        });
    } catch (qrErr) {
        console.error('Error rendering QR instance directly:', qrErr);
        qrContainer.innerHTML = '<div class="alert alert-danger">Gagal membuat QR Code.</div>';
    }
}

async function downloadQrCode() {
    showAdminLoading(true, 'Menyiapkan gambar...');
    // Beri sedikit waktu agar UI loading muncul dan gambar QR selesai render
    await new Promise(resolve => setTimeout(resolve, 100));

    try {
        const qrImage = document.querySelector('#qrcode img');
        const qrCanvas = document.querySelector('#qrcode canvas');
        const qrSource = (qrImage && qrImage.complete && qrImage.naturalWidth !== 0) ? qrImage : (qrCanvas && qrCanvas.width > 0 ? qrCanvas : null);
        const judulEl = document.getElementById('qrJudulKegiatan');
        const detailEl = document.getElementById('qrDetailKegiatan');
        const kodeEl = document.getElementById('qrKodeAkses');

        // Pastikan gambar QR sudah dimuat
        if (!qrSource) {
            throw new Error('Gambar QR Code belum siap.');
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        const padding = 30;
        const qrSize = 256;
        const textSpacing = 15;
        const titleFontSize = 20;
        const detailFontSize = 14;
        const kodeFontSize = 32;
        const canvasWidth = qrSize + 2 * padding;

        // Hitung tinggi total
        let totalHeight = padding; // Padding atas
        totalHeight += titleFontSize + textSpacing;
        totalHeight += detailFontSize + textSpacing;
        totalHeight += qrSize + textSpacing;
        totalHeight += kodeFontSize + 20 + padding; // 20 untuk padding background kode, lalu padding bawah

        canvas.width = canvasWidth;
        canvas.height = totalHeight;

        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        let currentY = padding;

        // Gambar Judul
        ctx.fillStyle = 'black';
        ctx.font = `bold ${titleFontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top'; // Sejajarkan teks dari atas

        // Fungsi untuk membungkus teks jika terlalu panjang
        const wrapText = (text, maxWidth) => {
            const words = text.split(' ');
            let lines = [];
            let currentLine = words[0];

            for (let i = 1; i < words.length; i++) {
                const word = words[i];
                const width = ctx.measureText(currentLine + " " + word).width;
                if (width < maxWidth) {
                    currentLine += " " + word;
                } else {
                    lines.push(currentLine);
                    currentLine = word;
                }
            }
            lines.push(currentLine);
            return lines;
        };

        const titleLines = wrapText(judulEl.innerText, canvasWidth - (2 * padding));
        titleLines.forEach(line => {
            ctx.fillText(line, canvas.width / 2, currentY);
            currentY += titleFontSize + 4;
        });
        currentY += textSpacing;

        // Gambar Detail (Tanggal & Jam)
        ctx.fillStyle = '#6c757d'; // Warna abu-abu (text-muted)
        ctx.font = `${detailFontSize}px sans-serif`;
        ctx.fillText(detailEl.innerText, canvas.width / 2, currentY);
        currentY += detailFontSize + textSpacing;

        // Gambar QR Code
        ctx.drawImage(qrSource, padding, currentY, qrSize, qrSize);
        currentY += qrSize + textSpacing;

        // Gambar Kode Akses
        ctx.font = `bold ${kodeFontSize}px sans-serif`;
        const kodeText = kodeEl.innerText;
        const kodeTextMetrics = ctx.measureText(kodeText);
        const kodeBgWidth = kodeTextMetrics.width + 40;
        const kodeBgHeight = kodeFontSize + 20;
        const kodeBgX = (canvas.width - kodeBgWidth) / 2;

        ctx.fillStyle = '#e9f5ee'; // Latar hijau muda
        ctx.strokeStyle = '#d1e7dd'; // Border hijau lebih muda
        ctx.lineWidth = 1;
        drawRoundRect(ctx, kodeBgX, currentY, kodeBgWidth, kodeBgHeight, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f5132'; // Teks hijau tua
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle'; // Pusatkan teks secara vertikal di dalam kotak
        ctx.fillText(kodeText, canvas.width / 2, currentY + kodeBgHeight / 2);

        const link = document.createElement('a');
        link.download = `QR_${currentQrData.judul.replace(/ /g, '_')}_${currentQrData.kode}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();

    } catch (error) {
        console.error("Gagal membuat gambar QR:", error);
        Swal.fire('Gagal', 'Gagal membuat gambar untuk diunduh. Coba lagi.', 'error');
    } finally {
        showAdminLoading(false);
    }
}

// Fungsi bantuan untuk menggambar kotak dengan sudut tumpul
function drawRoundRect(ctx, x, y, width, height, radius) {
    if (width < 2 * radius) radius = width / 2;
    if (height < 2 * radius) radius = height / 2;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
}

function printQrCode() {
    const printContents = document.getElementById('qrPrintArea').innerHTML;
    const printWindow = window.open('', '', 'height=600,width=800');

    printWindow.document.write('<html><head><title>Cetak QR Code</title>');
    printWindow.document.write('<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">');
    printWindow.document.write('<style>body { padding-top: 50px; } #qrcode img { margin: 0 auto; display: block; }</style>');
    printWindow.document.write('</head><body class="text-center">');
    printWindow.document.write(printContents);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    setTimeout(() => { // Timeout untuk memastikan semua resource (terutama gambar QR) termuat
        printWindow.print();
        printWindow.close();
    }, 500);
}

/**
 * Membuka modal edit dan mengisi data jadwal yang ada.
 */
async function bukaModalEdit(kodeAkses) {
    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/jadwal/${kodeAkses}`);
        if (!result.status) {
            Swal.fire('Gagal', 'Gagal memuat data jadwal: ' + result.message, 'error');
            return;
        }

        const jadwal = result.data;

        // Isi form dengan data yang ada
        document.getElementById('editKodeAkses').value = kodeAkses;
        document.getElementById('editJudul').value = jadwal.judul;
        document.getElementById('editKategori').value = jadwal.kategori;
        flatpickr("#editTanggal").setDate(jadwal.tanggal, true);
        document.getElementById('editJamMulai').value = jadwal.jam_mulai;
        document.getElementById('editJamSelesai').value = jadwal.jam_selesai;
        document.getElementById('editGeoLatLang').value = (jadwal.koordinat && jadwal.koordinat !== '-') ? jadwal.koordinat : '';
        document.getElementById('editGeoRadius').value = jadwal.radius_meter || '100';

        document.getElementById('editStrictTime').checked = (jadwal.is_strict_time == 1);
        document.getElementById('editStrictLocation').checked = (jadwal.is_strict_location == 1);
        if (document.getElementById('editStrictOpd')) document.getElementById('editStrictOpd').checked = (jadwal.is_strict_opd == 1);


        // Sembunyikan dan atur nilai untuk pengaturan lanjutan
        document.getElementById('advancedSettingsEdit').classList.add('d-none');
        const antrianSelect = document.getElementById('editAktifkanAntrian');
        // Nilai dari DB bisa null, 0, atau 1. Null harus diperlakukan sebagai string kosong ''.
        antrianSelect.value = (jadwal.aktifkan_antrian === null || jadwal.aktifkan_antrian === undefined) ? '' : jadwal.aktifkan_antrian;

        // Muat dan centang OPD yang menjadi target
        await initOpdSelector('edit', jadwal.target_opd);

        modalEditKegiatan.show();

    } catch (error) {
        console.error('Error opening edit modal:', error);
        Swal.fire('Gagal', 'Terjadi kesalahan saat membuka data jadwal.', 'error');
    }
}

/**
 * Mengirim data jadwal yang telah diperbarui ke server.
 */
async function submitEditKegiatan(event) {
    event.preventDefault();
    const btn = document.getElementById('btnSimpanEditKegiatan');

    const kodeAkses = document.getElementById('editKodeAkses').value;
    const payload = {
        judul: document.getElementById('editJudul').value,
        kategori: document.getElementById('editKategori').value,
        tanggal: document.getElementById('editTanggal').value,
        jam_mulai: document.getElementById('editJamMulai').value,
        jam_selesai: document.getElementById('editJamSelesai').value,
        koordinat: document.getElementById('editGeoLatLang').value || '-',
        radius_meter: document.getElementById('editGeoRadius').value || '100',

        target_opd: opdState.edit.selected,
        is_strict_time: document.getElementById('editStrictTime').checked ? 1 : 0,
        is_strict_location: document.getElementById('editStrictLocation').checked ? 1 : 0,
        is_strict_opd: (document.getElementById('editStrictOpd') && document.getElementById('editStrictOpd').checked) ? 1 : 0,
        aktifkan_antrian: document.getElementById('editAktifkanAntrian') ? document.getElementById('editAktifkanAntrian').value : 0
    };

    await withButtonLoading(btn, '<span class="spinner-border spinner-border-sm"></span> Memperbarui...', async () => {
        try {
            const result = await fetchWithAuth(`${API_BASE_URL}/admin/jadwal/${kodeAkses}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });

            if (result.status) {
                modalEditKegiatan.hide();
                showAdminToast(result.message);
                loadJadwalKegiatan();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        } catch (error) {
            console.error('Error updating schedule:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat memperbarui jadwal.', 'error');
        }
    });
}

function hapusEditGeofence() {
    document.getElementById('editGeoLatLang').value = '';
    if (markerEdit) {
        const pariamanCoords = [-0.6276, 100.1209];
        markerEdit.setLatLng(pariamanCoords);
        circleEdit.setLatLng(pariamanCoords);
        mapEdit.setView(pariamanCoords, 13);
    }
}

// Placeholder untuk fungsi yang belum diimplementasikan sepenuhnya
function lokasiSayaSaatIni(mode) {
    const map = (mode === 'add') ? mapAdd : mapEdit;
    const marker = (mode === 'add') ? markerAdd : markerEdit;

    if (!map || !navigator.geolocation) {
        Swal.fire('Kesalahan', 'Peta atau Geolocation tidak tersedia di browser Anda.', 'error');
        return;
    }

    map.locate({ setView: false, enableHighAccuracy: true, timeout: 15000 });
    map.once('locationfound', function (e) {
        map.setView(e.latlng, 19);
        marker.setLatLng(e.latlng).fire('dragend');
    });
    map.once('locationerror', function (e) {
        Swal.fire('Gagal', 'Gagal mendapatkan lokasi Anda. Pastikan izin lokasi telah diberikan untuk situs ini.', 'error');
    });
}

function hapusGeofence() {
    document.getElementById('geoLatLang').value = '';
    if (markerAdd) {
        const pariamanCoords = [-0.6276, 100.1209];
        markerAdd.setLatLng(pariamanCoords);
        circleAdd.setLatLng(pariamanCoords);
        mapAdd.setView(pariamanCoords, 13);
    }
}

function updateCircleRadius() {
    const radius = document.getElementById('geoRadius').value;
    if (circleAdd && radius >= 0) {
        circleAdd.setRadius(Number(radius));
    }
}

/**
 * Inisialisasi peta Leaflet di dalam modal.
 * @param {string} mode - 'add' untuk modal buat baru, 'edit' untuk modal edit.
 */
function initMap(mode) {
    const pariamanCoords = [-0.6276, 100.1209];
    const isAddMode = mode === 'add';
    const mapId = isAddMode ? 'mapGeofence' : 'editMapGeofence';
    const latLngInputId = isAddMode ? 'geoLatLang' : 'editGeoLatLang';
    const radiusInputId = isAddMode ? 'geoRadius' : 'editGeoRadius';
    let map = isAddMode ? mapAdd : mapEdit;

    const latLngInput = document.getElementById(latLngInputId);
    const radiusInput = document.getElementById(radiusInputId);

    if (map) {
        map.invalidateSize();
        const marker = isAddMode ? markerAdd : markerEdit;
        const circle = isAddMode ? circleAdd : circleEdit;

        let coords = pariamanCoords;
        if (latLngInput && latLngInput.value) {
            const parts = latLngInput.value.split(',').map(Number);
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
                coords = parts;
            }
        }

        if (marker && circle) {
            marker.setLatLng(coords);
            circle.setLatLng(coords);
            if (radiusInput) {
                circle.setRadius(Number(radiusInput.value) || 100);
            }
            map.setView(coords, (latLngInput && latLngInput.value) ? 16 : 13);
        }
        return;
    }

    if (!document.getElementById(mapId)) return;

    map = L.map(mapId).setView(pariamanCoords, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    let initialCoords = pariamanCoords;
    const latlngStr = latLngInput ? latLngInput.value : '';
    if (latlngStr) {
        initialCoords = latlngStr.split(',').map(Number);
        map.setView(initialCoords, 16);
    }

    const marker = L.marker(initialCoords, { draggable: true }).addTo(map);
    const circle = L.circle(initialCoords, { radius: Number(radiusInput ? radiusInput.value : 100) }).addTo(map);

    if (isAddMode) { mapAdd = map; markerAdd = marker; circleAdd = circle; }
    else { mapEdit = map; markerEdit = marker; circleEdit = circle; }

    marker.on('dragend', function () {
        const pos = marker.getLatLng();
        latLngInput.value = `${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
        circle.setLatLng(pos);
        map.panTo(pos);
    });

    document.getElementById(radiusInputId).addEventListener('input', function () {
        circle.setRadius(Number(this.value));
    });

    // Tambahkan listener untuk input manual koordinat
    latLngInput.addEventListener('input', function () {
        const latlngStr = this.value.trim();
        // Regex untuk memvalidasi format "lat,lng", memperbolehkan spasi di sekitar koma
        const latLngRegex = /^-?\d{1,3}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/;

        if (latLngRegex.test(latlngStr)) {
            const [lat, lng] = latlngStr.split(',').map(s => parseFloat(s.trim()));

            // Validasi tambahan untuk rentang koordinat yang valid
            if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
                const newPos = [lat, lng];
                marker.setLatLng(newPos);
                circle.setLatLng(newPos);
                map.panTo(newPos);
            }
        }
    });
}

async function initOpdSelector(mode, selectedOpds = []) {
    // Pastikan allOpdList sudah dimuat dengan memanggil fungsi terpusat
    await loadAllOpdList();

    // Jika pemuatan gagal, allOpdList akan tetap kosong. Tampilkan pesan error di UI.
    if (allOpdList.length === 0) {
        const container = document.getElementById(mode === 'add' ? 'availableOpdContainer' : 'editAvailableOpdContainer');
        container.innerHTML = '<div class="alert alert-danger small p-2">Gagal memuat daftar OPD.</div>';
        return;
    }

    // Initialize state for the current mode
    opdState[mode].selected = [...selectedOpds].sort();
    opdState[mode].available = allOpdList.filter(opd => !selectedOpds.includes(opd)).sort();

    // Attach search listeners
    const searchAvailableInput = document.getElementById(mode === 'add' ? 'searchAvailableOpd' : 'editSearchAvailableOpd');
    const searchSelectedInput = document.getElementById(mode === 'add' ? 'searchSelectedOpd' : 'editSearchSelectedOpd');
    searchAvailableInput.onkeyup = () => renderOpdSelector(mode);
    searchSelectedInput.onkeyup = () => renderOpdSelector(mode);
    searchAvailableInput.value = '';
    searchSelectedInput.value = '';

    renderOpdSelector(mode);
}

function renderOpdSelector(mode) {
    const isAddMode = mode === 'add';
    const availableContainer = document.getElementById(isAddMode ? 'availableOpdContainer' : 'editAvailableOpdContainer');
    const selectedContainer = document.getElementById(isAddMode ? 'selectedOpdContainer' : 'editSelectedOpdContainer');
    const searchAvailableInput = document.getElementById(isAddMode ? 'searchAvailableOpd' : 'editSearchAvailableOpd');
    const searchSelectedInput = document.getElementById(isAddMode ? 'searchSelectedOpd' : 'editSearchSelectedOpd');

    const availableFilter = searchAvailableInput.value.toLowerCase();
    const selectedFilter = searchSelectedInput.value.toLowerCase();

    availableContainer.innerHTML = opdState[mode].available
        .filter(opd => opd.toLowerCase().includes(availableFilter))
        .map(opd => `<button type="button" class="list-group-item list-group-item-action py-1 px-2" onclick="moveOpd(${jsArg(opd)}, ${jsArg(mode)}, 'select')">${opd}</button>`)
        .join('');

    selectedContainer.innerHTML = opdState[mode].selected
        .filter(opd => opd.toLowerCase().includes(selectedFilter))
        .map(opd => `<button type="button" class="list-group-item list-group-item-action py-1 px-2 list-group-item-success" onclick="moveOpd(${jsArg(opd)}, ${jsArg(mode)}, 'deselect')">${opd}</button>`)
        .join('');
}

function moveOpd(opdName, mode, action) {
    if (action === 'select') {
        opdState[mode].available = opdState[mode].available.filter(item => item !== opdName);
        opdState[mode].selected.push(opdName);
    } else { // deselect
        opdState[mode].selected = opdState[mode].selected.filter(item => item !== opdName);
        opdState[mode].available.push(opdName);
    }
    opdState[mode].available.sort();
    opdState[mode].selected.sort();
    renderOpdSelector(mode);
}

function selectAllOpd(mode) {
    opdState[mode].selected.push(...opdState[mode].available);
    opdState[mode].available = [];
    opdState[mode].selected.sort();
    renderOpdSelector(mode);
}

function deselectAllOpd(mode) {
    opdState[mode].available.push(...opdState[mode].selected);
    opdState[mode].selected = [];
    opdState[mode].available.sort();
    renderOpdSelector(mode);
}

function selectOpdDinas(mode) {
    const toSelect = opdState[mode].available.filter(opd => !/\b(sd|smp|tk|paud|ra|mts|mi|ma|puskesmas)\b/i.test(opd));
    opdState[mode].available = opdState[mode].available.filter(opd => !toSelect.includes(opd));
    opdState[mode].selected.push(...toSelect);
    opdState[mode].selected.sort();
    renderOpdSelector(mode);
}

/**
 * =================================================
 * FUNGSI-FUNGSI UNTUK HALAMAN REKAP ABSENSI
 * =================================================
 */

function kembaliKeDaftar() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    const dashboard = document.getElementById('dashboardContainer');
    if (dashboard) dashboard.classList.remove('d-none');
    loadJadwalKegiatan();
}

function bukaHalamanPegawai() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    document.getElementById('pegawaiContainer').classList.remove('d-none');

    // Reset tampilan dan isi filter, jangan load data dulu
    document.getElementById('pegawaiTableBody').innerHTML = '<tr><td colspan="10" class="text-center text-muted py-4"><i class="bi bi-funnel h3"></i><br>Pilih filter di atas dan tekan "Cari" untuk menampilkan data pegawai.</td></tr>';
    document.getElementById('pegawaiFilterOpd').value = '';
    document.getElementById('pegawaiFilterSync').value = 'semua';
    document.getElementById('pegawaiFilterInstall').value = 'semua';
    document.getElementById('pegawaiSearchInput').value = '';
    populatePegawaiFilterOpd();
}

function bukaHalamanOpd() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    document.getElementById('opdContainer').classList.remove('d-none');
    loadOpdData();
}

async function lihatRekap(kodeAkses) {
    // Pindah ke tampilan rekap
    sembunyikanSemuaContainer();
    document.getElementById('rekapContainer').classList.remove('d-none');
    currentRekapData = { jadwal: null, filtered_pegawai: [] }; // Reset data cache
    resetRekapFilters();
    document.getElementById('rekapFilterView').value = 'table';

    // Reset checkbox massal & tombol hapus massal
    const selectAll = document.getElementById('rekapPilihSemua');
    if (selectAll) selectAll.checked = false;
    const btnHapus = document.getElementById('btnHapusTerpilih');
    if (btnHapus) btnHapus.classList.add('d-none');
    const btnEdit = document.getElementById('btnEditTerpilih');
    if (btnEdit) btnEdit.classList.add('d-none');

    // Reset tampilan tabel dan foto ke default (tabel)
    const tableView = document.getElementById('rekapTableView');
    const photoGridView = document.getElementById('rekapPhotoGridView');
    const tableBody = document.getElementById('rekapTableBody');

    tableView.classList.remove('d-none');
    photoGridView.classList.add('d-none');
    photoGridView.innerHTML = ''; // Kosongkan grid foto

    // Tampilkan loading di tabel
    tableBody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4"><div class="spinner-border spinner-border-sm"></div> Memuat data awal...</td></tr>';

    // Reset modal ringkasan
    document.getElementById('rekapPerOpdContainerModal').innerHTML = '';

    // Sembunyikan tombol download excel saat rekap baru dibuka


    try {
        // Panggil API untuk mendapatkan info dasar jadwal dan list OPD untuk filter
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/${kodeAkses}`);
        if (!result.status) {
            Swal.fire('Gagal', 'Gagal memuat rekap: ' + result.message, 'error');
            kembaliKeDaftar();
            return;
        }
        currentRekapData.jadwal = result.data.jadwal;
        renderRekapHeader(result.data.jadwal);
        populateRekapFilters(result.data.opd_for_filter); // Isi filter OPD

        // Kembalikan tabel ke state awal, menunggu input user
        tableBody.innerHTML = `<tr><td colspan="6" class="text-center text-muted py-4"><i class="bi bi-funnel h3"></i><br>Pilih filter di atas dan tekan "Tampilkan" untuk melihat data.</td></tr>`;

    } catch (error) {
        console.error('Error loading rekap:', error);
        kembaliKeDaftar();
    }
}

function renderRekapHeader(jadwal) {
    document.getElementById('rekapJudul').innerText = jadwal.judul;
    const tanggalFormatted = new Date(jadwal.tanggal).toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    document.getElementById('rekapDetailWaktu').innerText = `${tanggalFormatted} | ${jadwal.jam_mulai} - ${jadwal.jam_selesai} WIB`;
    document.getElementById('rekapKategori').innerText = jadwal.kategori;
}

function renderRekapSummary(summaryData, containerId) {
    const container = document.getElementById(containerId);
    const perOpdSummary = summaryData.per_opd_summary;
    const overallSummary = summaryData.summary;

    if (perOpdSummary.length === 0) {
        container.innerHTML = '<div class="text-center text-muted p-3">Tidak ada data target pegawai untuk kegiatan ini.</div>';
        return;
    }

    let html = perOpdSummary.map(opd => {
        const opdHadir = opd.statuses['Hadir'] || 0;
        const opdPercentage = opd.target > 0 ? Math.round((opdHadir / opd.target) * 100) : 0;
        return `
        <div class="mb-3 border-bottom pb-3">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="fw-bold">${opd.opd_name}</span>
                <span class="fw-bold ${opdHadir === opd.target ? 'text-danger' : 'text-dark'}">${opdHadir} / ${opd.target} Pegawai (${opdPercentage}%)</span>
            </div>
            <div class="progress" style="height: 20px;"><div class="progress-bar bg-danger" role="progressbar" style="width: ${opdPercentage}%;" aria-valuenow="${opdPercentage}">${opdPercentage > 0 ? opdPercentage + '%' : ''}</div></div>
            <div class="row gx-2 gy-1 small mt-2 text-center">
                ${Object.entries(opd.statuses).map(([statusName, count]) => {
            let badgeClass = 'bg-primary-subtle';
            let textClass = 'text-primary-emphasis';
            if (statusName === 'Hadir') { badgeClass = 'bg-success-subtle'; textClass = 'text-success-emphasis'; }
            else if (statusName === 'Belum Absen' || statusName === 'Alpa') { badgeClass = 'bg-danger-subtle'; textClass = 'text-danger-emphasis'; }
            return `
                    <div class="col">
                        <div class="p-2 ${badgeClass} rounded h-100">
                            <div class="fw-bold fs-6">${count}</div>
                            <div class="${textClass}" style="font-size: 0.7rem;">${statusName}</div>
                        </div>
                    </div>
                    `;
        }).join('')}
            </div>
        </div>
    `}).join('');

    const totalHadir = (overallSummary.statuses['Hadir'] || 0);
    const percentage = overallSummary.total_target > 0 ? Math.round((totalHadir / overallSummary.total_target) * 100) : 0;

    const summaryHeader = `
        <div class="mb-4 p-3 bg-light rounded border">
            <div class="d-flex justify-content-between align-items-center mb-2"><span class="fw-bold h5">Total Keseluruhan</span><span class="fw-bold h5">${totalHadir} / ${overallSummary.total_target} Pegawai (${percentage}%)</span></div>
            <div class="progress" style="height: 25px;"><div class="progress-bar progress-bar-striped bg-danger" role="progressbar" style="width: ${percentage}%;">${percentage}% Hadir</div></div>
            <div class="row gx-2 gy-1 small mt-2 text-center">
                ${Object.entries(overallSummary.statuses).map(([statusName, count]) => {
        let badgeClass = 'bg-primary-subtle';
        let textClass = 'text-primary-emphasis';
        if (statusName === 'Hadir') { badgeClass = 'bg-success-subtle'; textClass = 'text-success-emphasis'; }
        else if (statusName === 'Belum Absen' || statusName === 'Alpa') { badgeClass = 'bg-danger-subtle'; textClass = 'text-danger-emphasis'; }
        return `
                    <div class="col">
                        <div class="p-2 ${badgeClass} rounded h-100">
                            <div class="fw-bold fs-6">${count}</div>
                            <div class="${textClass}" style="font-size: 0.7rem;">${statusName}</div>
                        </div>
                    </div>
                    `;
    }).join('')}
            </div>
        </div>
    `;

    let warningBanner = '';
    if (overallSummary.menunggu_verifikasi && overallSummary.menunggu_verifikasi > 0) {
        warningBanner = `
        <div class="alert alert-warning d-flex align-items-center mb-4" role="alert">
            <i class="bi bi-exclamation-triangle-fill fs-4 me-3"></i>
            <div>
                <strong>Perhatian:</strong> Terdapat <strong>${overallSummary.menunggu_verifikasi}</strong> pengajuan kehadiran/izin yang statusnya masih <strong>Menunggu Verifikasi Admin</strong>. Silakan periksa daftar absensi dan lakukan verifikasi.
            </div>
        </div>
        `;
    }

    container.innerHTML = warningBanner + summaryHeader + html;
}

function populateRekapFilters(opdList) {
    populateOpdCheckboxContainer('rekapFilterOpdContainer', opdList);
}

function resetRekapFilters() {
    const opdSelect = document.getElementById('rekapFilterOpdContainer');
    if (opdSelect && opdSelect.tomselect) opdSelect.tomselect.setValue(['semua']);
    document.getElementById('rekapSearchInput').value = '';
    // Saat direset, defaultnya adalah semua data
    document.getElementById('rekapFilterStatus').value = 'semua';
    document.getElementById('rekapFilterVerifikasi').value = 'semua';
}
async function terapkanFilterRekap(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const pt = document.getElementById("rekapPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("rekapPagination"); if (pb) pb.classList.add("d-none");
    const selectedOpds = getSelectedOpdFromCheckbox('rekapFilterOpdContainer');
    const statusKehadiran = document.getElementById('rekapFilterStatus').value;
    const statusVerifikasi = document.getElementById('rekapFilterVerifikasi').value;
    const selectedView = document.getElementById('rekapFilterView').value;
    const searchInput = document.getElementById('rekapSearchInput').value;

    const tbody = document.getElementById('rekapTableBody');
    const tableView = document.getElementById('rekapTableView');
    const photoGridView = document.getElementById('rekapPhotoGridView');

    const checkAllHeader = document.getElementById('rekapPilihSemua').parentElement;

    // Atur tampilan dan tampilkan indikator muat data
    if (selectedView === 'table') {
        tableView.classList.remove('d-none');
        photoGridView.classList.add('d-none');
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><div class="spinner-border spinner-border-sm"></div> Memuat data...</td></tr>';
        checkAllHeader.classList.remove('d-none');
    } else { // photo view
        tableView.classList.add('d-none');
        photoGridView.classList.remove('d-none');
        photoGridView.innerHTML = '<div class="col-12 text-center text-muted py-4"><div class="spinner-border spinner-border-sm"></div> Memuat foto...</div>';
        checkAllHeader.classList.add('d-none');
        document.getElementById('btnHapusTerpilih')?.classList.add('d-none');
        document.getElementById('btnEditTerpilih')?.classList.add('d-none');
    }

    // Selalu sembunyikan tombol download saat filter baru diterapkan


    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/details/${currentRekapData.jadwal.kode_akses}`, {
            method: 'POST',
            body: JSON.stringify({ opd_list: selectedOpds, status_kehadiran: statusKehadiran, status_verifikasi: statusVerifikasi, search: searchInput, page: paginasiState.page, limit: paginasiState.limit })
        });

        if (result.status) {
            currentRekapData.filtered_pegawai = result.data.data;
            lastRekapPagination = result.data.pagination;
            renderPaginationControls('rekapPagination', result.data.pagination, 'rekap');
            if (selectedView === 'table') {
                renderRekapTable(currentRekapData.filtered_pegawai, result.data.pagination);
            } else {
                renderFotoKehadiranGrid(currentRekapData.filtered_pegawai);
            }

            // Tampilkan tombol download jika ada data
            if (result.data.data.length > 0) {

            }
        } else {
            // Tangani error dari API, ganti indikator muat dengan pesan error
            if (selectedView === 'table') {
                tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Gagal memuat data: ${result.message}</td></tr>`;
            } else {
                photoGridView.innerHTML = `<div class="col-12 text-center text-danger py-4">Gagal memuat data: ${result.message}</div>`;
            }
        }
    } catch (error) {
        console.error('Error applying rekap filter:', error);
        // Tangani error koneksi, ganti indikator muat dengan pesan error
        if (selectedView === 'table') {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
        } else {
            photoGridView.innerHTML = `<div class="col-12 text-center text-danger py-4">Terjadi kesalahan koneksi.</div>`;
        }
    }
}

/**
 * =================================================
 * FUNGSI-FUNGSI UNTUK HALAMAN MANAJEMEN OPD
 * =================================================
 */
let currentOpdMode = 'add';

async function loadOpdData() {
    const tbody = document.getElementById('opdTableBody');
    setTableLoading(tbody, 3, 'Memuat data OPD...');

    try {
        // Tambahkan timestamp untuk bypass cache
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/opd?_=${new Date().getTime()}`);
        if (result.status) {
            currentOpdData = result.data;
            renderOpdTable(currentOpdData);
        } else {
            tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">Gagal memuat data: ${result.message}</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading OPD data:', error);
        tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
    }
}

function renderOpdTable(opdList) {
    const tbody = document.getElementById('opdTableBody');
    if (opdList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="3" class="text-center text-muted py-4">Tidak ada data OPD.</td></tr>';
        return;
    }

    tbody.innerHTML = opdList.map((opd, i) => {
        return `
            <tr>
                <td class="text-center">${i + 1}</td>
                <td>${opd.nama_opd}</td>
                <td class="text-center">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-warning" onclick='bukaModalEditOpd(${jsObj(opd)})' title="Edit OPD"><i class="bi bi-pencil-fill"></i></button>
                        <button class="btn btn-outline-danger" onclick="hapusOpd(${jsArg(opd.id)}, ${jsArg(opd.nama_opd)})" title="Hapus OPD"><i class="bi bi-trash-fill"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function bukaModalTambahOpd() {
    currentOpdMode = 'add';
    document.getElementById('formOpd').reset();

    const header = document.getElementById('modalOpdHeader');
    const title = document.getElementById('modalOpdTitle');
    const button = document.getElementById('btnSimpanOpd');

    header.className = 'modal-header bg-danger text-white border-0';
    title.innerHTML = '<i class="bi bi-building"></i> Tambah OPD Baru';
    button.className = 'btn btn-danger w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-plus-circle"></i> Tambah OPD';

    modalOpd.show();
}

function bukaModalEditOpd(opd) {
    currentOpdMode = 'edit';
    document.getElementById('formOpd').reset();

    const header = document.getElementById('modalOpdHeader');
    const title = document.getElementById('modalOpdTitle');
    const button = document.getElementById('btnSimpanOpd');

    header.className = 'modal-header bg-warning text-dark border-0';
    title.innerHTML = '<i class="bi bi-pencil-square"></i> Edit Nama OPD';
    button.className = 'btn btn-warning w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-floppy"></i> Simpan Perubahan';

    document.getElementById('opdId').value = opd.id;
    document.getElementById('opdNama').value = opd.nama_opd;

    modalOpd.show();
}

async function submitOpd(event) {
    event.preventDefault();
    const btn = document.getElementById('btnSimpanOpd');

    const payload = {
        nama_opd: document.getElementById('opdNama').value,
    };

    let url = `${API_BASE_URL}/admin/opd`;
    let method = 'POST';

    if (currentOpdMode === 'edit') {
        const opdId = document.getElementById('opdId').value;
        url = `${API_BASE_URL}/admin/opd/${opdId}`;
        method = 'PUT';
    }

    await withButtonLoading(btn, '<span class="spinner-border spinner-border-sm"></span> Menyimpan...', async () => {
        try {
            const result = await fetchWithAuth(url, { method: method, body: JSON.stringify(payload) });
            if (result.status) {
                modalOpd.hide();
                showAdminToast(result.message);
                loadOpdData();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        } catch (error) {
            console.error('Error submitting OPD:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan data OPD.', 'error');
        }
    });
}

async function hapusOpd(id, nama) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus OPD:<br><b>${nama}</b>.<br>Aksi ini tidak dapat dibatalkan!`,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/opd/${id}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                loadOpdData();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting OPD:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus OPD.', 'error');
        }
    });
}

async function syncOpdList() {
    await confirmAndExecute({
        title: 'Sinkronkan Cache OPD?',
        html: 'Anda akan memperbarui daftar OPD yang disimpan di cache Cloudflare. Ini akan memastikan PWA menggunakan daftar OPD terbaru.',
        icon: 'info',
        confirmButtonColor: '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Sinkronkan!',
        cancelButtonText: 'Batal',
        loadingTitle: 'Memulai sinkronisasi...',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/opd/sync-kv`, { method: 'POST' }),
        onSuccess: (res) => {
            if (res.status) {
                showAdminToast(res.message);
            } else {
                Swal.fire('Gagal', res.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error syncing OPD list:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat sinkronisasi cache OPD.', 'error');
        }
    });
}

/**
 * =================================================
 * FUNGSI-FUNGSI UNTUK HALAMAN MANAJEMEN LOKASI KEGIATAN
 * =================================================
 */
let currentLokasiKegiatanData = [];
let currentLokasiKegiatanMode = 'add';
let mapLokasiKegiatan = null;
let markerLokasiKegiatan = null;
const PARIAMAN_COORDS = [-0.6276, 100.1209];

function bukaHalamanLokasiKegiatan() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    document.getElementById('lokasiKegiatanContainer').classList.remove('d-none');
    loadLokasiKegiatanData();
}

async function loadLokasiKegiatanData() {
    const tbody = document.getElementById('lokasiKegiatanTableBody');
    if (!tbody) return;
    setTableLoading(tbody, 4, 'Memuat data lokasi kegiatan...');

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/lokasi-kegiatan?_=${new Date().getTime()}`);
        if (result.status) {
            currentLokasiKegiatanData = result.data || [];
            renderLokasiKegiatanTable(currentLokasiKegiatanData);
        } else {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger py-4">Gagal memuat data: ${escapeHtml(result.message)}</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading Lokasi Kegiatan data:', error);
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>';
    }
}

function renderLokasiKegiatanTable(list) {
    const tbody = document.getElementById('lokasiKegiatanTableBody');
    if (!tbody) return;
    if (!list || list.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">Tidak ada data lokasi kegiatan.</td></tr>';
        return;
    }

    tbody.innerHTML = list.map((item, i) => {
        return `
            <tr>
                <td class="text-center">${i + 1}</td>
                <td>${escapeHtml(item.nama_lokasi)}</td>
                <td>${formatLokasiKoordinat(item.lat, item.lng)}</td>
                <td class="text-center">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-warning" onclick='bukaModalEditLokasiKegiatan(${jsObj(item)})' title="Edit Lokasi"><i class="bi bi-pencil-fill"></i></button>
                        <button class="btn btn-outline-danger" onclick="hapusLokasiKegiatan(${jsArg(item.id)}, ${jsArg(item.nama_lokasi)})" title="Hapus Lokasi"><i class="bi bi-trash-fill"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function formatLokasiKoordinat(lat, lng) {
    if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') return '-';
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!isFinite(latNum) || !isFinite(lngNum)) return '-';
    return `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}`;
}

/**
 * =================================================
 * AUTOSUGGEST "LOKASI KEGIATAN" DI MODAL JADWAL
 * =================================================
 * Daftar lokasi difetch sekali lalu difilter di browser (client-side).
 */
let lokasiKegiatanCache = null;
let lokasiKegiatanCachePromise = null;

function filterLokasiKegiatan(list, query, limit = 8) {
    const src = Array.isArray(list) ? list : [];
    const q = String(query === null || query === undefined ? '' : query).trim().toLowerCase();
    const cocok = q
        ? src.filter(item => String((item && item.nama_lokasi) || '').toLowerCase().includes(q))
        : src;
    return cocok.slice(0, limit);
}

async function loadLokasiKegiatanCache() {
    if (lokasiKegiatanCache) return lokasiKegiatanCache;
    if (!lokasiKegiatanCachePromise) {
        lokasiKegiatanCachePromise = fetchWithAuth(`${API_BASE_URL}/admin/lokasi-kegiatan`)
            .then(result => {
                lokasiKegiatanCache = (result && result.status) ? (result.data || []) : [];
                return lokasiKegiatanCache;
            })
            .catch(error => {
                console.error('Error loading lokasi kegiatan:', error);
                lokasiKegiatanCache = [];
                return lokasiKegiatanCache;
            })
            .finally(() => { lokasiKegiatanCachePromise = null; });
    }
    return lokasiKegiatanCachePromise;
}

/**
 * Isi koordinat dan pindahkan marker Leaflet sesuai lokasi terpilih.
 * Marker tetap bisa digeser/diisi manual sesudahnya.
 */
function terapkanLokasiKegiatan(mode, item) {
    if (!item) return;
    const lat = Number(item.lat);
    const lng = Number(item.lng);
    if (!isFinite(lat) || !isFinite(lng)) return;

    const isAdd = mode === 'add';
    const input = document.getElementById(isAdd ? 'geoLatLang' : 'editGeoLatLang');
    if (input) input.value = `${lat.toFixed(6)},${lng.toFixed(6)}`;

    const marker = isAdd ? markerAdd : markerEdit;
    // fire('dragend') memakai listener existing: circle ikut pindah + input disegarkan.
    if (marker) marker.setLatLng([lat, lng]).fire('dragend');
}

function initLokasiSaran(mode) {
    const isAdd = mode === 'add';
    const input = document.getElementById(isAdd ? 'lokasiSaranAdd' : 'lokasiSaranEdit');
    const list = document.getElementById(isAdd ? 'lokasiSaranAddList' : 'lokasiSaranEditList');
    if (!input || !list) return;

    let items = [];

    const sembunyikan = () => {
        list.classList.add('d-none');
        list.innerHTML = '';
    };

    const render = () => {
        const daftar = filterLokasiKegiatan(lokasiKegiatanCache || [], input.value);
        items = daftar;
        if (daftar.length === 0) {
            list.innerHTML = `<div class="list-group-item small text-muted py-1 px-2">${
                lokasiKegiatanCache && lokasiKegiatanCache.length ? 'Lokasi tidak ditemukan.' : 'Belum ada data lokasi kegiatan.'
            }</div>`;
        } else {
            list.innerHTML = daftar.map((item, i) => `<button type="button" class="list-group-item list-group-item-action py-1 px-2 small" data-lokasi-index="${i}">
                ${escapeHtml(item.nama_lokasi)} <span class="text-muted">— ${escapeHtml(formatLokasiKoordinat(item.lat, item.lng))}</span>
              </button>`).join('');
        }
        list.classList.remove('d-none');
    };

    const pilih = (index) => {
        const item = items[index];
        if (!item) return;
        input.value = item.nama_lokasi || '';
        terapkanLokasiKegiatan(mode, item);
        sembunyikan();
    };

    if (input.dataset.lokasiSaranBound !== '1') {
        input.dataset.lokasiSaranBound = '1';
        input.addEventListener('focus', async () => {
            await loadLokasiKegiatanCache();
            if (document.activeElement === input) render();
        });
        input.addEventListener('input', () => {
            if (lokasiKegiatanCache) render();
        });
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                if (!list.classList.contains('d-none')) pilih(0);
            } else if (event.key === 'Escape') {
                sembunyikan();
            }
        });
        input.addEventListener('blur', () => { setTimeout(sembunyikan, 150); });
        // pointerdown jalan sebelum blur, jadi klik saran tidak hilang.
        list.addEventListener('pointerdown', (event) => {
            const tombol = event.target.closest('[data-lokasi-index]');
            if (!tombol) return;
            event.preventDefault();
            pilih(Number(tombol.dataset.lokasiIndex));
        });
    }

    sembunyikan();
}


function initMapLokasiKegiatan(lat, lng) {
    const hasCoords = isFinite(Number(lat)) && isFinite(Number(lng)) && lat !== null && lat !== '' && lng !== null && lng !== '';
    const coords = hasCoords ? [Number(lat), Number(lng)] : PARIAMAN_COORDS;

    if (!mapLokasiKegiatan) {
        mapLokasiKegiatan = L.map('mapLokasiKegiatan').setView(coords, hasCoords ? 16 : 13);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(mapLokasiKegiatan);
        markerLokasiKegiatan = L.marker(coords, { draggable: true }).addTo(mapLokasiKegiatan);

        markerLokasiKegiatan.on('dragend', function () {
            const pos = markerLokasiKegiatan.getLatLng();
            setLokasiKegiatanCoordsInput(pos.lat, pos.lng);
        });

        // Klik peta memindahkan marker
        mapLokasiKegiatan.on('click', function (e) {
            markerLokasiKegiatan.setLatLng(e.latlng);
            setLokasiKegiatanCoordsInput(e.latlng.lat, e.latlng.lng);
        });
    } else {
        mapLokasiKegiatan.invalidateSize();
        markerLokasiKegiatan.setLatLng(coords);
        mapLokasiKegiatan.setView(coords, hasCoords ? 16 : 13);
    }
    setLokasiKegiatanCoordsInput(coords[0], coords[1]);
}

function setLokasiKegiatanCoordsInput(lat, lng) {
    const latInput = document.getElementById('lokasiKegiatanLat');
    const lngInput = document.getElementById('lokasiKegiatanLng');
    if (latInput) latInput.value = Number(lat).toFixed(6);
    if (lngInput) lngInput.value = Number(lng).toFixed(6);
}

// Saat input manual koordinat berubah, pindahkan marker
function syncLokasiKegiatanMarkerFromInput() {
    if (!mapLokasiKegiatan || !markerLokasiKegiatan) return;
    const lat = parseFloat(document.getElementById('lokasiKegiatanLat').value);
    const lng = parseFloat(document.getElementById('lokasiKegiatanLng').value);
    if (isFinite(lat) && isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        const pos = [lat, lng];
        markerLokasiKegiatan.setLatLng(pos);
        mapLokasiKegiatan.panTo(pos);
    }
}

function bukaModalTambahLokasiKegiatan() {
    currentLokasiKegiatanMode = 'add';
    document.getElementById('formLokasiKegiatan').reset();
    document.getElementById('lokasiKegiatanId').value = '';

    const header = document.getElementById('modalLokasiKegiatanHeader');
    const title = document.getElementById('modalLokasiKegiatanTitle');
    const button = document.getElementById('btnSimpanLokasiKegiatan');

    header.className = 'modal-header bg-danger text-white border-0';
    title.innerHTML = '<i class="bi bi-geo-alt"></i> Tambah Lokasi Kegiatan';
    button.className = 'btn btn-danger w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-plus-circle"></i> Tambah Lokasi';

    modalLokasiKegiatan.show();
}

function bukaModalEditLokasiKegiatan(lokasi) {
    currentLokasiKegiatanMode = 'edit';
    document.getElementById('formLokasiKegiatan').reset();

    const header = document.getElementById('modalLokasiKegiatanHeader');
    const title = document.getElementById('modalLokasiKegiatanTitle');
    const button = document.getElementById('btnSimpanLokasiKegiatan');

    header.className = 'modal-header bg-warning text-dark border-0';
    title.innerHTML = '<i class="bi bi-pencil-square"></i> Edit Lokasi Kegiatan';
    button.className = 'btn btn-warning w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-floppy"></i> Simpan Perubahan';

    document.getElementById('lokasiKegiatanId').value = lokasi.id;
    document.getElementById('lokasiKegiatanNama').value = lokasi.nama_lokasi;
    document.getElementById('lokasiKegiatanLat').value = lokasi.lat;
    document.getElementById('lokasiKegiatanLng').value = lokasi.lng;

    modalLokasiKegiatan.show();
}

async function submitLokasiKegiatan(event) {
    event.preventDefault();
    const btn = document.getElementById('btnSimpanLokasiKegiatan');

    const payload = {
        nama_lokasi: document.getElementById('lokasiKegiatanNama').value.trim(),
        lat: document.getElementById('lokasiKegiatanLat').value,
        lng: document.getElementById('lokasiKegiatanLng').value
    };

    let url = `${API_BASE_URL}/admin/lokasi-kegiatan`;
    let method = 'POST';

    if (currentLokasiKegiatanMode === 'edit') {
        const id = document.getElementById('lokasiKegiatanId').value;
        url = `${API_BASE_URL}/admin/lokasi-kegiatan/${id}`;
        method = 'PUT';
    }

    await withButtonLoading(btn, '<span class="spinner-border spinner-border-sm"></span> Menyimpan...', async () => {
        try {
            const result = await fetchWithAuth(url, { method: method, body: JSON.stringify(payload) });
            if (result.status) {
                modalLokasiKegiatan.hide();
                showAdminToast(result.message);
                loadLokasiKegiatanData();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        } catch (error) {
            console.error('Error submitting Lokasi Kegiatan:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan data lokasi kegiatan.', 'error');
        }
    });
}

async function hapusLokasiKegiatan(id, nama) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus lokasi kegiatan:<br><b>${escapeHtml(nama)}</b>.<br>Aksi ini tidak dapat dibatalkan!`,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/lokasi-kegiatan/${id}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                loadLokasiKegiatanData();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting Lokasi Kegiatan:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus lokasi kegiatan.', 'error');
        }
    });
}

function renderRekapTable(filteredPegawai, pagination = null) {
    const tbody = document.getElementById('rekapTableBody');
    const tableView = document.getElementById('rekapTableView');
    tableView.classList.remove('d-none');
    document.getElementById('rekapPhotoGridView').classList.add('d-none');

    // Injeksi Banner Warning
    let warningContainer = document.getElementById('rekap-warning-container');
    if (!warningContainer) {
        warningContainer = document.createElement('div');
        warningContainer.id = 'rekap-warning-container';
        tableView.parentNode.insertBefore(warningContainer, tableView);
    }

    const pendingCount = (pagination && typeof pagination.pending_verifikasi_count === 'number')
        ? pagination.pending_verifikasi_count
        : filteredPegawai.filter(p => p.status_verifikasi === 'Menunggu Verifikasi Admin').length;

    if (pendingCount > 0) {
        warningContainer.innerHTML = `<div class="alert alert-warning shadow-sm border-warning mb-3"><i class="bi bi-exclamation-triangle-fill me-2"></i>Terdapat <strong>${pendingCount}</strong> absensi yang <strong>Menunggu Verifikasi Admin</strong> pada data hasil filter di bawah ini. Harap segera periksa.</div>`;
    } else {
        warningContainer.innerHTML = '';
    }

    const checkAllHeader = document.getElementById('rekapPilihSemua').parentElement;
    document.getElementById('rekapPilihSemua').checked = false;
    document.getElementById('btnHapusTerpilih')?.classList.add('d-none');
    document.getElementById('btnEditTerpilih')?.classList.add('d-none');

    if (filteredPegawai.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada data yang cocok dengan filter.</td></tr>';
        checkAllHeader.classList.add('d-none');
    } else {
        tbody.innerHTML = filteredPegawai.map((p, i) => {
            const pegawaiInfo = `
                <strong class="d-block">${p.nama_pegawai}</strong>
                <small class="text-muted">NIP: ${p.nip}</small>
                <small class="d-block text-muted">Jabatan: ${p.jabatan || '-'}</small>
            `;

            // --- Kolom Detail Absensi ---
            let detailAbsensiInfo = '<span class="text-muted fst-italic">Belum Absen</span>';
            // Kehadiran dianggap valid hanya jika ada waktu absen DAN statusnya tidak ditolak oleh admin.
            const isHadir = p.waktu_absen && p.status_verifikasi !== 'Ditolak Oleh Admin';

            if (isHadir) {
                const waktu = new Date(p.waktu_absen).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

                let kehadiranBadge = '';
                const statusHadir = p.status_kehadiran || 'Hadir';

                switch (statusHadir) {
                    case 'Hadir':
                        kehadiranBadge = `<span class="badge bg-danger">Hadir</span>`;
                        break;
                    case 'Hadir Terlambat':
                        kehadiranBadge = `<span class="badge bg-warning text-dark">Hadir Terlambat</span>`;
                        break;
                    case 'Hadir Diluar Lokasi':
                        kehadiranBadge = `<span class="badge bg-info text-dark">Hadir Diluar Lokasi</span>`;
                        break;
                    case 'Hadir Terlambat Diluar Lokasi':
                        kehadiranBadge = `<span class="badge bg-danger">Terlambat &amp; Diluar Lokasi</span>`;
                        break;
                    case 'Dinas Dalam Daerah':
                        kehadiranBadge = `<span class="badge bg-primary">Dinas Dalam Daerah</span>`;
                        break;
                    case 'Dinas Luar Daerah':
                        kehadiranBadge = `<span class="badge bg-primary">Dinas Luar Daerah</span>`;
                        break;
                    case 'Tugas Belajar':
                        kehadiranBadge = `<span class="badge bg-info text-dark">Tugas Belajar</span>`;
                        break;
                    default:
                        kehadiranBadge = `<span class="badge bg-secondary">${statusHadir}</span>`;
                }

                detailAbsensiInfo = `
                    <strong class="d-block">${waktu} WIB</strong>
                    <div class="mt-1">${kehadiranBadge}</div>
                    <small class="text-muted d-block mt-1" title="Alamat Absen">${p.lokasi_absen || 'Lokasi tidak tercatat'}</small>
                `;
            }

            // --- Kolom Status Verifikasi ---
            let verifikasiBadge = '';
            const statusVerif = p.status_verifikasi || 'ALPA';

            switch (statusVerif) {
                case 'Terverifikasi Oleh Admin':
                    verifikasiBadge = `<span class="badge bg-danger">Disahkan Admin</span>`;
                    break;
                case 'Terverifikasi Sistem':
                case 'Terverifikasi Oleh Sistem':
                    verifikasiBadge = `<span class="badge bg-danger">Terverifikasi Sistem</span>`;
                    break;
                case 'Ditolak Oleh Admin':
                    verifikasiBadge = `<span class="badge bg-danger">Ditolak Admin</span>`;
                    break;
                case 'Menunggu Verifikasi Admin':
                case 'Menunggu Verifikasi':
                    verifikasiBadge = `<span class="badge bg-warning text-dark border border-warning"><i class="bi bi-hourglass-split"></i> Menunggu Verifikasi</span>`;
                    break;
                case 'ALPA':
                default:
                    verifikasiBadge = `<span class="badge bg-secondary">Alpa</span>`;
                    break;
            }

            let fotoLink = '';
            if (p.nama_file_foto && p.nama_file_foto !== 'MANUAL_INPUT.jpg') {
                const isDrive = p.nama_file_foto.startsWith('http://') || p.nama_file_foto.startsWith('https://');
                const urlFoto = isDrive ? p.nama_file_foto : `${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}`;
                const icon = isDrive ? '<i class="bi bi-google"></i> Link Drive' : '<i class="bi bi-camera-fill"></i> Lihat Foto';
                fotoLink = `<a href="${urlFoto}" target="_blank" class="d-block small text-decoration-none mt-1">${icon}</a>`;
            }

            let keteranganHtml = '';
            if (p.keterangan && p.keterangan !== '-') {
                keteranganHtml += `<div class="mt-1"><span class="badge bg-info text-dark" style="font-size:10px;">Pegawai:</span> <span class="small text-dark fst-italic">"${p.keterangan}"</span></div>`;
            }
            if (p.keterangan_verifikasi && p.keterangan_verifikasi !== '-') {
                keteranganHtml += `<div class="mt-1"><span class="badge bg-warning text-dark" style="font-size:10px;">Admin:</span> <span class="small text-dark fst-italic">"${p.keterangan_verifikasi}"</span></div>`;
            }

            const statusKeteranganInfo = `${verifikasiBadge}${fotoLink}${keteranganHtml}`;


            return `<tr>
                <td class="text-center align-middle"><input class="form-check-input rekap-pilih-checkbox" type="checkbox" value="${p.nip}" onchange="updateTombolHapusMassal()"></td>
                <td class="text-center">${(paginasiState.page - 1) * paginasiState.limit + i + 1}</td>
                <td>${pegawaiInfo}</td>
                <td>${p.perangkat_daerah}</td>
                <td>${detailAbsensiInfo}</td>
                <td>${statusKeteranganInfo}</td>
                <td class="text-center">
                    <div class="btn-group btn-group-sm" role="group">
                        <button class="btn btn-outline-danger" onclick='bukaModalVerifikasi(${jsObj(p)})' title="Edit Status">
                            <i class="bi bi-pencil-square"></i>
                        </button>
                        <button class="btn btn-outline-danger" onclick="hapusDataAbsensi(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)}, ${jsArg(currentRekapData.jadwal.kode_akses)})" title="Hapus dari Rekap">
                            <i class="bi bi-person-x-fill"></i>
                        </button>
                    </div>
                </td>
            </tr>`;
        }).join('');
        checkAllHeader.classList.remove('d-none');
    }
}

function renderFotoKehadiranGrid(filteredPegawai) {
    const photoGridView = document.getElementById('rekapPhotoGridView');
    document.getElementById('rekapTableView').classList.add('d-none');
    document.getElementById('rekapPhotoGridView').classList.remove('d-none');
    photoGridView.innerHTML = '';

    // Syarat foto ditampilkan: Ada nama file foto yang valid (bukan hasil input manual). Status verifikasi diabaikan.
    const photos = filteredPegawai.filter(p => p.nama_file_foto && p.nama_file_foto !== 'MANUAL_INPUT.jpg');

    if (photos.length === 0) {
        photoGridView.innerHTML = '<div class="col-12 text-center text-muted py-4">Tidak ada foto kehadiran yang cocok dengan filter.</div>';
        return;
    }

    photos.forEach(p => {
        const waktu = new Date(p.waktu_absen).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        let statusKehadiranBadge = '';
        switch (p.status_kehadiran) {
            case 'Hadir':
                statusKehadiranBadge = `<span class="badge bg-success">Hadir</span>`;
                break;
            case 'Alpa':
            case 'Belum Absen':
                statusKehadiranBadge = `<span class="badge bg-danger">Alpa</span>`;
                break;
            default:
                statusKehadiranBadge = `<span class="badge bg-primary">${p.status_kehadiran}</span>`;
        }

        // Tambahkan badge untuk status verifikasi agar lebih informatif
        let verifStatusBadge = '';
        switch (p.status_verifikasi) {
            case 'Terverifikasi Oleh Admin':
                verifStatusBadge = `<span class="badge bg-danger">Disahkan Admin</span>`;
                break;
            case 'Ditolak Oleh Admin':
                verifStatusBadge = `<span class="badge bg-warning text-dark">Ditolak Admin</span>`;
                break;
            case 'Terverifikasi Sistem':
            case 'Terverifikasi Oleh Sistem':
                verifStatusBadge = `<span class="badge bg-danger">Terverifikasi Sistem</span>`;
                break;
            case 'Menunggu Verifikasi Admin':
            case 'Menunggu Verifikasi':
                verifStatusBadge = `<span class="badge bg-warning text-dark border border-warning"><i class="bi bi-hourglass-split"></i> Menunggu Verifikasi</span>`;
                break;
        }


        const isDrive = p.nama_file_foto.startsWith('http://') || p.nama_file_foto.startsWith('https://');
        const isPdf = p.nama_file_foto.toLowerCase().endsWith('.pdf');

        let mediaHtml = '';
        if (isDrive) {
            mediaHtml = `<div class="d-flex flex-column align-items-center justify-content-center bg-light border-bottom" style="height: 200px;">
                            <i class="bi bi-google fs-1 text-danger mb-2"></i>
                            <span class="text-muted small">Foto dari Google Drive</span>
                            <a href="${p.nama_file_foto}" target="_blank" class="btn btn-sm btn-outline-danger mt-2">Buka Tautan</a>
                         </div>`;
        } else if (isPdf) {
            mediaHtml = `<div class="d-flex flex-column align-items-center justify-content-center bg-light border-bottom" style="height: 200px;">
                            <i class="bi bi-file-earmark-pdf-fill fs-1 text-danger mb-2"></i>
                            <span class="text-muted small fw-bold">Dokumen PDF</span>
                            <a href="${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}" target="_blank" class="btn btn-sm btn-danger mt-2"><i class="bi bi-box-arrow-up-right"></i> Buka PDF</a>
                         </div>`;
        } else {
            mediaHtml = `<img src="${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}" class="card-img-top" alt="Foto Absensi ${p.nama_pegawai}" style="height: 200px; object-fit: cover; cursor: pointer;" onclick="Swal.fire({ title: ${jsArg("Foto Kehadiran: " + p.nama_pegawai)}, imageUrl: '${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}', imageWidth: '90vw', imageHeight: 'auto', showCloseButton: true, confirmButtonText: 'Tutup' })">`;
        }

        const cardHtml = `
            <div class="col">
                <div class="card h-100 shadow-sm">
                    ${mediaHtml}
                    <div class="card-body d-flex flex-column">
                        <h6 class="card-title fw-bold mb-1">${p.nama_pegawai}</h6>
                        <p class="card-text small text-muted mb-2">${p.perangkat_daerah}</p>
                        <div class="d-flex flex-wrap gap-1 mb-2">
                            ${statusKehadiranBadge}
                            <span class="badge bg-secondary">${waktu}</span>
                            ${verifStatusBadge}
                        </div>
                        <p class="card-text small mb-1" title="Lokasi Absen"><i class="bi bi-geo-alt-fill"></i> ${p.lokasi_absen || 'Lokasi tidak tercatat'}</p>
                        ${p.keterangan && p.keterangan !== '-' ? `<p class="card-text small fst-italic text-info mb-1" title="Keterangan Pegawai"><span class="badge bg-info text-dark me-1" style="font-size:10px;">Pegawai</span> "${p.keterangan}"</p>` : ''}
                        ${p.keterangan_verifikasi && p.keterangan_verifikasi !== '-' ? `<p class="card-text small fst-italic text-warning mb-1" title="Keterangan Admin"><span class="badge bg-warning text-dark me-1" style="font-size:10px;">Admin</span> "${p.keterangan_verifikasi}"</p>` : ''}
                        
                        <div class="mt-auto pt-2 border-top">
                            <button class="btn btn-sm btn-outline-danger w-100" onclick='bukaModalVerifikasi(${jsObj(p)})'>
                                <i class="bi bi-pencil-square"></i> Edit Status
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        photoGridView.innerHTML += cardHtml;
    });
}

async function hapusDataAbsensi(nip, nama, kodeAkses) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus <b>${nama}</b> (NIP: ${nip}) dari rekap kegiatan ini. <br><br><strong class="text-danger">Aksi ini tidak dapat dibatalkan dan akan menghilangkan data kehadiran/ketidakhadiran pegawai ini dari rekap.</strong>`,
        icon: 'warning',
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/${kodeAkses}/${nip}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                currentRekapData.filtered_pegawai = currentRekapData.filtered_pegawai.filter(p => p.nip !== nip);
                const selectedView = document.getElementById('rekapFilterView').value;
                if (selectedView === 'table') {
                    renderRekapTable(currentRekapData.filtered_pegawai);
                } else {
                    renderFotoKehadiranGrid(currentRekapData.filtered_pegawai);
                }
                refreshRekapSummary();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting absensi data:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus data absensi.', 'error');
        }
    });
}

async function bukaModalVerifikasi(pegawai) {
    document.getElementById('formVerifikasi').reset();

    document.getElementById('verifNama').value = pegawai.nama_pegawai;
    document.getElementById('verifNip').value = pegawai.nip;
    document.getElementById('verifKodeAkses').value = currentRekapData.jadwal.kode_akses;

    const verifStatusSelect = document.getElementById('verifStatus');
    if (pegawai.status_verifikasi === 'Ditolak Oleh Admin') {
        verifStatusSelect.value = 'Ditolak Oleh Admin';
    } else {
        verifStatusSelect.value = 'Terverifikasi Oleh Admin';
    }

    // --- NEW: Populate OPD and Jabatan ---
    await loadAllOpdList(); // Ensure OPD list is available
    const opdSelect = document.getElementById('verifOpd');
    opdSelect.innerHTML = ''; // Clear previous options
    allOpdList.forEach(opd => {
        const option = document.createElement('option');
        option.value = opd;
        option.textContent = opd;
        if (opd === pegawai.perangkat_daerah) {
            option.selected = true;
        }
        opdSelect.appendChild(option);
    });
    document.getElementById('verifJabatan').value = pegawai.jabatan || '';

    document.getElementById('verifStatusLama').textContent = pegawai.status_verifikasi || 'ALPA';
    document.getElementById('verifKeteranganPegawai').value = pegawai.keterangan || '-';
    document.getElementById('verifKeterangan').value = pegawai.keterangan_verifikasi || '';

    const verifLinkFoto = document.getElementById('verifLinkFoto');
    const verifTanpaFoto = document.getElementById('verifTanpaFoto');

    const verifBuktiDukung = document.getElementById('verifBuktiDukung');
    const verifBuktiLabel = verifBuktiDukung.previousElementSibling;

    if (pegawai.nama_file_foto && pegawai.nama_file_foto !== 'MANUAL_INPUT.jpg' && pegawai.nama_file_foto !== '-') {
        const isDrive = pegawai.nama_file_foto.startsWith('http://') || pegawai.nama_file_foto.startsWith('https://');
        verifLinkFoto.href = isDrive ? pegawai.nama_file_foto : `${ORIGIN_SERVER_URL}/uploads/foto_absensi/${pegawai.nama_file_foto}`;
        verifLinkFoto.innerHTML = isDrive ? '<i class="bi bi-google"></i> Buka Link Drive' : '<i class="bi bi-box-arrow-up-right"></i> Buka di Tab Baru';
        verifLinkFoto.classList.remove('d-none');
        verifTanpaFoto.classList.add('d-none');
    } else {
        verifLinkFoto.classList.add('d-none');
        verifTanpaFoto.classList.remove('d-none');
    }

    verifBuktiDukung.required = false;
    verifBuktiLabel.innerHTML = 'Upload Bukti Dukung <span class="text-secondary fw-normal">(Opsional, Maks 1MB)</span>';
    verifBuktiLabel.classList.remove('text-danger');
    verifBuktiDukung.classList.remove('border-danger');

    modalVerifikasi.show();
}

async function submitVerifikasi(event) {
    event.preventDefault();

    const formData = new FormData();
    formData.append('kode_akses', document.getElementById('verifKodeAkses').value);
    formData.append('nip', document.getElementById('verifNip').value);
    formData.append('status_verifikasi', document.getElementById('verifStatus').value);
    const setHadir = document.getElementById('verifStatusKehadiran').value;
    if (setHadir) formData.append('status_kehadiran', setHadir);
    formData.append('keterangan', document.getElementById('verifKeterangan').value);
    formData.append('opd', document.getElementById('verifOpd').value);
    formData.append('jabatan', document.getElementById('verifJabatan').value);

    const fileInput = document.getElementById('verifBuktiDukung');
    if (fileInput.files.length > 0) {
        formData.append('bukti_dukung', fileInput.files[0]);
    } else if (fileInput.required) {
        Swal.fire('Kesalahan', 'Bukti dukung (Foto/PDF) wajib diunggah!', 'error');
        return;
    }

    const btn = document.getElementById('btnSimpanVerif');
    await withButtonLoading(btn, '<span class="spinner-border spinner-border-sm"></span> Menyimpan...', async () => {
        try {
            const result = await fetchWithAuth(`${API_BASE_URL}/admin/verifikasi`, {
                method: 'POST',
                body: formData
            });

            if (result.status) {
                modalVerifikasi.hide();
                Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 2000, icon: 'success', title: result.message });

                // In-place update data lokal tanpa refetch ulang ke server (posisi scroll & paginasi terjaga)
                const targetNip = document.getElementById('verifNip').value;
                const targetKodeAkses = document.getElementById('verifKodeAkses').value;
                const newVerifStatus = document.getElementById('verifStatus').value;
                const newKehadiranStatus = document.getElementById('verifStatusKehadiran').value;
                const newKeteranganVerif = document.getElementById('verifKeterangan').value;
                const newOpd = document.getElementById('verifOpd').value;
                const newJabatan = document.getElementById('verifJabatan').value;
                const updatedData = result.data || {};

                if (!document.getElementById('rekapKeseluruhanContainer').classList.contains('d-none')) {
                    // Menu Rekap Keseluruhan
                    if (Array.isArray(currentRekapKeseluruhanData)) {
                        currentRekapKeseluruhanData.forEach(p => {
                            if (p.nip === targetNip && p.kode_akses === targetKodeAkses) {
                                const oldVerif = p.status_verifikasi;
                                p.status_verifikasi = newVerifStatus;
                                p.status_kehadiran = newKehadiranStatus;
                                if (updatedData.waktu_absen) p.waktu_absen = updatedData.waktu_absen;
                                p.waktu = p.waktu_absen;
                                p.keterangan = newKeteranganVerif;
                                p.opd = newOpd;
                                p.nama_jabatan = newJabatan;
                                if (updatedData.status_perangkat) p.status_perangkat = updatedData.status_perangkat;

                                if (oldVerif === 'Menunggu' && newVerifStatus !== 'Menunggu') {
                                    decrementBadgeMenunggu();
                                }
                            }
                        });
                        renderRekapKeseluruhanTable(currentRekapKeseluruhanData, lastKeseluruhanPagination);
                    }
                } else {
                    // Menu Rekap Single Jadwal
                    if (currentRekapData && Array.isArray(currentRekapData.filtered_pegawai)) {
                        currentRekapData.filtered_pegawai.forEach(p => {
                            if (p.nip === targetNip) {
                                const oldVerif = p.status_verifikasi;
                                p.status_verifikasi = newVerifStatus;
                                p.status_kehadiran = newKehadiranStatus;
                                if (updatedData.waktu_absen) p.waktu_absen = updatedData.waktu_absen;
                                p.waktu = p.waktu_absen;
                                p.keterangan = newKeteranganVerif;
                                p.opd = newOpd;
                                p.nama_jabatan = newJabatan;
                                if (updatedData.status_perangkat) p.status_perangkat = updatedData.status_perangkat;

                                if (oldVerif === 'Menunggu' && newVerifStatus !== 'Menunggu') {
                                    decrementBadgeMenunggu();
                                }
                            }
                        });
                    }
                    refreshRekapSummary();
                    const selectedView = document.getElementById('rekapFilterView') ? document.getElementById('rekapFilterView').value : 'table';
                    if (selectedView === 'table') {
                        renderRekapTable(currentRekapData.filtered_pegawai, lastRekapPagination);
                    } else {
                        renderFotoKehadiranGrid(currentRekapData.filtered_pegawai);
                    }
                }
            } else {
                Swal.fire('Gagal', 'Gagal memperbarui: ' + result.message, 'error');
            }
        } catch (error) {
            console.error('Error submitting verification:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan verifikasi absensi.', 'error');
        }
    });
}

// --- FUNGSI SET ABSEN MASAL DIHAPUS (Digabung ke Tambah Peserta) ---

async function bukaModalTambahPeserta() {
    const searchInput = document.getElementById('tambahPesertaSearch');
    document.getElementById('tambahPesertaKodeAkses').value = currentRekapData.jadwal.kode_akses;

    // Reset state
    tambahPesertaState = { available: [], selected: [] };

    // Reset UI
    document.getElementById('availablePesertaContainer').innerHTML = '<div class="list-group-item text-center text-muted">Gunakan filter di atas dan tekan "Cari".</div>';
    document.getElementById('selectedPesertaContainer').innerHTML = '';
    document.getElementById('searchAvailablePeserta').value = '';
    document.getElementById('searchSelectedPeserta').value = '';
    searchInput.value = '';

    // Reset Form Input
    document.getElementById('formTambahPesertaBulk').reset();

    modalTambahPeserta.show();

    await loadAllOpdList(); // Memastikan allOpdList terisi
    populateOpdCheckboxContainer('tambahPesertaFilterOpdContainer', allOpdList);

    // Tambahkan event listener untuk search input (Enter key)
    searchInput.onkeypress = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault(); // Mencegah form tersubmit otomatis
            cariEligiblePegawai();
        }
    };

    // Tambahkan listener untuk filter di list
    document.getElementById('searchAvailablePeserta').onkeyup = () => renderTambahPesertaView();
    document.getElementById('searchSelectedPeserta').onkeyup = () => renderTambahPesertaView();
}

async function cariEligiblePegawai() {
    const availableContainer = document.getElementById('availablePesertaContainer');
    const searchInput = document.getElementById('tambahPesertaSearch');
    const kodeAkses = document.getElementById('tambahPesertaKodeAkses').value;

    const filterText = searchInput.value.trim();
    const selectedOpds = getSelectedOpdFromCheckbox('tambahPesertaFilterOpdContainer');

    if (filterText.length === 0 && selectedOpds.length === 0) {
        Swal.fire('Filter Diperlukan', 'Silakan isi pencarian pegawai atau pilih minimal satu OPD terlebih dahulu.', 'warning');
        return;
    }

    availableContainer.innerHTML = '<div class="list-group-item text-center text-muted"><div class="spinner-border spinner-border-sm"></div> Mencari pegawai...</div>';

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/eligible-pegawai/${kodeAkses}`, {
            method: 'POST',
            body: JSON.stringify({
                search: filterText,
                opd_list: selectedOpds,
                include_all: false
            })
        });

        if (result.status) {
            // Filter out any pegawai that are already in the 'selected' list
            const selectedNips = new Set(tambahPesertaState.selected.map(p => p.nip));
            tambahPesertaState.available = result.data.filter(p => !selectedNips.has(p.nip));
            renderTambahPesertaView();
        } else {
            availableContainer.innerHTML = `<div class="list-group-item text-center text-danger">Gagal memuat: ${result.message}</div>`;
        }
    } catch (error) {
        availableContainer.innerHTML = `<div class="list-group-item text-center text-danger">Gagal terhubung ke server.</div>`;
    }
}

function renderTambahPesertaView() {
    const availableContainer = document.getElementById('availablePesertaContainer');
    const selectedContainer = document.getElementById('selectedPesertaContainer');
    const searchAvailableInput = document.getElementById('searchAvailablePeserta');
    const searchSelectedInput = document.getElementById('searchSelectedPeserta');

    const availableFilter = searchAvailableInput.value.toLowerCase();
    const selectedFilter = searchSelectedInput.value.toLowerCase();

    const renderList = (pegawaiList, filter, isSelectedList) => {
        return pegawaiList
            .filter(p =>
                p.nama_pegawai.toLowerCase().includes(filter) ||
                p.nip.toLowerCase().includes(filter) ||
                (p.jabatan && p.jabatan.toLowerCase().includes(filter)) ||
                (p.perangkat_daerah && p.perangkat_daerah.toLowerCase().includes(filter))
            )
            .map(p => {
                const action = isSelectedList ? 'deselect' : 'select';
                const btnClass = isSelectedList ? 'list-group-item-success' : '';
                const onClickAction = `movePegawai(${jsArg(p.nip)}, ${jsArg(action)})`;

                return `
                    <button type="button" class="list-group-item list-group-item-action py-2 px-2 ${btnClass}" onclick="${onClickAction}">
                        <strong class="d-block">${p.nama_pegawai}</strong>
                        <small class="text-muted d-block">NIP: ${p.nip}</small>
                        <small class="text-muted d-block">${p.jabatan || '-'}</small>
                        <small class="text-muted d-block fst-italic">${p.perangkat_daerah}</small>
                    </button>
                `;
            }).join('');
    };

    availableContainer.innerHTML = renderList(tambahPesertaState.available, availableFilter, false) || '<div class="list-group-item text-center text-muted small">Tidak ada pegawai tersedia.</div>';
    selectedContainer.innerHTML = renderList(tambahPesertaState.selected, selectedFilter, true) || '<div class="list-group-item text-center text-muted small">Belum ada pegawai dipilih.</div>';
}

function movePegawai(nip, action) {
    if (action === 'select') {
        const pegawaiToMove = tambahPesertaState.available.find(p => p.nip === nip);
        if (pegawaiToMove) {
            tambahPesertaState.available = tambahPesertaState.available.filter(p => p.nip !== nip);
            tambahPesertaState.selected.push(pegawaiToMove);
        }
    } else { // deselect
        const pegawaiToMove = tambahPesertaState.selected.find(p => p.nip === nip);
        if (pegawaiToMove) {
            tambahPesertaState.selected = tambahPesertaState.selected.filter(p => p.nip !== nip);
            tambahPesertaState.available.push(pegawaiToMove);
        }
    }
    // Sort both lists by name for consistency
    tambahPesertaState.available.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai));
    tambahPesertaState.selected.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai));
    renderTambahPesertaView();
}

function moveAllPegawai(action) {
    const searchAvailableInput = document.getElementById('searchAvailablePeserta');
    const availableFilter = searchAvailableInput.value.toLowerCase();

    if (action === 'select') {
        // Move only the currently filtered items
        const itemsToMove = tambahPesertaState.available.filter(p =>
            p.nama_pegawai.toLowerCase().includes(availableFilter) ||
            p.nip.toLowerCase().includes(availableFilter)
        );
        tambahPesertaState.selected.push(...itemsToMove);
        tambahPesertaState.available = tambahPesertaState.available.filter(p => !itemsToMove.includes(p));
    } else { // deselect
        // Deselect all, regardless of filter
        tambahPesertaState.available.push(...tambahPesertaState.selected);
        tambahPesertaState.selected = [];
    }
    tambahPesertaState.available.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai));
    tambahPesertaState.selected.sort((a, b) => a.nama_pegawai.localeCompare(b.nama_pegawai));
    renderTambahPesertaView();
}


async function submitTambahPesertaBulk(event) {
    if (event) event.preventDefault();

    const btn = document.getElementById('btnSimpanTambahPeserta');
    const kodeAkses = document.getElementById('tambahPesertaKodeAkses').value;

    if (tambahPesertaState.selected.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan pilih minimal satu pegawai.', 'warning');
        return;
    }

    const statusKehadiran = document.getElementById('bulkStatusKehadiran').value;
    const statusVerifikasi = document.getElementById('bulkStatusVerifikasi').value;
    const keterangan = document.getElementById('bulkKeterangan').value;
    const buktiInput = document.getElementById('bulkBuktiDukung');

    if (statusKehadiran !== 'Belum Absen' && !buktiInput.files[0]) {
        // Jika wajib upload bukti, uncomment logic dibawah ini, 
        // tapi sesuai instruksi admin bukti opsional kecuali kita enforce disini.
        // Kita biarkan opsional saja.
    }

    if (buktiInput.files.length > 0 && buktiInput.files[0].size > 1048576) {
        Swal.fire('File Terlalu Besar', 'Maksimal ukuran file bukti dukung adalah 1MB.', 'warning');
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';

    const nipsArray = tambahPesertaState.selected.map(p => p.nip);

    const formData = new FormData();
    formData.append('kode_akses', kodeAkses);
    formData.append('nips', JSON.stringify(nipsArray));
    formData.append('status_kehadiran', statusKehadiran);
    formData.append('status_verifikasi', statusVerifikasi);
    formData.append('keterangan', keterangan);

    if (buktiInput.files[0]) {
        formData.append('bukti_dukung', buktiInput.files[0]);
    }

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/bulk/${kodeAkses}`, {
            method: 'POST',
            body: formData
        });

        if (result.status) {
            modalTambahPeserta.hide();
            Swal.fire({
                icon: 'success',
                title: 'Berhasil!',
                text: result.message
            });

            // Refresh list OPD di filter utama
            try {
                const opdResult = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/opd-list/${kodeAkses}`);
                if (opdResult.status) {
                    populateOpdCheckboxContainer('rekapFilterOpdContainer', opdResult.data);
                }
            } catch (e) { console.error("Gagal refresh list OPD filter:", e); }

        } else {
            Swal.fire('Gagal', result.message, 'error');
        }
    } catch (error) {
        console.error('Error adding participant bulk:', error);
        Swal.fire('Gagal', 'Terjadi kesalahan saat menambahkan peserta massal.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-floppy"></i> Simpan Pilihan & Kehadiran';
    }
}

async function tampilkanModalRingkasan() {
    const modalBody = document.getElementById('rekapPerOpdContainerModal');
    modalBody.innerHTML = '<div class="text-center p-5"><div class="spinner-border text-danger"></div><p class="mt-2">Memuat ringkasan...</p></div>';
    modalRingkasan.show();

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/summary/${currentRekapData.jadwal.kode_akses}`);
        if (result.status) {
            renderRekapSummary(result.data, 'rekapPerOpdContainerModal');
        } else {
            modalBody.innerHTML = `<div class="alert alert-danger">Gagal memuat ringkasan: ${result.message}</div>`;
        }
    } catch (error) {
        console.error('Error fetching summary:', error);
        modalBody.innerHTML = `<div class="alert alert-danger">Terjadi kesalahan pada aplikasi: ${error.message}</div>`;
    }
}

async function refreshRekapSummary() {
    const kodeAkses = currentRekapData.jadwal.kode_akses;
    const modalBody = document.getElementById('rekapPerOpdContainerModal');
    const originalHtml = modalBody.innerHTML;
    modalBody.innerHTML = '<div class="text-center p-5"><div class="spinner-border text-danger"></div><p class="mt-2">Memuat ulang data...</p></div>';

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/summary/${kodeAkses}`);
        if (result.status) {
            renderRekapSummary(result.data, 'rekapPerOpdContainerModal');
            // Tidak perlu panggil terapkanFilterRekap() lagi, ini memperbaiki bug
        } else {
            Swal.fire('Gagal', 'Gagal refresh: ' + result.message, 'error');
            modalBody.innerHTML = originalHtml;
        }
    } catch (error) {
        console.error('Error refreshing summary:', error);
        modalBody.innerHTML = originalHtml;
    }
}

async function exportRekapToExcel() {
    // 1. Dapatkan nilai filter saat ini sesuai struktur DOM halaman rekap.
    const selectedOpds = getSelectedOpdFromCheckbox('rekapFilterOpdContainer');
    const statusKehadiranSelect = document.getElementById('rekapFilterStatus');
    const statusVerifikasiSelect = document.getElementById('rekapFilterVerifikasi');
    const searchInput = document.getElementById('rekapSearchInput').value;

    const statusKehadiran = statusKehadiranSelect && statusKehadiranSelect.value ? statusKehadiranSelect.value : 'semua';
    const statusVerifikasi = statusVerifikasiSelect && statusVerifikasiSelect.value ? statusVerifikasiSelect.value : 'semua';

    // 2. Validasi: Pastikan elemen filter status tersedia di DOM.
    if (!statusKehadiranSelect || !statusVerifikasiSelect) {
        Swal.fire('Filter Tidak Tersedia', 'Elemen filter "Status Kehadiran" atau "Status Verifikasi" tidak ditemukan.', 'warning');
        return;
    }

    const btnExport = document.getElementById('btnExportRekapToExcel');
    const originalBtnHtml = btnExport ? btnExport.innerHTML : null;
    if (btnExport) {
        btnExport.disabled = true;
        btnExport.innerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span> Mengunduh...';
    }

    // 3. Panggil API detail untuk mendapatkan data yang akan diexport
    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/details/${currentRekapData.jadwal.kode_akses}`, {
            method: 'POST',
            body: JSON.stringify({
                opd_list: selectedOpds,
                status_kehadiran: statusKehadiran,
                status_verifikasi: statusVerifikasi,
                search: searchInput,
                limit: 999999
            })
        });

        const rawData = result?.data?.data ? result.data.data : [];

        if (!result.status || rawData.length === 0) {
            Swal.fire('Informasi', 'Tidak ada data untuk diunduh berdasarkan filter yang dipilih.', 'info');
            return;
        }

        // 4. Siapkan data untuk di-export ke Excel
        const dataForExcel = rawData.map((p, index) => ({
            'No': index + 1,
            'Nama Pegawai': p.nama_pegawai,
            'NIP': p.nip,
            'Jabatan': p.jabatan || '-',
            'Perangkat Daerah': p.perangkat_daerah,
            'Status Kehadiran': p.status_kehadiran,
            'Waktu Absen': p.waktu_absen || '-',
            'Lokasi Absen': p.lokasi_absen || '-',
            'Status Verifikasi': p.status_verifikasi,
            'Keterangan Pegawai': p.keterangan || '-',
            'Keterangan Admin': p.keterangan_verifikasi || '-'
        }));

        // 5. Buat worksheet dan workbook
        const ws = XLSX.utils.json_to_sheet(dataForExcel);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Rekap Absensi");

        // 6. Buat nama file dinamis dan picu unduhan
        const judulKegiatan = currentRekapData.jadwal.judul.replace(/[^a-zA-Z0-9]/g, '_');
        const fileName = `Rekap_${judulKegiatan}.xlsx`;
        XLSX.writeFile(wb, fileName);

    } catch (error) {
        Swal.fire('Kesalahan', 'Terjadi kesalahan saat menyiapkan data untuk diunduh.', 'error');
    } finally {
        if (btnExport) {
            btnExport.disabled = false;
            btnExport.innerHTML = originalBtnHtml;
        }
    }
}

function togglePilihSemuaRekap() {
    const isChecked = document.getElementById('rekapPilihSemua').checked;
    document.querySelectorAll('.rekap-pilih-checkbox').forEach(checkbox => {
        checkbox.checked = isChecked;
    });
    updateTombolHapusMassal();
}

function updateTombolHapusMassal() {
    const checkedBoxes = document.querySelectorAll('.rekap-pilih-checkbox:checked');
    const btnHapus = document.getElementById('btnHapusTerpilih');
    const btnEdit = document.getElementById('btnEditTerpilih');
    const countEdit = document.getElementById('countEditTerpilih');

    if (checkedBoxes.length > 0) {
        if (btnHapus) {
            btnHapus.classList.remove('d-none');
            btnHapus.textContent = `Hapus ${checkedBoxes.length} Terpilih`;
        }
        if (btnEdit) {
            btnEdit.classList.remove('d-none');
            if (countEdit) countEdit.textContent = checkedBoxes.length;
        }
    } else {
        if (btnHapus) btnHapus.classList.add('d-none');
        if (btnEdit) btnEdit.classList.add('d-none');
    }
}

function bukaModalEditMasal() {
    const checkedBoxes = document.querySelectorAll('.rekap-pilih-checkbox:checked');
    if (checkedBoxes.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai terlebih dahulu.', 'warning');
        return;
    }

    const countText = document.getElementById('editBulkCountText');
    if (countText) countText.textContent = checkedBoxes.length;

    // Reset form fields
    document.getElementById('editBulkStatusKehadiran').value = 'Hadir';
    document.getElementById('editBulkStatusVerifikasi').value = 'Terverifikasi Oleh Admin';
    document.getElementById('editBulkKeterangan').value = '';
    document.getElementById('editBulkBuktiDukung').value = '';

    modalEditPesertaBulk.show();
}

async function submitEditPesertaBulk(event) {
    if (event) event.preventDefault();

    const isKeseluruhan = !document.getElementById('rekapKeseluruhanContainer').classList.contains('d-none');

    if (isKeseluruhan) {
        const checkedBoxes = document.querySelectorAll('.rekap-keseluruhan-pilih-checkbox:checked');
        const items = Array.from(checkedBoxes).map(cb => {
            const [nip, kodeAkses] = cb.value.split('|');
            return { nip, kodeAkses };
        });

        if (items.length === 0) {
            Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai.', 'warning');
            return;
        }

        const btn = document.getElementById('btnSimpanEditPesertaBulk');
        const statusKehadiran = document.getElementById('editBulkStatusKehadiran').value;
        const statusVerifikasi = document.getElementById('editBulkStatusVerifikasi').value;
        const keterangan = document.getElementById('editBulkKeterangan').value;
        const buktiInput = document.getElementById('editBulkBuktiDukung');

        if (buktiInput.files.length > 0 && buktiInput.files[0].size > 1048576) {
            Swal.fire('File Terlalu Besar', 'Maksimal ukuran file bukti dukung adalah 1MB.', 'warning');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';

        const grouped = {};
        items.forEach(item => {
            if (!grouped[item.kodeAkses]) grouped[item.kodeAkses] = [];
            grouped[item.kodeAkses].push(item.nip);
        });

        try {
            let success = true;
            let lastMsg = '';

            for (const kodeAkses in grouped) {
                const formData = new FormData();
                formData.append('kode_akses', kodeAkses);
                formData.append('nips', JSON.stringify(grouped[kodeAkses]));
                formData.append('status_kehadiran', statusKehadiran);
                formData.append('status_verifikasi', statusVerifikasi);
                formData.append('keterangan', keterangan || 'Diset massal oleh admin.');

                if (buktiInput.files[0]) {
                    formData.append('bukti_dukung', buktiInput.files[0]);
                }

                const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/bulk/${kodeAkses}`, {
                    method: 'POST',
                    body: formData
                });

                if (!result.status) {
                    success = false;
                    lastMsg = result.message;
                }
            }

            if (success) {
                modalEditPesertaBulk.hide();
                Swal.fire({
                    icon: 'success',
                    title: 'Berhasil!',
                    text: 'Perubahan status kehadiran massal berhasil disimpan.'
                });
                terapkanFilterRekapKeseluruhan(true);
            } else {
                Swal.fire('Gagal', lastMsg || 'Gagal menyimpan beberapa perubahan massal.', 'error');
                terapkanFilterRekapKeseluruhan(true);
            }
        } catch (error) {
            console.error('Error mass editing attendance:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan perubahan kehadiran massal.', 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-floppy"></i> Simpan Perubahan Massal';
        }
        return;
    }

    const checkedBoxes = document.querySelectorAll('.rekap-pilih-checkbox:checked');
    const nips = Array.from(checkedBoxes).map(cb => cb.value);

    if (nips.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai.', 'warning');
        return;
    }

    const kodeAkses = currentRekapData?.jadwal?.kode_akses;
    if (!kodeAkses) {
        Swal.fire('Gagal', 'Kode akses kegiatan tidak valid.', 'error');
        return;
    }

    const btn = document.getElementById('btnSimpanEditPesertaBulk');
    const statusKehadiran = document.getElementById('editBulkStatusKehadiran').value;
    const statusVerifikasi = document.getElementById('editBulkStatusVerifikasi').value;
    const keterangan = document.getElementById('editBulkKeterangan').value;
    const buktiInput = document.getElementById('editBulkBuktiDukung');

    if (buktiInput.files.length > 0 && buktiInput.files[0].size > 1048576) {
        Swal.fire('File Terlalu Besar', 'Maksimal ukuran file bukti dukung adalah 1MB.', 'warning');
        return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';

    const formData = new FormData();
    formData.append('kode_akses', kodeAkses);
    formData.append('nips', JSON.stringify(nips));
    formData.append('status_kehadiran', statusKehadiran);
    formData.append('status_verifikasi', statusVerifikasi);
    formData.append('keterangan', keterangan || 'Diset massal oleh admin.');

    if (buktiInput.files[0]) {
        formData.append('bukti_dukung', buktiInput.files[0]);
    }

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/bulk/${kodeAkses}`, {
            method: 'POST',
            body: formData
        });

        if (result.status) {
            modalEditPesertaBulk.hide();
            Swal.fire({
                icon: 'success',
                title: 'Berhasil!',
                text: result.message
            });

            terapkanFilterRekap();
            refreshRekapSummary();
        } else {
            Swal.fire('Gagal', result.message, 'error');
        }
    } catch (error) {
        console.error('Error mass editing attendance:', error);
        Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan perubahan kehadiran massal.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-floppy"></i> Simpan Perubahan Massal';
    }
}

async function hapusDataAbsensiMassal() {
    const checkedBoxes = document.querySelectorAll('.rekap-pilih-checkbox:checked');
    const nipsToDelete = Array.from(checkedBoxes).map(cb => cb.value);

    if (nipsToDelete.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai untuk dihapus.', 'warning');
        return;
    }

    const confirmation = await Swal.fire({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus <b>${nipsToDelete.length}</b> data absensi pegawai dari rekap ini. <br><br><strong class="text-danger">Aksi ini tidak dapat dibatalkan.</strong>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal'
    });

    if (confirmation.isConfirmed) {
        try {
            const payload = {
                kode_akses: currentRekapData.jadwal.kode_akses,
                nips: nipsToDelete
            };
            const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/bulk-delete`, {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                terapkanFilterRekap(); // Refresh the view
                refreshRekapSummary();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        } catch (error) {
            console.error("Gagal menghapus data absensi massal:", error);
            Swal.fire('Gagal', 'Terjadi kesalahan jaringan atau server saat menghapus data.', 'error');
        }
    }
}

/**
 * =================================================
 * FUNGSI-FUNGSI UNTUK HALAMAN MANAJEMEN PEGAWAI
 * =================================================
 */


async function populatePegawaiFilterOpd() {
    await loadAllOpdList(); // Memastikan daftar OPD sudah dimuat
    const select = document.getElementById('pegawaiFilterOpd');
    // Simpan value yang sedang dipilih jika ada
    const selectedValue = select.value;
    select.innerHTML = '<option value="">-- Semua OPD --</option>'; // Opsi untuk tidak memfilter by OPD
    allOpdList.forEach(opd => {
        const option = document.createElement('option');
        option.value = opd;
        option.textContent = opd;
        select.appendChild(option);
    });
    // Kembalikan value yang terpilih
    select.value = selectedValue;
}

async function loadPegawai(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const pt = document.getElementById("pegawaiPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("pegawaiPagination"); if (pb) pb.classList.add("d-none");
    const opd = document.getElementById('pegawaiFilterOpd').value;
    const installStatus = document.getElementById('pegawaiFilterInstall').value;
    const syncStatus = document.getElementById('pegawaiFilterSync').value;
    const search = document.getElementById('pegawaiSearchInput').value;
    const tbody = document.getElementById('pegawaiTableBody');
    setTableLoading(tbody, 11, 'Memuat data pegawai...');

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/pegawai?page=${paginasiState.page}&limit=${paginasiState.limit}&opd=${encodeURIComponent(opd === 'semua' ? '' : opd)}&install=${installStatus}&sync=${syncStatus}&search=${encodeURIComponent(search)}`);
        if (result.status) {
            currentPegawaiData = result.data.data;
            renderPegawaiTable(currentPegawaiData);
            renderPaginationControls('pegawaiPagination', result.data.pagination, 'pegawai');
        } else {
            tbody.innerHTML = `<tr><td colspan="11" class="text-center text-danger py-4">Gagal memuat data: ${result.message}</td></tr>`;
        }
    } catch (error) {
        console.error('Error loading pegawai:', error);
        tbody.innerHTML = `<tr><td colspan="11" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
    }
}

function formatIndonesianDateTime(dateTimeString) {
    if (!dateTimeString) {
        return '-';
    }
    try {
        const date = new Date(dateTimeString);
        return date.toLocaleString('id-ID', {
            day: '2-digit',
            month: 'long',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }).replace(/\./g, ':');
    } catch (e) {
        return dateTimeString;
    }
}

function renderPegawaiTable(pegawaiList) {
    const tbody = document.getElementById('pegawaiTableBody');
    if (pegawaiList.length === 0) {
        tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted py-4">Tidak ada data pegawai yang ditemukan.</td></tr>';
        return;
    }

    tbody.innerHTML = pegawaiList.map((p, i) => {

        let syncStatusHtml = '';
        if (p.kv_sync_status == 1) {
            syncStatusHtml = `
                <div class="d-flex flex-column align-items-center gap-1">
                    <span class="badge bg-danger"><i class="bi bi-check-circle-fill"></i> Sinkron</span>
                    <button class="btn btn-sm btn-outline-info mt-1" onclick="syncPegawaiKv(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)})" title="Sinkron Ulang Cache"><i class="bi bi-arrow-repeat"></i> Sinkron Ulang</button>
                </div>
            `;
        } else {
            syncStatusHtml = `
                <div class="d-flex flex-column align-items-center gap-1">
                    <span class="badge bg-warning text-dark"><i class="bi bi-exclamation-triangle-fill"></i> Belum Sinkron</span>
                    <button class="btn btn-sm btn-outline-danger mt-1" onclick="syncPegawaiKv(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)})" title="Sinkronkan Cache"><i class="bi bi-arrow-repeat"></i> Sinkronkan</button>
                </div>
            `;
        }

        const roleBadge = p.role === 'Admin'
            ? `<span class="badge bg-danger">${p.role}</span>`
            : `<span class="badge bg-secondary">${p.role}</span>`;

        return `
            <tr>
                <td class="text-center">${(paginasiState.page - 1) * paginasiState.limit + i + 1}</td>
                <td>${p.nama_pegawai}</td>
                <td>${p.nip}</td>
                <td>${p.perangkat_daerah}</td>
                <td>${p.jabatan || '-'}</td>
                <td><span class="badge ${p.jenis_asn === 'PNS' ? 'bg-danger' : 'bg-danger'}">${p.jenis_asn}</span></td>
                <td>${roleBadge}</td>
                <td class="text-center">${syncStatusHtml}</td>
                <td class="text-center">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-outline-warning" onclick='bukaModalEditPegawai(${jsObj(p)})' title="Edit Pegawai"><i class="bi bi-pencil-fill"></i></button>
                        <button class="btn btn-outline-danger" onclick="hapusPegawai(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)})" title="Hapus Pegawai"><i class="bi bi-trash-fill"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

async function syncPegawaiKv(nip, nama) {
    await confirmAndExecute({
        title: 'Sinkronkan Ulang Cache?',
        html: `Anda akan memicu sinkronisasi ulang cache untuk pegawai:<br><b>${nama}</b> (NIP: ${nip}).<br><br>Ini akan memperbarui data di cache.`,
        icon: 'info',
        confirmButtonColor: '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Sinkronkan!',
        cancelButtonText: 'Batal',
        loadingTitle: 'Memulai sinkronisasi...',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/pegawai/sync-kv/${nip}`, { method: 'POST' }),
        onSuccess: (res) => {
            if (res.status) {
                showAdminToast(res.message);
                loadPegawai();
            } else {
                Swal.fire('Gagal', res.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error syncing pegawai KV:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat sinkronisasi pegawai ke KV.', 'error');
        }
    });
}

async function syncJadwalKv(kodeAkses, judul) {
    await confirmAndExecute({
        title: 'Sinkronkan Ulang Cache?',
        html: `Anda akan memicu sinkronisasi ulang cache untuk jadwal:<br><b>${judul}</b> (Kode: ${kodeAkses}).<br><br>Ini akan memperbarui data di cache.`,
        icon: 'info',
        confirmButtonColor: '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Sinkronkan!',
        cancelButtonText: 'Batal',
        loadingTitle: 'Memulai sinkronisasi...',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/jadwal/sync-kv/${kodeAkses}`, { method: 'POST' }),
        onSuccess: (res) => {
            if (res.status) {
                showAdminToast(res.message);
                loadJadwalKegiatan();
            } else {
                Swal.fire('Gagal', res.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error syncing single jadwal KV:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat sinkronisasi jadwal ke KV.', 'error');
        }
    });
}

async function loadAllOpdList() {
    if (allOpdList.length > 0) return; // Already loaded
    try {
        // Gunakan endpoint admin yang benar, yang mengembalikan array of objects
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/opd`);
        if (result.status) {
            // Ubah array of objects menjadi array of strings (nama OPD) dan urutkan
            allOpdList = result.data.map(opd => opd.nama_opd).sort();
        } else {
            allOpdList = []; // Pastikan array kosong jika gagal
            console.error('Gagal memuat daftar OPD global.');
        }
    } catch (error) {
        allOpdList = []; // Pastikan array kosong jika gagal
        console.error('Error loading global OPD list:', error);
    }
}

function populateOpdCheckboxContainer(containerId, opdArray) {
    const select = document.getElementById(containerId);
    if (!select) return;

    let selectedValues = ['semua'];
    if (select.tomselect) {
        const val = select.tomselect.getValue();
        if (Array.isArray(val) && val.length > 0) selectedValues = val;
        else if (typeof val === 'string' && val) selectedValues = [val];

        select.tomselect.clear();
        select.tomselect.clearOptions();
        select.tomselect.addOption({ value: 'semua', text: '-- Semua OPD --' });
        opdArray.forEach(opd => {
            select.tomselect.addOption({ value: opd, text: opd });
        });
        select.tomselect.setValue(selectedValues, true);
        return;
    }

    let html = '<option value="semua">-- Semua OPD --</option>';
    html += opdArray.map(opd => {
        return `<option value="${opd}">${opd}</option>`;
    }).join('');

    select.innerHTML = html;

    // Initialize TomSelect with remove_button plugin for multi-select support
    new TomSelect(select, {
        plugins: ['remove_button'],
        create: false,
        sortField: {
            field: "text",
            direction: "asc"
        },
        maxOptions: null
    });

    if (select.tomselect) {
        select.tomselect.setValue(['semua'], true);
    }
}

function getSelectedOpdFromCheckbox(containerId) {
    const select = document.getElementById(containerId);
    if (!select) return 'semua';
    if (select.tomselect) {
        const val = select.tomselect.getValue();
        if (Array.isArray(val)) {
            if (val.length === 0 || val.includes('semua')) return 'semua';
            return val;
        }
        return (val && val !== 'semua') ? val : 'semua';
    }
    if (select.multiple) {
        const selectedOptions = Array.from(select.selectedOptions).map(opt => opt.value);
        if (selectedOptions.length === 0 || selectedOptions.includes('semua')) return 'semua';
        return selectedOptions;
    }
    return select.value || 'semua';
}

function populateOpdDropdown(selectId, selectedValue = '') {
    const select = document.getElementById(selectId);
    select.innerHTML = '<option value="">-- Pilih Perangkat Daerah --</option>'; // Default option
    allOpdList.forEach(opd => {
        const option = document.createElement('option');
        option.value = opd;
        option.textContent = opd;
        if (opd === selectedValue) {
            option.selected = true;
        }
        select.appendChild(option);
    });
}

async function bukaModalTambahPegawai() {
    currentPegawaiMode = 'add';
    document.getElementById('formPegawai').reset();
    document.getElementById('pegawaiNip').readOnly = false;
    document.getElementById('pegawaiNikLabel').innerText = 'NIK';

    // Role management
    const superAdmin = isSuperAdmin();
    document.getElementById('roleAsn').checked = true;
    document.getElementById('roleAdmin').checked = false;
    document.getElementById('roleSuperAdmin').checked = false;
    document.getElementById('roleAdmin').disabled = !superAdmin;
    document.getElementById('roleSuperAdmin').disabled = !superAdmin;

    const header = document.getElementById('modalPegawaiHeader');
    const title = document.getElementById('modalPegawaiTitle');
    const button = document.getElementById('btnSimpanPegawai');

    header.className = 'modal-header bg-danger text-white border-0';
    title.innerHTML = '<i class="bi bi-person-plus-fill"></i> Tambah Pegawai Baru';
    button.className = 'btn btn-danger w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-plus-circle"></i> Tambah Pegawai';

    await loadAllOpdList();
    populateOpdDropdown('pegawaiOpd');
    modalPegawai.show();
}

async function bukaModalEditPegawai(pegawai) {
    currentPegawaiMode = 'edit';
    document.getElementById('formPegawai').reset();
    document.getElementById('pegawaiNip').readOnly = true;

    const header = document.getElementById('modalPegawaiHeader');
    const title = document.getElementById('modalPegawaiTitle');
    const button = document.getElementById('btnSimpanPegawai');

    header.className = 'modal-header bg-warning text-dark border-0';
    title.innerHTML = '<i class="bi bi-pencil-square"></i> Edit Data Pegawai';
    button.className = 'btn btn-warning w-100 fw-bold py-2';
    button.innerHTML = '<i class="bi bi-floppy"></i> Simpan Perubahan';

    document.getElementById('pegawaiNipLama').value = pegawai.nip;
    document.getElementById('pegawaiNip').value = pegawai.nip;
    document.getElementById('pegawaiNama').value = pegawai.nama_pegawai;
    document.getElementById('pegawaiNik').value = '';
    document.getElementById('pegawaiNikLabel').innerText = 'NIK (kosongkan jika data tetap)';
    document.getElementById('pegawaiJabatan').value = pegawai.jabatan || '';
    document.getElementById('pegawaiJenisAsn').value = pegawai.jenis_asn;

    // Role management
    const superAdmin = isSuperAdmin();
    document.getElementById('roleAdmin').disabled = !superAdmin;
    document.getElementById('roleSuperAdmin').disabled = !superAdmin;

    document.getElementById('roleAsn').checked = true; // Always checked
    document.getElementById('roleAdmin').checked = false;
    document.getElementById('roleSuperAdmin').checked = false;

    if (pegawai.role) {
        const roles = pegawai.role.split(',').map(r => r.trim().toLowerCase());
        if (roles.includes('admin')) document.getElementById('roleAdmin').checked = true;
        if (roles.includes('super admin')) document.getElementById('roleSuperAdmin').checked = true;
    }

    await loadAllOpdList();
    populateOpdDropdown('pegawaiOpd', pegawai.perangkat_daerah);

    modalPegawai.show();
}

async function submitPegawai(event) {
    event.preventDefault();
    const btn = document.getElementById('btnSimpanPegawai');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Menyimpan...';

    const payload = {
        nip: document.getElementById('pegawaiNip').value,
        nama_pegawai: document.getElementById('pegawaiNama').value,
        nik: document.getElementById('pegawaiNik').value,
        perangkat_daerah: document.getElementById('pegawaiOpd').value,
        jabatan: document.getElementById('pegawaiJabatan').value,
        jenis_asn: document.getElementById('pegawaiJenisAsn').value,
        role: Array.from(document.querySelectorAll('.role-checkbox:checked')).map(cb => cb.value)
    };

    let url = `${API_BASE_URL}/admin/pegawai`;
    let method = 'POST';

    if (currentPegawaiMode === 'edit') {
        const nipLama = document.getElementById('pegawaiNipLama').value;
        url = `${API_BASE_URL}/admin/pegawai/${nipLama}`;
        method = 'PUT';
    }

    try {
        const result = await fetchWithAuth(url, { method: method, body: JSON.stringify(payload) });
        if (result.status) {
            if (modalPegawai) {
                modalPegawai.hide();
            } else {
                const modalEl = document.getElementById('modalPegawai');
                const instance = bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
                instance.hide();
            }
            Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 2500, icon: 'success', title: result.message });
            loadPegawai();
        } else {
            Swal.fire('Gagal', result.message, 'error');
        }
    } catch (error) {
        console.error('Error submitting pegawai:', error);
        Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan data pegawai.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = (currentPegawaiMode === 'add') ? '<i class="bi bi-plus-circle"></i> Tambah Pegawai' : '<i class="bi bi-floppy"></i> Simpan Perubahan';
    }
}

async function hapusPegawai(nip, nama) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus pegawai:<br><b>${nama}</b> (NIP: ${nip}).<br>Aksi ini tidak dapat dibatalkan!`,
        icon: 'warning',
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/pegawai/${nip}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                loadPegawai();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting pegawai:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus data pegawai.', 'error');
        }
    });
}

// =========================================================================
// FITUR REKAP KESELURUHAN
// =========================================================================

let currentRekapKeseluruhanData = [];

function initRekapKeseluruhanUI() {
    // Inisialisasi Flatpickr    
    flatpickr("#rekapKeseluruhanStartDate", {
        locale: "id",
        dateFormat: "Y-m-d",
        defaultDate: new Date()
    });

    flatpickr("#rekapKeseluruhanEndDate", {
        locale: "id",
        dateFormat: "Y-m-d",
        defaultDate: new Date()
    });
}

async function bukaHalamanRekapKeseluruhan() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    document.getElementById('rekapKeseluruhanContainer').classList.remove('d-none');

    initRekapKeseluruhanUI();

    // Load OPD list if not already
    if (allOpdList.length === 0) {
        await loadAllOpdList();
    }

    populateOpdCheckboxContainer('rekapKeseluruhanFilterOpdContainer', allOpdList);

    // Reset checkbox massal & tombol hapus massal
    const selectAll = document.getElementById('rekapKeseluruhanPilihSemua');
    if (selectAll) selectAll.checked = false;
    const btnHapus = document.getElementById('btnHapusTerpilihKeseluruhan');
    if (btnHapus) btnHapus.classList.add('d-none');
    const btnEdit = document.getElementById('btnEditTerpilihKeseluruhan');
    if (btnEdit) btnEdit.classList.add('d-none');

    // Reset state
    document.getElementById('rekapKeseluruhanTableBody').innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><i class="bi bi-funnel h3"></i><br>Pilih filter di atas dan tekan "Tampilkan Data" untuk menampilkan rekap.</td></tr>';

    resetRekapKeseluruhanFilters();
}

function resetRekapKeseluruhanFilters() {
    const opdSelect = document.getElementById('rekapKeseluruhanFilterOpdContainer');
    if (opdSelect && opdSelect.tomselect) opdSelect.tomselect.setValue(['semua']);
    document.getElementById('rekapKeseluruhanSearchInput').value = '';
    document.getElementById('rekapKeseluruhanFilterStatus').value = 'semua';
    document.getElementById('rekapKeseluruhanFilterVerifikasi').value = 'semua';
}

function togglePilihSemuaRekapKeseluruhan() {
    const isChecked = document.getElementById('rekapKeseluruhanPilihSemua').checked;
    document.querySelectorAll('.rekap-keseluruhan-pilih-checkbox').forEach(checkbox => {
        checkbox.checked = isChecked;
    });
    updateTombolHapusMassalKeseluruhan();
}

function updateTombolHapusMassalKeseluruhan() {
    const checkedBoxes = document.querySelectorAll('.rekap-keseluruhan-pilih-checkbox:checked');
    const btnHapus = document.getElementById('btnHapusTerpilihKeseluruhan');
    const btnEdit = document.getElementById('btnEditTerpilihKeseluruhan');
    const countEdit = document.getElementById('countEditTerpilihKeseluruhan');

    if (checkedBoxes.length > 0) {
        if (btnHapus) {
            btnHapus.classList.remove('d-none');
            btnHapus.textContent = `Hapus ${checkedBoxes.length} Terpilih`;
        }
        if (btnEdit) {
            btnEdit.classList.remove('d-none');
            if (countEdit) countEdit.textContent = checkedBoxes.length;
        }
    } else {
        if (btnHapus) btnHapus.classList.add('d-none');
        if (btnEdit) btnEdit.classList.add('d-none');
    }
}

function bukaModalEditMasalKeseluruhan() {
    const checkedBoxes = document.querySelectorAll('.rekap-keseluruhan-pilih-checkbox:checked');
    if (checkedBoxes.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai terlebih dahulu.', 'warning');
        return;
    }

    const countText = document.getElementById('editBulkCountText');
    if (countText) countText.textContent = checkedBoxes.length;

    // Reset form fields
    document.getElementById('editBulkStatusKehadiran').value = 'Hadir';
    document.getElementById('editBulkStatusVerifikasi').value = 'Terverifikasi Oleh Admin';
    document.getElementById('editBulkKeterangan').value = '';
    document.getElementById('editBulkBuktiDukung').value = '';

    modalEditPesertaBulk.show();
}

async function hapusDataAbsensiMassalKeseluruhan() {
    const checkedBoxes = document.querySelectorAll('.rekap-keseluruhan-pilih-checkbox:checked');
    if (checkedBoxes.length === 0) {
        Swal.fire('Tidak Ada yang Dipilih', 'Silakan centang minimal satu pegawai untuk dihapus.', 'warning');
        return;
    }

    const items = Array.from(checkedBoxes).map(cb => {
        const [nip, kodeAkses] = cb.value.split('|');
        return { nip, kodeAkses };
    });

    const confirmation = await Swal.fire({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus <b>${items.length}</b> data absensi pegawai dari rekap ini. <br><br><strong class="text-danger">Aksi ini tidak dapat dibatalkan.</strong>`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal'
    });

    if (confirmation.isConfirmed) {
        const grouped = {};
        items.forEach(item => {
            if (!grouped[item.kodeAkses]) grouped[item.kodeAkses] = [];
            grouped[item.kodeAkses].push(item.nip);
        });

        showAdminLoading(true, 'Menghapus data absensi...');
        try {
            let success = true;
            let lastMsg = '';
            for (const kodeAkses in grouped) {
                const payload = {
                    kode_akses: kodeAkses,
                    nips: grouped[kodeAkses]
                };
                const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/bulk-delete`, {
                    method: 'POST',
                    body: JSON.stringify(payload)
                });
                if (!result.status) {
                    success = false;
                    lastMsg = result.message;
                }
            }
            showAdminLoading(false);
            if (success) {
                Swal.fire('Terhapus!', 'Data absensi terpilih berhasil dihapus.', 'success');
                terapkanFilterRekapKeseluruhan(true);
            } else {
                Swal.fire('Gagal Sebagian/Seluruhnya', lastMsg || 'Gagal menghapus beberapa data.', 'error');
                terapkanFilterRekapKeseluruhan(true);
            }
        } catch (error) {
            showAdminLoading(false);
            console.error("Gagal menghapus data absensi massal keseluruhan:", error);
            Swal.fire('Gagal', 'Terjadi kesalahan jaringan atau server saat menghapus data.', 'error');
        }
    }
}

async function terapkanFilterRekapKeseluruhan(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const pt = document.getElementById("rekapKeseluruhanPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("rekapKeseluruhanPagination"); if (pb) pb.classList.add("d-none");
    const startDate = document.getElementById('rekapKeseluruhanStartDate').value;
    const endDate = document.getElementById('rekapKeseluruhanEndDate').value;

    if (!startDate || !endDate) {
        Swal.fire('Input Tidak Lengkap', 'Pilih Tanggal Mulai dan Tanggal Selesai terlebih dahulu.', 'warning');
        return;
    }

    const selectedOpds = getSelectedOpdFromCheckbox('rekapKeseluruhanFilterOpdContainer');
    const statusKehadiran = document.getElementById('rekapKeseluruhanFilterStatus').value;
    const statusVerifikasi = document.getElementById('rekapKeseluruhanFilterVerifikasi').value;
    const searchInput = document.getElementById('rekapKeseluruhanSearchInput').value;

    const tbody = document.getElementById('rekapKeseluruhanTableBody');
    const tableView = document.getElementById('rekapKeseluruhanTableView');


    tableView.classList.remove('d-none');
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><div class="spinner-border spinner-border-sm"></div> Memuat data keseluruhan...</td></tr>';



    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/keseluruhan`, {
            method: 'POST',
            body: JSON.stringify({ start_date: startDate, end_date: endDate, opd_list: selectedOpds, status_kehadiran: statusKehadiran, status_verifikasi: statusVerifikasi, search: searchInput, page: paginasiState.page, limit: paginasiState.limit })
        });

        if (result.status) {
            currentRekapKeseluruhanData = result.data.data;
            lastKeseluruhanPagination = result.data.pagination;
            renderPaginationControls('rekapKeseluruhanPagination', result.data.pagination, 'rekapKeseluruhan');
            renderRekapKeseluruhanTable(currentRekapKeseluruhanData, result.data.pagination);

            if (result.data.length > 0) {

            }
        } else {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Gagal memuat data: ${result.message}</td></tr>`;
        }
    } catch (error) {
        console.error('Error fetching rekap keseluruhan:', error);
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
    }
}

function renderRekapKeseluruhanTable(data, pagination = null) {
    const tbody = document.getElementById('rekapKeseluruhanTableBody');
    const tableView = document.getElementById('rekapKeseluruhanTableView');
    tableView.classList.remove('d-none');

    // Injeksi Banner Warning
    let warningContainer = document.getElementById('keseluruhan-warning-container');
    if (!warningContainer) {
        warningContainer = document.createElement('div');
        warningContainer.id = 'keseluruhan-warning-container';
        tableView.parentNode.insertBefore(warningContainer, tableView);
    }

    const pendingCount = (pagination && typeof pagination.pending_verifikasi_count === 'number')
        ? pagination.pending_verifikasi_count
        : data.filter(p => p.status_verifikasi === 'Menunggu Verifikasi Admin').length;

    if (pendingCount > 0) {
        warningContainer.innerHTML = `<div class="alert alert-warning shadow-sm border-warning mb-3"><i class="bi bi-exclamation-triangle-fill me-2"></i>Terdapat <strong>${pendingCount}</strong> absensi yang <strong>Menunggu Verifikasi Admin</strong> pada data hasil filter di bawah ini. Harap segera periksa.</div>`;
    } else {
        warningContainer.innerHTML = '';
    }

    const checkAllHeader = document.getElementById('rekapKeseluruhanPilihSemua').parentElement;
    document.getElementById('rekapKeseluruhanPilihSemua').checked = false;
    document.getElementById('btnHapusTerpilihKeseluruhan')?.classList.add('d-none');
    document.getElementById('btnEditTerpilihKeseluruhan')?.classList.add('d-none');

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada data yang cocok dengan filter.</td></tr>';
        checkAllHeader.classList.add('d-none');
        return;
    }

    checkAllHeader.classList.remove('d-none');

    tbody.innerHTML = data.map((p, i) => {
        const bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        const parts = p.tanggal.split('-');
        const tanggalM = `${parts[2]} ${bln[parseInt(parts[1]) - 1]} ${parts[0]}`;

        const kegiatanInfo = `
            <strong class="d-block text-danger">${p.judul_kegiatan}</strong>
            <small class="text-muted"><i class="bi bi-upc-scan"></i> ${p.kode_akses}</small>
            <small class="d-block text-muted"><i class="bi bi-calendar"></i> ${tanggalM} (${p.jam_mulai} - ${p.jam_selesai})</small>
        `;

        const pegawaiInfo = `
            <strong class="d-block">${p.nama_pegawai}</strong>
            <small class="text-muted">NIP: ${p.nip}</small>
            <small class="d-block text-muted">Jabatan: <span class="fw-medium">${p.jabatan}</span></small>
            <small class="d-block text-muted">OPD: <span class="fw-medium">${p.perangkat_daerah}</span></small>
        `;

        const waktu = new Date(p.waktu_absen).toLocaleString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        let kehadiranBadge = '';
        const statusHadir = p.status_kehadiran || 'Hadir';

        switch (statusHadir) {
            case 'Hadir': kehadiranBadge = `<span class="badge bg-danger">Hadir</span>`; break;
            case 'Hadir Terlambat': kehadiranBadge = `<span class="badge bg-warning text-dark">Hadir Terlambat</span>`; break;
            case 'Hadir Diluar Lokasi': kehadiranBadge = `<span class="badge bg-info text-dark">Hadir Diluar Lokasi</span>`; break;
            case 'Hadir Terlambat Diluar Lokasi': kehadiranBadge = `<span class="badge bg-danger">Terlambat &amp; Diluar Lokasi</span>`; break;
            case 'Dinas Dalam Daerah': kehadiranBadge = `<span class="badge bg-primary">Dinas Dalam Daerah</span>`; break;
            case 'Dinas Luar Daerah': kehadiranBadge = `<span class="badge bg-primary">Dinas Luar Daerah</span>`; break;
            case 'Tugas Belajar': kehadiranBadge = `<span class="badge bg-info text-dark">Tugas Belajar</span>`; break;
            default: kehadiranBadge = `<span class="badge bg-secondary">${statusHadir}</span>`;
        }

        const detailAbsensiInfo = `
            <strong class="d-block">${waktu} WIB</strong>
            <div class="mt-1">${kehadiranBadge}</div>
            <small class="text-muted d-block mt-1" title="Alamat Absen">${p.lokasi_absen || 'Lokasi tidak tercatat'}</small>
        `;

        let verifikasiBadge = '';
        const statusVerif = p.status_verifikasi || 'ALPA';

        switch (statusVerif) {
            case 'Terverifikasi Oleh Admin': verifikasiBadge = `<span class="badge bg-danger">Disahkan Admin</span>`; break;
            case 'Terverifikasi Sistem':
            case 'Terverifikasi Oleh Sistem': verifikasiBadge = `<span class="badge bg-danger">Terverifikasi Sistem</span>`; break;
            case 'Ditolak Oleh Admin': verifikasiBadge = `<span class="badge bg-danger">Ditolak Admin</span>`; break;
            case 'Menunggu Verifikasi Admin':
            case 'Menunggu Verifikasi': verifikasiBadge = `<span class="badge bg-warning text-dark border border-warning"><i class="bi bi-hourglass-split"></i> Menunggu Verifikasi</span>`; break;
            case 'ALPA':
            default:
                verifikasiBadge = `<span class="badge bg-secondary">Alpa</span>`;
                break;
        }

        let fotoLink = '';
        if (p.nama_file_foto && p.nama_file_foto !== 'MANUAL_INPUT.jpg') {
            const isDrive = p.nama_file_foto.startsWith('http://') || p.nama_file_foto.startsWith('https://');
            const urlFoto = isDrive ? p.nama_file_foto : `${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}`;
            const icon = isDrive ? '<i class="bi bi-google"></i> Link Drive' : '<i class="bi bi-camera-fill"></i> Lihat Foto';
            fotoLink = `<a href="${urlFoto}" target="_blank" class="d-block small text-decoration-none mt-1">${icon}</a>`;
        }

        let keteranganHtml = '';
        if (p.keterangan && p.keterangan !== '-') {
            keteranganHtml += `<div class="mt-1"><span class="badge bg-info text-dark" style="font-size:10px;">Pegawai:</span> <span class="small text-dark fst-italic">"${p.keterangan}"</span></div>`;
        }
        if (p.keterangan_verifikasi && p.keterangan_verifikasi !== '-') {
            keteranganHtml += `<div class="mt-1"><span class="badge bg-warning text-dark" style="font-size:10px;">Admin:</span> <span class="small text-dark fst-italic">"${p.keterangan_verifikasi}"</span></div>`;
        }
        const statusKeteranganInfo = `${verifikasiBadge}${fotoLink}${keteranganHtml}`;

        return `<tr>
            <td class="text-center align-middle"><input class="form-check-input rekap-keseluruhan-pilih-checkbox" type="checkbox" value="${p.nip}|${p.kode_akses}" onchange="updateTombolHapusMassalKeseluruhan()"></td>
            <td class="text-center align-middle">${(paginasiState.page - 1) * paginasiState.limit + i + 1}</td>
            <td class="align-middle">${kegiatanInfo}</td>
            <td class="align-middle">${pegawaiInfo}</td>
            <td class="align-middle">${detailAbsensiInfo}</td>
            <td class="align-middle">${statusKeteranganInfo}</td>
            <td class="text-center align-middle">
                <!-- Gunakan sistem modal verifikasi yang sudah ada, tapi inject currentRekapData sementara -->
                <button class="btn btn-sm btn-outline-danger" onclick='bukaModalVerifikasiKeseluruhan(${jsObj(p)})' title="Edit Status">
                    <i class="bi bi-pencil-square"></i>
                </button>
                <button class="btn btn-sm btn-outline-danger ms-1" onclick="hapusDataAbsensiKeseluruhan(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)}, ${jsArg(p.kode_akses)})" title="Hapus Data">
                    <i class="bi bi-trash"></i>
                </button>
            </td>
        </tr>`;
    }).join('');
}

async function hapusDataAbsensiKeseluruhan(nip, nama, kodeAkses) {
    await confirmAndExecute({
        title: 'Anda Yakin?',
        html: `Anda akan menghapus <b>${nama}</b> (NIP: ${nip}) dari rekap kegiatan ini. <br><br><strong class="text-danger">Aksi ini tidak dapat dibatalkan dan akan menghilangkan data kehadiran/ketidakhadiran pegawai ini dari rekap.</strong>`,
        icon: 'warning',
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/rekap/entry/${kodeAkses}/${nip}`, { method: 'DELETE' }),
        onSuccess: (result) => {
            if (result.status) {
                Swal.fire('Terhapus!', result.message, 'success');
                terapkanFilterRekapKeseluruhan();
            } else {
                Swal.fire('Gagal', result.message, 'error');
            }
        },
        onError: (error) => {
            console.error('Error deleting absensi data keseluruhan:', error);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus data absensi.', 'error');
        }
    });
}

async function bukaModalVerifikasiKeseluruhan(pegawai) {
    // Inject kode_akses jadwal spesifik pegawai ini agar selalu akurat
    if (!currentRekapData) {
        currentRekapData = { jadwal: { kode_akses: pegawai.kode_akses }, filtered_pegawai: [] };
    } else {
        currentRekapData.jadwal = { kode_akses: pegawai.kode_akses };
    }
    await bukaModalVerifikasi(pegawai);
}

function exportRekapKeseluruhanToExcel() {
    if (currentRekapKeseluruhanData.length === 0) {
        Swal.fire('Data Kosong', 'Tidak ada data untuk diekspor.', 'warning');
        return;
    }

    const dataToExport = currentRekapKeseluruhanData.map((p, index) => {
        let absensiInfo = 'Belum Absen';
        if (p.waktu_absen) {
            absensiInfo = new Date(p.waktu_absen).toLocaleString('id-ID');
        }

        return {
            'No': index + 1,
            'Kode Kegiatan': p.kode_akses,
            'Nama Kegiatan': p.judul_kegiatan,
            'Tanggal Kegiatan': p.tanggal,
            'Nama Pegawai': p.nama_pegawai,
            'NIP': p.nip,
            'Jabatan': p.jabatan || '-',
            'Perangkat Daerah (OPD)': p.perangkat_daerah,
            'Waktu Absen': absensiInfo,
            'Status Kehadiran': p.status_kehadiran || '-',
            'Status Verifikasi': p.status_verifikasi || 'ALPA',
            'Keterangan Pegawai': p.keterangan || '-',
            'Keterangan Admin': p.keterangan_verifikasi || '-',
            'Lokasi Absen': p.lokasi_absen || '-',
            'Link Foto': (p.nama_file_foto && p.nama_file_foto !== 'MANUAL_INPUT.jpg') ?
                (p.nama_file_foto.startsWith('http') ? p.nama_file_foto : `${ORIGIN_SERVER_URL}/uploads/foto_absensi/${p.nama_file_foto}`) : '-'
        };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rekap Keseluruhan");

    // Atur lebar kolom agar rapi
    worksheet['!cols'] = [
        { wch: 5 },  // No
        { wch: 15 }, // Kode
        { wch: 40 }, // Kegiatan
        { wch: 15 }, // Tanggal
        { wch: 35 }, // Nama Pegawai
        { wch: 20 }, // NIP
        { wch: 35 }, // Jabatan
        { wch: 40 }, // OPD
        { wch: 20 }, // Waktu Absen
        { wch: 25 }, // Status Kehadiran
        { wch: 25 }, // Status Verifikasi
        { wch: 40 }, // Keterangan
        { wch: 40 }, // Lokasi
        { wch: 60 }  // Link Foto
    ];

    const fileName = `Rekap_Keseluruhan_Absensi_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
}

// =========================================================================
// FITUR STATISTIK KEHADIRAN
// =========================================================================

let currentStatistikData = [];

function initStatistikUI() {
    // Inisialisasi Flatpickr    
    flatpickr("#statistikStartDate", {
        locale: "id",
        dateFormat: "Y-m-d",
        defaultDate: new Date()
    });

    flatpickr("#statistikEndDate", {
        locale: "id",
        dateFormat: "Y-m-d",
        defaultDate: new Date()
    });
}

async function bukaHalamanStatistikKehadiran() {
    resetPaginasi();
    sembunyikanSemuaContainer();
    document.getElementById('statistikKehadiranContainer').classList.remove('d-none');

    initStatistikUI();

    // Load OPD list if not already
    if (allOpdList.length === 0) {
        await loadAllOpdList();
    }

    populateOpdCheckboxContainer('statistikFilterOpdContainer', allOpdList);

    // Reset state
    document.getElementById('statistikTableBody').innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4"><i class="bi bi-funnel h3"></i><br>Pilih filter di atas dan tekan "Tampilkan Statistik" untuk menampilkan data.</td></tr>';

    resetStatistikFilters();
}

function resetStatistikFilters() {
    const opdSelect = document.getElementById('statistikFilterOpdContainer');
    if (opdSelect && opdSelect.tomselect) opdSelect.tomselect.setValue(['semua']);
    document.getElementById('statAlpaKes').checked = true;
}

async function terapkanFilterStatistik(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const pt = document.getElementById("statistikPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("statistikPagination"); if (pb) pb.classList.add("d-none");
    const startDate = document.getElementById('statistikStartDate').value;
    const endDate = document.getElementById('statistikEndDate').value;

    if (!startDate || !endDate) {
        Swal.fire('Input Tidak Lengkap', 'Pilih Tanggal Mulai dan Tanggal Selesai terlebih dahulu.', 'warning');
        return;
    }

    const selectedOpds = getSelectedOpdFromCheckbox('statistikFilterOpdContainer');
    const statusKehadiran = document.querySelector('input[name="statistikStatusKehadiran"]:checked').value;

    const tbody = document.getElementById('statistikTableBody');
    const tableView = document.getElementById('statistikTableView');


    tableView.classList.remove('d-none');
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4"><div class="spinner-border spinner-border-sm"></div> Memuat data statistik...</td></tr>';



    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/statistik`, {
            method: 'POST',
            body: JSON.stringify({ start_date: startDate, end_date: endDate, opd_list: selectedOpds, status_kehadiran: statusKehadiran, page: paginasiState.page, limit: paginasiState.limit })
        });

        if (result.status) {
            currentStatistikData = result.data.data;
            renderPaginationControls('statistikPagination', result.data.pagination, 'statistik');
            renderStatistikTable(currentStatistikData, statusKehadiran);

            if (result.data.length > 0) {

            }
        } else {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Gagal memuat data: ${result.message}</td></tr>`;
        }
    } catch (error) {
        console.error('Error fetching statistik kehadiran:', error);
        tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
    }
}

function renderStatistikTable(data, statusKehadiranLabel) {
    const tbody = document.getElementById('statistikTableBody');
    document.getElementById('statistikTableView').classList.remove('d-none');

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada data statistik yang ditemukan.</td></tr>';
        return;
    }

    let humanStatus = statusKehadiranLabel;
    if (statusKehadiranLabel === 'alpa') humanStatus = 'Alpa';

    tbody.innerHTML = data.map((p, i) => {
        return `<tr>
            <td class="text-center align-middle">${(paginasiState.page - 1) * paginasiState.limit + i + 1}</td>
            <td class="align-middle">${p.nip}</td>
            <td class="align-middle fw-bold">${p.nama_pegawai}</td>
            <td class="align-middle">${p.jabatan || '-'}</td>
            <td class="align-middle">${p.perangkat_daerah}</td>
            <td class="text-center align-middle h5">
                <div class="d-flex align-items-center justify-content-center gap-2">
                    <span class="badge bg-danger rounded-pill px-3 py-2">${p.jumlah}x ${humanStatus}</span>
                    <button class="btn btn-sm btn-outline-info" onclick="lihatDetailStatistik(${jsArg(p.nip)}, ${jsArg(p.nama_pegawai)}, ${jsArg(statusKehadiranLabel)})"><i class="bi bi-eye"></i> Detail</button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

async function lihatDetailStatistik(nip, namaPegawai, statusKehadiranFixed) {
    const startDate = document.getElementById('statistikStartDate').value;
    const endDate = document.getElementById('statistikEndDate').value;
    const statusKehadiran = statusKehadiranFixed || document.querySelector('input[name="statistikStatusKehadiran"]:checked').value;

    document.getElementById('detailStatistikNama').innerText = namaPegawai;
    const tbody = document.getElementById('detailStatistikTableBody');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4"><div class="spinner-border text-danger"></div></td></tr>';

    const modal = new bootstrap.Modal(document.getElementById('modalDetailStatistik'));
    modal.show();

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/statistik/detail`, {
            method: 'POST',
            body: JSON.stringify({
                start_date: startDate,
                end_date: endDate,
                nip: nip,
                status_kehadiran: statusKehadiran
            })
        });

        if (result.status && result.data.length > 0) {
            tbody.innerHTML = result.data.map((d, i) => {
                const tanggalFmt = d.tanggal.split('-').reverse().join('-');
                let waktuAbsen = d.waktu_absen ? d.waktu_absen.split(' ')[1] : '<span class="text-danger fw-bold">Belum Absen</span>';
                if (statusKehadiran === 'alpa' || d.status_verifikasi === 'Ditolak Oleh Admin' || !d.waktu_absen) {
                    waktuAbsen = '<span class="text-danger fw-bold">Tidak Hadir / Alpa</span>';
                }
                const lokasi = d.lokasi_absen ? `<br><small class="text-muted"><i class="bi bi-geo-alt"></i> ${d.lokasi_absen}</small>` : '';
                return `<tr>
                    <td class="ps-3">${i + 1}</td>
                    <td class="fw-bold">${d.judul_kegiatan}</td>
                    <td>${tanggalFmt}<br><small class="text-muted">${d.jam_mulai} - ${d.jam_selesai}</small></td>
                    <td>${waktuAbsen}${lokasi}</td>
                </tr>`;
            }).join('');
        } else {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-4">Tidak ada detail kegiatan yang ditemukan.</td></tr>`;
        }
    } catch (error) {
        console.error('Error fetching statistik detail:', error);
        tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger py-4">Terjadi kesalahan koneksi.</td></tr>`;
    }
}

function exportStatistikToExcel() {
    if (currentStatistikData.length === 0) {
        Swal.fire('Data Kosong', 'Tidak ada data untuk diekspor.', 'warning');
        return;
    }

    let statusKehadiranLabel = document.querySelector('input[name="statistikStatusKehadiran"]:checked').value;
    if (statusKehadiranLabel === 'alpa') statusKehadiranLabel = 'Alpa';

    const dataForExcel = currentStatistikData.map((p, index) => {
        return {
            'No': index + 1,
            'NIP': p.nip,
            'Nama Pegawai': p.nama_pegawai,
            'Jabatan': p.jabatan || '-',
            'Perangkat Daerah (OPD)': p.perangkat_daerah,
            [`Jumlah ${statusKehadiranLabel}`]: p.jumlah
        };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataForExcel);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Statistik Kehadiran');

    worksheet['!cols'] = [
        { wch: 5 },  // No
        { wch: 20 }, // NIP
        { wch: 35 }, // Nama Pegawai
        { wch: 30 }, // Jabatan
        { wch: 40 }, // OPD
        { wch: 15 }  // Jumlah
    ];

    const fileName = `Statistik_Kehadiran_${statusKehadiranLabel}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
}
// EXPORTS UNTUK TESTING (Diabaikan oleh browser)
if (typeof module !== 'undefined') {
    if (module.exports) {
        module.exports = { formatIndonesianDateTime, selectAllOpd, deselectAllOpd, jsArg, jsObj, escapeHtml };
    }
}
if (typeof globalThis !== 'undefined') {
    globalThis.isSuperAdmin = isSuperAdmin;
    globalThis.checkSuperAdminUI = checkSuperAdminUI;
    globalThis.bukaHalamanPengaturanAplikasi = bukaHalamanPengaturanAplikasi;
    globalThis.hapusPengaturan = hapusPengaturan;
    globalThis.bukaHalamanLogAbsensi = bukaHalamanLogAbsensi;
    globalThis.terapkanFilterLogAbsensi = terapkanFilterLogAbsensi;
    globalThis.renderLogAbsensiTable = renderLogAbsensiTable;
    globalThis.exportLogAbsensiToExcel = exportLogAbsensiToExcel;
}



function exportRawDataToExcel(data, fileNamePrefix) {
    if (!data || data.length === 0) {
        Swal.fire('Data Kosong', 'Tidak ada data untuk diekspor.', 'warning');
        return;
    }
    const dataForExcel = data.map((item, index) => {
        return { 'No': index + 1, ...item };
    });
    const worksheet = XLSX.utils.json_to_sheet(dataForExcel);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');
    const fileName = `${fileNamePrefix}_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
}

function exportJadwalToExcel() {
    exportRawDataToExcel(currentJadwalData, 'Data_Kegiatan');
}

function exportPegawaiToExcel() {
    exportRawDataToExcel(currentPegawaiData, 'Data_Pegawai');
}

function exportOpdToExcel() {
    exportRawDataToExcel(currentOpdData, 'Data_OPD');
}

// exportRekapKeseluruhanToExcel didefinisikan secara lengkap di fungsi utama rekap

/**
 * =================================================
 * IMPORT CSV ABSEN MANUAL
 * =================================================
 */
async function bukaModalImportAbsen() {
    if (!currentRekapData || !currentRekapData.jadwal) {
        Swal.fire('Kesalahan', 'Data jadwal tidak ditemukan.', 'error');
        return;
    }

    await loadAllOpdList();

    document.getElementById('formImportAbsen').reset();
    document.getElementById('importKodeAkses').value = currentRekapData.jadwal.kode_akses;

    // Reset preview data just in case
    parsedImportData = [];
    document.getElementById('previewImportBody').innerHTML = '';
    document.getElementById('previewImportContainer').classList.add('d-none');
    document.getElementById('btnProsesImport').classList.add('d-none');

    modalImportAbsen.show();
}

const elModalImport = document.getElementById('modalImportAbsen');
if (elModalImport) {
    elModalImport.addEventListener('hidden.bs.modal', function () {
        const formImport = document.getElementById('formImportAbsen');
        if (formImport) formImport.reset();
        parsedImportData = [];
        const previewBody = document.getElementById('previewImportBody');
        if (previewBody) previewBody.innerHTML = '';
        const previewContainer = document.getElementById('previewImportContainer');
        if (previewContainer) previewContainer.classList.add('d-none');
        const btnProses = document.getElementById('btnProsesImport');
        if (btnProses) btnProses.classList.add('d-none');
    });
}

let parsedImportData = [];

function downloadTemplateCSV() {
    const sampleOpd = (allOpdList && allOpdList.length > 0) ? allOpdList[0] : "Dinas Komunikasi dan Informatika";
    const header = "waktu;nip;nama_pegawai;jabatan;opd;lokasi;lat;lng;nama_file_foto;keterangan\r\n";
    const sample = `20-08-2026 07:30:00;198001012005011001;Ahmad Fajar;Staf Analis;${sampleOpd};Kantor Walikota;-0.6276;100.1209;foto_absen.jpg;Hadir tepat waktu\r\n`;
    const csvContent = "\uFEFF" + header + sample;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "template_import_absen.csv";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
        if (link.parentNode) {
            document.body.removeChild(link);
        }
        URL.revokeObjectURL(url);
    }, 500);
}

async function handlePreviewCSV(event) {
    const file = event.target.files[0];
    const previewContainer = document.getElementById('previewImportContainer');
    const tbody = document.getElementById('previewImportBody');
    const btnProses = document.getElementById('btnProsesImport');

    if (!file) {
        previewContainer.classList.add('d-none');
        btnProses.classList.add('d-none');
        return;
    }

    await loadAllOpdList();

    const reader = new FileReader();
    reader.onload = function (e) {
        const text = e.target.result;
        const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');

        parsedImportData = [];
        tbody.innerHTML = '';

        if (lines.length <= 1) {
            Swal.fire('Kesalahan', 'File CSV kosong atau hanya berisi header.', 'error');
            return;
        }

        // Ensure opd names are mapped correctly for validation
        const validOpds = (typeof allOpdList !== 'undefined' && Array.isArray(allOpdList)) ? allOpdList.map(opd => opd.trim().toLowerCase()) : [];

        // Validasi regex format DD-MM-YYYY HH:ii:ss
        const waktuRegex = /^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/;
        const nipRegex = /^\d{8,18}$/;
        const latRegex = /^-?([0-8]?\d(\.\d+)?|90(\.0+)?)$/;
        const lngRegex = /^-?((1[0-7]\d|\d{1,2})(\.\d+)?|180(\.0+)?)$/;

        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(';');

            const waktu = cols[0] ? cols[0].trim() : '';
            const nip = cols[1] ? cols[1].trim() : '';
            const nama = cols[2] ? cols[2].trim() : '';
            const jabatan = cols[3] ? cols[3].trim() : '';
            const opd = cols[4] ? cols[4].trim() : '';
            const lokasi = cols[5] ? cols[5].trim() : '';
            const lat = cols[6] ? cols[6].trim() : '';
            const lng = cols[7] ? cols[7].trim() : '';
            const foto = cols[8] ? cols[8].trim() : '';
            const keteranganCsv = cols[9] ? cols[9].trim() : '';

            let validationMsgs = [];
            let waktuDb = '';
            let waktuPreview = escapeHtml(waktu);

            // Validasi Kolom 1: Waktu (Format DD-MM-YYYY HH:ii:ss)
            if (!waktu) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Waktu kosong</span>');
            } else {
                const match = waktu.match(waktuRegex);
                if (!match) {
                    validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Format waktu harus DD-MM-YYYY HH:ii:ss (contoh: 20-08-2026 07:30:00)</span>');
                } else {
                    const [, dayStr, monthStr, yearStr, hourStr, minuteStr, secondStr] = match;
                    const d = parseInt(dayStr, 10);
                    const m = parseInt(monthStr, 10);
                    const y = parseInt(yearStr, 10);
                    const hh = parseInt(hourStr, 10);
                    const mm = parseInt(minuteStr, 10);
                    const ss = parseInt(secondStr, 10);

                    // Validasi ketat menggunakan new Date
                    const dateObj = new Date(y, m - 1, d, hh, mm, ss);
                    const isValidDate = !isNaN(dateObj.getTime()) &&
                        dateObj.getFullYear() === y &&
                        (dateObj.getMonth() + 1) === m &&
                        dateObj.getDate() === d &&
                        dateObj.getHours() === hh &&
                        dateObj.getMinutes() === mm &&
                        dateObj.getSeconds() === ss;

                    if (!isValidDate) {
                        validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Tanggal/waktu tidak valid</span>');
                    } else {
                        // Formatter tampilan preview contoh: "20 Januari 2026 07:30:00"
                        const namaBulanIndo = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
                        const pad2 = (n) => String(n).padStart(2, '0');
                        waktuPreview = `${d} ${namaBulanIndo[m - 1]} ${y} ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;

                        // Formatter format database YYYY-MM-DD HH:mm:ss untuk dikirim ke backend
                        waktuDb = `${y}-${pad2(m)}-${pad2(d)} ${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
                    }
                }
            }

            // Validasi Kolom 2: NIP
            if (!nip) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> NIP kosong</span>');
            } else if (!nipRegex.test(nip)) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> NIP harus angka (8-18 digit)</span>');
            }

            // Validasi Kolom 3: Nama Pegawai
            if (!nama) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Nama kosong</span>');
            }

            // Validasi Kolom 4: Jabatan
            if (!jabatan) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Jabatan kosong</span>');
            }

            // Validasi Kolom 5: OPD (Ketat: Harus Terdaftar)
            if (!opd) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> OPD kosong</span>');
            } else if (validOpds.length > 0 && !validOpds.includes(opd.toLowerCase())) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> OPD tidak terdaftar dalam sistem</span>');
            }

            // Validasi Kolom 6: Lokasi
            if (!lokasi) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Lokasi kosong</span>');
            }

            // Validasi Kolom 7: Latitude
            const latNum = parseFloat(lat);
            if (!lat) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Latitude (lat) kosong</span>');
            } else if (isNaN(latNum) || !latRegex.test(lat) || latNum < -90 || latNum > 90) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Lat tidak valid (-90 s/d 90)</span>');
            }

            // Validasi Kolom 8: Longitude
            const lngNum = parseFloat(lng);
            if (!lng) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Longitude (lng) kosong</span>');
            } else if (isNaN(lngNum) || !lngRegex.test(lng) || lngNum < -180 || lngNum > 180) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Lng tidak valid (-180 s/d 180)</span>');
            }

            // Validasi Kolom 9: Nama File Foto
            if (!foto) {
                validationMsgs.push('<span class="text-danger"><i class="bi bi-x-circle"></i> Foto kosong</span>');
            }

            const isValid = validationMsgs.length === 0;
            if (isValid) {
                validationMsgs.push('<span class="text-success"><i class="bi bi-check-circle"></i> Valid</span>');
            }

            const dataRow = {
                waktu: waktuDb || waktu,
                nip,
                nama_pegawai: nama,
                jabatan,
                opd,
                lokasi,
                lat: isNaN(latNum) ? 0 : latNum,
                lng: isNaN(lngNum) ? 0 : lngNum,
                nama_file_foto: foto,
                keterangan: keteranganCsv
            };
            parsedImportData.push({ data: dataRow, valid: isValid });

            const idx = parsedImportData.length - 1;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="text-center"><input class="form-check-input import-row-check" type="checkbox" value="${idx}" ${isValid ? 'checked' : 'disabled'}></td>
                <td>${validationMsgs.join('<br>')}</td>
                <td>${waktuPreview || '<em class="text-muted">Kosong</em>'}</td>
                <td>${escapeHtml(nip)}</td>
                <td>${escapeHtml(nama)}</td>
                <td>${escapeHtml(jabatan)}</td>
                <td>${escapeHtml(opd)}</td>
                <td>${escapeHtml(lokasi)}</td>
                <td>${escapeHtml(lat)} / ${escapeHtml(lng)}</td>
                <td>${escapeHtml(foto)}</td>
                <td>${escapeHtml(keteranganCsv) || '<em class="text-muted">-</em>'}</td>
            `;
            tbody.appendChild(tr);
        }

        previewContainer.classList.remove('d-none');
        const countSpan = document.getElementById('previewImportCount');
        if (countSpan) countSpan.innerText = parsedImportData.length;

        if (parsedImportData.length > 0) {
            btnProses.classList.remove('d-none');
        }
    };
    reader.readAsText(file);
}

function toggleImportCheckAll(el) {
    const checkboxes = document.querySelectorAll('.import-row-check:not(:disabled)');
    checkboxes.forEach(cb => cb.checked = el.checked);
}

async function submitImportAbsen(event) {
    event.preventDefault();

    const checkboxes = document.querySelectorAll('.import-row-check:checked');
    if (checkboxes.length === 0) {
        Swal.fire('Peringatan', 'Silakan centang minimal 1 baris data untuk diimport.', 'warning');
        return;
    }

    const selectedData = [];
    let hasInvalidData = false;

    checkboxes.forEach(cb => {
        const idx = parseInt(cb.value);
        if (parsedImportData[idx]) {
            if (!parsedImportData[idx].valid) {
                hasInvalidData = true;
            }
            selectedData.push(parsedImportData[idx].data);
        }
    });

    if (hasInvalidData) {
        Swal.fire('Kesalahan Validasi', 'Terdapat data yang tidak valid pada baris yang Anda centang. Pastikan hanya memilih data yang sudah valid formatnya.', 'error');
        return;
    }

    const kodeAkses = document.getElementById('importKodeAkses').value;
    const statusKehadiran = document.getElementById('importStatusKehadiran').value;
    const statusVerifikasi = document.getElementById('importStatusVerifikasi').value;
    const keteranganAdminEl = document.getElementById('importKeteranganAdmin') || document.getElementById('importKeterangan');
    const keteranganAdmin = keteranganAdminEl ? keteranganAdminEl.value.trim() : '';

    const payload = {
        kode_akses: kodeAkses,
        status_kehadiran: statusKehadiran,
        status_verifikasi: statusVerifikasi,
        keterangan_admin: keteranganAdmin,
        data: selectedData
    };

    const btnProses = document.getElementById('btnProsesImport');
    btnProses.disabled = true;
    btnProses.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Memproses...';

    try {
        const response = await fetchWithAuth(`${API_BASE_URL}/admin/rekap/import-csv`, {
            method: 'POST',
            body: JSON.stringify(payload)
        });

        if (response.status) {
            Swal.fire({
                icon: 'success',
                title: 'Import Berhasil',
                text: response.message
            });
            modalImportAbsen.hide();
            terapkanFilterRekap(false); // Reload rekap
        } else {
            Swal.fire('Gagal', response.message || 'Terjadi kesalahan saat import data.', 'error');
        }
    } catch (error) {
        console.error('Import Error:', error);
        Swal.fire('Kesalahan', 'Terjadi kesalahan jaringan atau server.', 'error');
    } finally {
        btnProses.disabled = false;
        btnProses.innerHTML = '<i class="bi bi-cloud-upload"></i> Proses Import Data Terpilih';
    }
}

// === FUNGSI LOG ABSENSI (SUPER ADMIN ONLY) ===
function isSuperAdmin() {
    try {
        const token = localStorage.getItem('admin_jwt_token');
        if (!token) return false;
        const payload = JSON.parse(atob(token.split('.')[1]));
        const roles = Array.isArray(payload.data?.role)
            ? payload.data.role.map(r => String(r).trim().toLowerCase())
            : (payload.data?.role ? String(payload.data.role).split(',').map(r => r.trim().toLowerCase()) : []);
        return roles.includes('super admin');
    } catch (e) {
        return false;
    }
}


/**
 * Helper untuk sanitasi string HTML agar terhindar dari XSS dan syntax error
 */
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Helper untuk menempelkan nilai string ke dalam handler inline (onclick/onchange).
 * Nilai dikutip tunggal; karakter kutip, backslash, dan newline di-escape dulu
 * agar tidak memutus atribut HTML maupun sintaks JavaScript.
 * Contoh: onclick="hapus('${jsArg(nama)}')"
 */
function jsArg(value) {
    if (value === null || value === undefined) return "&#39;&#39;";
    // urutan penting: escape JS dulu (backslash, newline), baru entitas HTML.
    const body = String(value)
        .replace(/\\/g, "\\\\")
        .replace(/\r\n|\r|\n/g, "\\n")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "\\&#39;");
    return "&#39;" + body + "&#39;";
}

function jsObj(obj) {
    return escapeHtml(JSON.stringify(obj));
}

let listPengaturanCache = [];

async function bukaHalamanPengaturanAplikasi() {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat mengakses pengaturan aplikasi.', 'error');
        return;
    }

    // Warning Dialog (Nomor 4)
    const confirmResult = await Swal.fire({
        title: 'Peringatan Pengaturan Aplikasi',
        html: '<div class="text-start"><p class="mb-2">Silakan konsultasikan dengan programmer terlebih dahulu sebelum menggunakan fitur ini.</p><p class="mb-0 text-danger fw-bold"><i class="bi bi-exclamation-triangle-fill me-1"></i> Kesalahan dalam pengisian dapat menyebabkan aplikasi error.</p></div>',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#b91c1c',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Lanjutkan',
        cancelButtonText: 'Batal'
    });

    if (!confirmResult.isConfirmed) return;

    resetPaginasi();

    // Sembunyikan container lain, tampilkan pengaturanContainer
    sembunyikanSemuaContainer();
    const pContainer = document.getElementById('pengaturanContainer'); if (pContainer) pContainer.classList.remove('d-none');

    showAdminLoading(true, 'Memuat pengaturan aplikasi...');
    try {
        const res = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan`);
        showAdminLoading(false);
        if (res && res.status && res.data) {
            listPengaturanCache = Array.isArray(res.data) ? res.data : [];
            renderTabelPengaturanAplikasi(listPengaturanCache);
        } else {
            Swal.fire('Gagal', (res && res.message) ? res.message : 'Gagal memuat pengaturan.', 'error');
        }
    } catch (e) {
        showAdminLoading(false);
        console.error('Error membuka halaman pengaturan:', e);
        Swal.fire('Gagal', 'Terjadi kesalahan saat memuat pengaturan aplikasi.', 'error');
    }
}

async function bukaModalPengaturanAplikasi() {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat mengelola pengaturan aplikasi.', 'error');
        return;
    }

    const modalEl = document.getElementById('modalPengaturanAplikasi');
    if (!modalEl) return;
    const modalInst = bootstrap.Modal.getOrCreateInstance(modalEl);

    showAdminLoading(true, 'Memuat pengaturan aplikasi...');
    try {
        const res = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan`);
        showAdminLoading(false);
        if (res && res.status && res.data) {
            listPengaturanCache = Array.isArray(res.data) ? res.data : [];
            renderTabelPengaturanAplikasi(listPengaturanCache);
            modalInst.show();
        } else {
            Swal.fire('Gagal', (res && res.message) ? res.message : 'Gagal memuat pengaturan.', 'error');
        }
    } catch (e) {
        showAdminLoading(false);
        console.error('Error membuka modal pengaturan:', e);
        Swal.fire('Gagal', 'Terjadi kesalahan saat memuat pengaturan aplikasi.', 'error');
    }
}

function renderTabelPengaturanAplikasi(dataList) {
    const tbodyModal = document.getElementById('tbodyPengaturanAplikasi');
    const tbodyPage = document.getElementById('tbodyPengaturanAplikasiPage');

    const emptyRow = '<tr><td colspan="5" class="text-center text-muted py-4">Belum ada data pengaturan aplikasi.</td></tr>';

    if (!Array.isArray(dataList) || dataList.length === 0) {
        if (tbodyModal) tbodyModal.innerHTML = emptyRow;
        if (tbodyPage) tbodyPage.innerHTML = emptyRow;
        return;
    }

    let html = '';
    dataList.forEach((item, index) => {
        const kode = escapeHtml(item.kode_pengaturan || '');
        const nama = escapeHtml(item.nama_pengaturan || '');
        const nilai = escapeHtml(item.nilai_pengaturan || '');
        const kodeAttr = encodeURIComponent(item.kode_pengaturan || '');
        const namaAttr = encodeURIComponent(item.nama_pengaturan || '');
        const nilaiAttr = encodeURIComponent(item.nilai_pengaturan || '');

        html += `
            <tr>
                <td class="text-center fw-bold text-secondary">${index + 1}</td>
                <td>
                    <span class="fw-bold text-dark">${nama}</span>
                </td>
                <td>
                    <code class="bg-light text-danger px-2 py-1 rounded small border">${kode}</code>
                </td>
                <td>
                    <div class="text-break font-monospace small" style="max-height: 80px; overflow-y: auto;">${nilai}</div>
                </td>
                <td class="text-center">
                    <div class="btn-group btn-group-sm">
                        <button class="btn btn-sm btn-outline-primary fw-bold px-2 py-1 shadow-sm"
                            onclick="bukaModalFormPengaturanFromTable('${kodeAttr}', '${namaAttr}', '${nilaiAttr}')" title="Edit Pengaturan">
                            <i class="bi bi-pencil-square me-1"></i> Edit
                        </button>
                        <button class="btn btn-sm btn-outline-danger fw-bold px-2 py-1 shadow-sm"
                            onclick="hapusPengaturan('${kodeAttr}', '${namaAttr}')" title="Hapus Pengaturan">
                            <i class="bi bi-trash me-1"></i> Hapus
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    if (tbodyModal) tbodyModal.innerHTML = html;
    if (tbodyPage) tbodyPage.innerHTML = html;
}

function bukaModalFormPengaturanFromTable(kodeEnc, namaEnc, nilaiEnc) {
    const kode = decodeURIComponent(kodeEnc || '');
    const nama = decodeURIComponent(namaEnc || '');
    const nilai = decodeURIComponent(nilaiEnc || '');
    bukaModalFormPengaturan('edit', kode, nama, nilai);
}

function bukaModalFormPengaturan(mode, kode = '', nama = '', nilai = '') {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat mengakses form pengaturan.', 'error');
        return;
    }

    const titleEl = document.getElementById('modalFormPengaturanTitle');
    const modeEl = document.getElementById('formPengaturanMode');
    const inpKode = document.getElementById('inpKodePengaturan');
    const inpNama = document.getElementById('inpNamaPengaturan');
    const inpNilai = document.getElementById('inpNilaiPengaturan');

    if (mode === 'edit') {
        if (titleEl) titleEl.innerHTML = '<i class="bi bi-pencil-square me-2"></i> Edit Pengaturan';
        if (modeEl) modeEl.value = 'edit';
        if (inpKode) {
            inpKode.value = kode;
            inpKode.disabled = true;
        }
        if (inpNama) inpNama.value = nama;
        if (inpNilai) inpNilai.value = nilai;
    } else {
        if (titleEl) titleEl.innerHTML = '<i class="bi bi-plus-circle me-2"></i> Tambah Pengaturan Baru';
        if (modeEl) modeEl.value = 'tambah';
        if (inpKode) {
            inpKode.value = '';
            inpKode.disabled = false;
        }
        if (inpNama) inpNama.value = '';
        if (inpNilai) inpNilai.value = '';
    }

    const modalFormEl = document.getElementById('modalFormPengaturanItem');
    if (modalFormEl) {
        const modalFormInst = bootstrap.Modal.getOrCreateInstance(modalFormEl);
        modalFormInst.show();
    }
}

async function submitFormPengaturanItem(event) {
    if (event) event.preventDefault();
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat menyimpan pengaturan.', 'error');
        return;
    }

    const mode = document.getElementById('formPengaturanMode').value;
    const inpKode = document.getElementById('inpKodePengaturan');
    const namaVal = document.getElementById('inpNamaPengaturan').value.trim();
    const kodeVal = inpKode.value.trim();
    const nilaiVal = document.getElementById('inpNilaiPengaturan').value.trim();

    if (!namaVal) {
        Swal.fire('Peringatan', 'Nama Pengaturan (Caption) wajib diisi.', 'warning');
        return;
    }
    if (!kodeVal) {
        Swal.fire('Peringatan', 'Kode Pengaturan (Kunci Unik) wajib diisi.', 'warning');
        return;
    }

    const btn = document.getElementById('btnSimpanFormPengaturan');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Menyimpan...';

    try {
        const res = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan`, {
            method: 'PUT',
            body: JSON.stringify({
                kode_pengaturan: kodeVal,
                nama_pengaturan: namaVal,
                nilai_pengaturan: nilaiVal
            })
        });

        if (res.status) {
            const modalFormEl = document.getElementById('modalFormPengaturanItem');
            const modalFormInst = bootstrap.Modal.getInstance(modalFormEl);
            if (modalFormInst) modalFormInst.hide();

            // Refresh daftar pengaturan di modal utama
            const refreshRes = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan`);
            if (refreshRes.status && refreshRes.data) {
                listPengaturanCache = Array.isArray(refreshRes.data) ? refreshRes.data : [];
                renderTabelPengaturanAplikasi(listPengaturanCache);
            }

            Swal.fire({
                toast: true,
                position: 'top-end',
                icon: 'success',
                title: 'Pengaturan berhasil disimpan & tersinkron ke KV!',
                showConfirmButton: false,
                timer: 2200
            });
        } else {
            Swal.fire('Gagal', res.message || 'Gagal menyimpan pengaturan.', 'error');
        }
    } catch (e) {
        console.error('Error menyimpan pengaturan:', e);
        Swal.fire('Gagal', 'Terjadi kesalahan saat menyimpan pengaturan aplikasi.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="bi bi-check-circle me-1"></i> Simpan Pengaturan';
    }
}

async function syncPengaturanKv() {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat menyinkronkan KV.', 'error');
        return;
    }

    await withButtonLoading('btnSyncPengaturanKv', '<span class="spinner-border spinner-border-sm me-1"></span> Menyinkronkan...', async () => {
        try {
            const res = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan/sync-kv`, { method: 'POST' });
            if (res.status) {
                showAdminToast('Sinkronisasi KV berhasil!');
            } else {
                Swal.fire('Gagal Sinkronisasi', res.message || 'Gagal menyinkronkan data ke Worker KV.', 'error');
            }
        } catch (e) {
            console.error('Error sinkronisasi KV pengaturan:', e);
            Swal.fire('Gagal', 'Terjadi kesalahan saat sinkronisasi pengaturan ke Worker KV.', 'error');
        }
    });
}


let currentLogAbsensiData = [];

async function hapusPengaturan(kodeEnc, namaEnc) {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat menghapus pengaturan.', 'error');
        return;
    }

    const kode = decodeURIComponent(kodeEnc || '');
    const nama = decodeURIComponent(namaEnc || '');

    await confirmAndExecute({
        title: 'Hapus Pengaturan?',
        html: `Apakah Anda yakin ingin menghapus pengaturan <b>${escapeHtml(nama)}</b> (<code>${escapeHtml(kode)}</code>)?<br><br><strong class="text-danger"><i class="bi bi-exclamation-triangle-fill me-1"></i> Kesalahan dalam penghapusan dapat menyebabkan aplikasi error.</strong>`,
        icon: 'warning',
        confirmButtonColor: '#d33',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Hapus!',
        cancelButtonText: 'Batal',
        loadingTitle: 'Menghapus pengaturan...',
        action: () => fetchWithAuth(`${API_BASE_URL}/admin/pengaturan/${encodeURIComponent(kode)}`, { method: 'DELETE' }),
        onSuccess: async (res) => {
            if (res && res.status) {
                const refreshRes = await fetchWithAuth(`${API_BASE_URL}/admin/pengaturan`);
                if (refreshRes && refreshRes.status && refreshRes.data) {
                    listPengaturanCache = Array.isArray(refreshRes.data) ? refreshRes.data : [];
                    renderTabelPengaturanAplikasi(listPengaturanCache);
                }
                showAdminToast(res.message);
            } else {
                Swal.fire('Gagal', (res && res.message) ? res.message : 'Gagal menghapus pengaturan.', 'error');
            }
        },
        onError: (e) => {
            console.error('Error menghapus pengaturan:', e);
            Swal.fire('Gagal', 'Terjadi kesalahan saat menghapus pengaturan aplikasi.', 'error');
        }
    });
}

async function bukaHalamanLogAbsensi() {
    if (!isSuperAdmin()) {
        Swal.fire('Akses Ditolak', 'Hanya super admin yang dapat mengakses log absensi.', 'error');
        return;
    }
    resetPaginasi();

    // Sembunyikan semua container lain
    sembunyikanSemuaContainer();
    document.getElementById('logAbsensiContainer').classList.remove('d-none');

    // Reset input filter
    document.getElementById('logFilterKegiatan').value = '';
    document.getElementById('logFilterPegawai').value = '';
    document.getElementById('logFilterAksi').value = '';
    document.getElementById('logFilterPelaku').value = '';
    if (document.getElementById('logFilterStartDate')) document.getElementById('logFilterStartDate').value = '';
    if (document.getElementById('logFilterEndDate')) document.getElementById('logFilterEndDate').value = '';
    if (document.getElementById('logFilterTanggal')) document.getElementById('logFilterTanggal').value = '';

    // Sembunyikan detail box kegiatan
    document.getElementById('logKegiatanDetailBox').classList.add('d-none');

    // Reset tampilan tabel
    document.getElementById('logAbsensiTableBody').innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><i class="bi bi-funnel h3"></i><br>Silakan gunakan filter di atas dan klik "Cari" untuk melihat log absensi.</td></tr>';
    const pt = document.getElementById("logAbsensiPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("logAbsensiPagination"); if (pb) pb.classList.add("d-none");
}

async function terapkanFilterLogAbsensi(isFromPagination = false) {
    if (isFromPagination !== true) paginasiState.page = 1;
    const kodeAkses = document.getElementById('logFilterKegiatan').value.trim();
    const searchPegawai = document.getElementById('logFilterPegawai').value.trim();
    const jenisAksi = document.getElementById('logFilterAksi').value;
    const searchPelaku = document.getElementById('logFilterPelaku').value.trim();
    const startDate = document.getElementById('logFilterStartDate') ? document.getElementById('logFilterStartDate').value : '';
    const endDate = document.getElementById('logFilterEndDate') ? document.getElementById('logFilterEndDate').value : '';
    const singleTanggal = document.getElementById('logFilterTanggal') ? document.getElementById('logFilterTanggal').value : '';

    const tbody = document.getElementById('logAbsensiTableBody');
    const detailBox = document.getElementById('logKegiatanDetailBox');

    // Tampilkan loading di tabel
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4"><div class="spinner-border spinner-border-sm text-danger"></div> Memuat data log absensi...</td></tr>';
    const pt = document.getElementById("logAbsensiPaginationTop"); if (pt) pt.classList.add("d-none");
    const pb = document.getElementById("logAbsensiPagination"); if (pb) pb.classList.add("d-none");

    // 1. Jika kodeAkses diisi, ambil detail kegiatan dari database untuk display info kegiatan
    if (kodeAkses) {
        try {
            const resJadwal = await fetchWithAuth(`${API_BASE_URL}/admin/jadwal/${kodeAkses}`);
            if (resJadwal && resJadwal.status && resJadwal.data) {
                const j = resJadwal.data;
                document.getElementById('logDetailKodeAkses').textContent = j.kode_akses;
                document.getElementById('logDetailJudul').textContent = j.judul;
                document.getElementById('logDetailKategori').textContent = j.kategori;
                document.getElementById('logDetailTanggal').textContent = j.tanggal ? formatIndonesianDateTime(j.tanggal).split(',')[0] : '-';
                document.getElementById('logDetailJam').textContent = `${j.jam_mulai} - ${j.jam_selesai} WIB`;
                document.getElementById('logDetailRadius').textContent = `${j.radius_meter} meter`;
                detailBox.classList.remove('d-none');
            } else {
                detailBox.classList.add('d-none');
            }
        } catch (e) {
            console.error('Error fetching jadwal detail:', e);
            detailBox.classList.add('d-none');
        }
    } else {
        detailBox.classList.add('d-none');
    }

    // 2. Ambil log absensi dari server
    const query = new URLSearchParams({
        search_pegawai: searchPegawai,
        jenis_aksi: jenisAksi,
        search_pelaku: searchPelaku,
        page: paginasiState.page,
        limit: paginasiState.limit
    });
    if (kodeAkses) query.set('kode_akses', kodeAkses);
    if (startDate) query.set('tanggal_mulai', startDate);
    if (endDate) query.set('tanggal_selesai', endDate);
    if (!startDate && !endDate && singleTanggal) query.set('tanggal', singleTanggal);

    try {
        const result = await fetchWithAuth(`${API_BASE_URL}/admin/log-absensi?${query.toString()}`);
        if (result && result.status && result.data) {
            currentLogAbsensiData = result.data.data;
            renderLogAbsensiTable(currentLogAbsensiData);
            renderPaginationControls('logAbsensiPagination', result.data.pagination, 'logAbsensi');
        } else {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Gagal memuat log: ${(result && result.message) ? result.message : 'Respon tidak valid'}</td></tr>`;
        }
    } catch (error) {
        console.error('Error fetching log absensi:', error);
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-danger py-4">Terjadi kesalahan koneksi atau hak akses saat mengambil log.</td></tr>';
    }
}

function renderLogAbsensiTable(rows) {
    const tbody = document.getElementById('logAbsensiTableBody');
    if (!rows || rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada data log absensi untuk filter ini.</td></tr>';
        return;
    }

    const pageStartNo = (paginasiState.page - 1) * paginasiState.limit;

    tbody.innerHTML = rows.map((r, index) => {
        let badgeColor = r.jenis_aksi === 'tambah' ? 'success' : (r.jenis_aksi === 'edit' ? 'warning text-dark' : 'danger');
        let formattedData = '-';
        try {
            const parsed = JSON.parse(r.data);
            formattedData = JSON.stringify(parsed, null, 2);
        } catch (e) {
            formattedData = r.data || '-';
        }

        return `
            <tr>
                <td class="text-center fw-bold">${pageStartNo + index + 1}</td>
                <td>
                    <small class="fw-semibold">${formatIndonesianDateTime(r.waktu_aksi)}</small>
                    <div class="mt-1"><span class="badge bg-secondary font-monospace" style="font-size:0.7rem;" title="Kode Akses Kegiatan">${escapeHtml(r.kode_akses)}</span></div>
                </td>
                <td class="text-center"><span class="badge bg-${badgeColor}">${escapeHtml(r.jenis_aksi).toUpperCase()}</span></td>
                <td>
                    <div class="fw-bold">${r.nama && r.nama !== '-' ? escapeHtml(r.nama) : '-'}</div>
                    <small class="text-muted">NIP: ${escapeHtml(r.nip)}</small>
                </td>
                <td>
                    <div class="fw-bold">${escapeHtml(r.nama_pelaku) || '-'}</div>
                    <small class="text-muted">NIP: ${escapeHtml(r.nip_pelaku)}</small>
                </td>
                <td>
                    <div class="font-monospace small text-primary">${escapeHtml(r.ip_address) || '-'}</div>
                    <small class="text-muted text-break d-block" style="font-size: 0.7rem; max-width: 140px; line-height: 1.1;" title="${(r.user_agent || '').replace(/"/g, '&quot;')}">${escapeHtml(r.user_agent) || '-'}</small>
                </td>
                <td>
                    <textarea class="form-control form-control-sm text-start font-monospace bg-light" rows="3" readonly style="font-size: 0.75rem; resize: vertical;">${escapeHtml(formattedData)}</textarea>
                </td>
            </tr>
        `;
    }).join('');
}

function exportLogAbsensiToExcel() {
    if (!currentLogAbsensiData || currentLogAbsensiData.length === 0) {
        Swal.fire('Data Kosong', 'Tidak ada data log absensi untuk diekspor.', 'warning');
        return;
    }
    const dataForExport = currentLogAbsensiData.map(item => ({
        'ID Log': item.id_log_absensi,
        'Waktu Aksi': item.waktu_aksi,
        'Jenis Aksi': item.jenis_aksi,
        'Kode Akses': item.kode_akses,
        'NIP Pegawai': item.nip,
        'Nama Pegawai': item.nama,
        'NIP Pelaku': item.nip_pelaku,
        'Nama Pelaku': item.nama_pelaku,
        'IP Address': item.ip_address,
        'User Agent': item.user_agent || '-',
        'Data JSON': item.data
    }));

    const ws = XLSX.utils.json_to_sheet(dataForExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Log Absensi");

    const tgl = new Date().toISOString().slice(0, 10);
    const kode = document.getElementById('logFilterKegiatan').value.trim() || 'Semua_Kegiatan';
    const startDate = document.getElementById('logFilterStartDate') ? document.getElementById('logFilterStartDate').value : '';
    const endDate = document.getElementById('logFilterEndDate') ? document.getElementById('logFilterEndDate').value : '';
    const dateRangeStr = (startDate && endDate) ? `_${startDate}_sd_${endDate}` : (startDate ? `_${startDate}` : `_${tgl}`);
    XLSX.writeFile(wb, `Log_Absensi_${kode}${dateRangeStr}.xlsx`);
}

// =========================================================================
// SUPER ADMIN UI CHECK & ABSENSI ERROR (DLQ) MANAGEMENT
// =========================================================================

function parseJwtPayload(token) {
    if (!token) return null;
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join(''));
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
}

function checkSuperAdminUI() {
    const token = localStorage.getItem('admin_jwt_token');
    const payload = parseJwtPayload(token);
    const roles = Array.isArray(payload?.data?.role) ? payload.data.role : (payload?.data?.role ? [payload.data.role] : []);
    const isSuperAdminUser = roles.some(r => String(r).trim().toLowerCase() === 'super admin');

    const errItem = document.getElementById('menuItemAbsensiError');
    if (errItem) errItem.classList.toggle('d-none', !isSuperAdminUser);

    const appSettingItem = document.getElementById('menuItemPengaturanAplikasi');
    const appSettingDiv = document.getElementById('menuDividerPengaturanAplikasi');
    if (appSettingItem) appSettingItem.classList.toggle('d-none', !isSuperAdminUser);
    if (appSettingDiv) appSettingDiv.classList.toggle('d-none', !isSuperAdminUser);

    const logAbsenItem = document.getElementById('menuItemLogAbsensi');
    const logAbsenDiv = document.getElementById('menuDividerLogAbsensi');
    if (logAbsenItem) logAbsenItem.classList.toggle('d-none', !isSuperAdminUser);
    if (logAbsenDiv) logAbsenDiv.classList.toggle('d-none', !isSuperAdminUser);
}

function sembunyikanSemuaContainer() {
    const containers = [
        'dashboardContainer', 'rekapContainer', 'pegawaiContainer',
        'opdContainer', 'statistikKehadiranContainer', 'logAbsensiContainer',
        'rekapKeseluruhanContainer', 'pengaturanContainer', 'absensiErrorContainer',
        'lokasiKegiatanContainer'
    ];
    containers.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('d-none');
    });
}

async function bukaHalamanAbsensiError() {
    resetPaginasi();
    sembunyikanSemuaContainer();

    const errContainer = document.getElementById('absensiErrorContainer');
    if (errContainer) errContainer.classList.remove('d-none');

    const tbody = document.getElementById('absensiErrorTableBody');
    if (tbody) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted py-4"><div class="spinner-border text-danger spinner-border-sm me-2"></div>Memuat data absensi error dari Worker...</td></tr>';
    }

    try {
        const result = await fetchWithAuth(`${WORKER_URL}/api/admin/queue/dlq`);
        if (result && result.status) {
            renderAbsensiErrorTable(result.data || []);
        } else {
            if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-4">Gagal memuat data: ${(result && result.message) ? result.message : 'Akses Ditolak / Error'}</td></tr>`;
        }
    } catch (err) {
        console.error("Gagal load DLQ:", err);
        if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger py-4">Gagal terhubung ke worker / hak akses ditolak.</td></tr>`;
    }
}

function renderAbsensiErrorTable(items) {
    const tbody = document.getElementById('absensiErrorTableBody');
    if (!tbody) return;
    if (!items || items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-center text-success py-4"><i class="bi bi-check-circle-fill h3"></i><br>Tidak ada data absensi error. Semua antrian berjalan normal!</td></tr>';
        return;
    }

    tbody.innerHTML = items.map((item, idx) => {
        const body = item.body || {};
        const waktu = item.created_at || (item.timestamp ? new Date(item.timestamp).toLocaleString('id-ID') : '-');
        const nip = body.nip || '-';
        const nama = body.nama || body.nama_pegawai || '-';
        const kode = body.kode_akses || body.kode || '-';
        const namaKegiatan = body.nama_kegiatan || '-';
        const attempt = item.attempts || 5;
        const httpStatus = item.http_status || '5xx/Timeout';
        const errorMsg = item.error_message || 'PHP Server Error / Queue Timeout';
        const keyEscaped = encodeURIComponent(item.key);

        return `
            <tr>
                <td class="text-center fw-bold">${idx + 1}</td>
                <td><small class="fw-semibold text-secondary">${waktu}</small></td>
                <td>
                    <strong class="d-block text-dark">${nama}</strong>
                    <small class="text-muted font-monospace">NIP: ${nip}</small>
                </td>
                <td>
                    <span class="badge bg-danger font-monospace mb-1">${kode}</span>
                    <small class="d-block text-muted text-truncate" style="max-width: 180px;" title="${namaKegiatan}">${namaKegiatan}</small>
                </td>
                <td class="text-center"><span class="badge bg-warning text-dark">#${attempt}</span></td>
                <td class="text-center"><span class="badge bg-danger">${httpStatus}</span></td>
                <td>
                    <textarea class="form-control form-control-sm font-monospace text-danger bg-light" rows="2" readonly style="font-size: 0.72rem;">${errorMsg}</textarea>
                </td>
                <td class="text-center">
                    <button class="btn btn-sm btn-outline-danger" onclick="hapusSingleDlq('${keyEscaped}')" title="Hapus dari KV"><i class="bi bi-trash"></i></button>
                </td>
            </tr>
        `;
    }).join('');
}

async function retryAllDlq() {
    const confirmRes = await Swal.fire({
        title: 'Coba Ulang Semua (Retry All)?',
        text: 'Sistem akan mencoba mengirim ulang semua data absensi error dari Worker ke database PHP. Data yang berhasil dikirim baru akan dihapus dari KV.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#b91c1c',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Coba Ulang!',
        cancelButtonText: 'Batal'
    });

    if (!confirmRes.isConfirmed) return;

    const btn = document.getElementById('btnRetryAllDlq');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span> Memproses...';
    }

    try {
        const result = await fetchWithAuth(`${WORKER_URL}/api/admin/queue/dlq/retry-all`, { method: 'POST' });
        if (result && result.status) {
            Swal.fire({
                icon: 'success',
                title: 'Selesai Diproses',
                text: result.message || 'Proses coba ulang selesai.'
            });
            bukaHalamanAbsensiError();
        } else {
            Swal.fire('Gagal Coba Ulang', (result && result.message) ? result.message : 'Terjadi kesalahan saat memproses coba ulang.', 'error');
        }
    } catch (e) {
        console.error("Retry DLQ Error:", e);
        Swal.fire('Error Koneksi', 'Terjadi kesalahan koneksi atau hak akses saat mencoba ulang.', 'error');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="bi bi-play-circle-fill"></i> Coba Ulang Semua (Retry All)';
        }
    }
}

async function hapusSingleDlq(keyEscaped) {
    const key = decodeURIComponent(keyEscaped);
    const confirmRes = await Swal.fire({
        title: 'Hapus Item Absensi Error?',
        text: 'Item absensi ini akan dihapus dari DEAD_LETTER_KV. Tindakan ini tidak dapat dibatalkan.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#b91c1c',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Ya, Hapus',
        cancelButtonText: 'Batal'
    });

    if (!confirmRes.isConfirmed) return;

    try {
        const result = await fetchWithAuth(`${WORKER_URL}/api/admin/queue/dlq/${encodeURIComponent(key)}`, { method: 'DELETE' });
        if (result && result.status) {
            Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 2000, icon: 'success', title: 'Berhasil dihapus' });
            bukaHalamanAbsensiError();
        } else {
            Swal.fire('Gagal Hapus', (result && result.message) ? result.message : 'Gagal menghapus item.', 'error');
        }
    } catch (e) {
        Swal.fire('Error Koneksi', 'Gagal terhubung ke worker.', 'error');
    }
}
