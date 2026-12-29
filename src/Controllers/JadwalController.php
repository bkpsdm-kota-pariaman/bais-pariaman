<?php
// src/Controllers/JadwalController.php

namespace App\Controllers;

use App\Helpers\Response;
use App\Helpers\Database;
use App\Helpers\AuthHelper;
use App\Helpers\AdminAuthHelper;
use PDO;
use DateTime;
use DateTimeZone;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;

class JadwalController {

    /**
     * Mengambil detail jadwal spesifik berdasarkan kode_akses untuk PWA User.
     * @param array $vars Variabel dari URL, berisi 'kode_akses'
     */
    public function getJadwal($vars) {
        $kodeAkses = $vars['kode_akses'] ?? null;

        if (!$kodeAkses) {
            Response::json(false, 400, "Kode akses tidak boleh kosong.");
            return;
        }

        // 2. Dapatkan koneksi database
        $db = Database::getConnection();

        $now = new DateTime('now', new DateTimeZone('Asia/Jakarta'));
        $currentDate = $now->format('Y-m-d');

        $sqlJadwal = "
            SELECT *
            FROM " . DB_TBL_PREFIX . "jadwal_kegiatan
            WHERE
                kode_akses = :kode_akses AND
                tanggal = :current_date
            LIMIT 1
        ";

        $stmtJadwal = $db->prepare($sqlJadwal);
        $stmtJadwal->bindParam(':kode_akses', $kodeAkses);
        $stmtJadwal->bindParam(':current_date', $currentDate);
        $stmtJadwal->execute();
        $jadwal = $stmtJadwal->fetch(PDO::FETCH_ASSOC);

        if (!$jadwal) {
            Response::json(false, 404, "Jadwal kegiatan tidak ditemukan atau sudah tidak berlaku untuk hari ini.", null);
            return;
        }

        $startTime = new DateTime($jadwal['tanggal'] . ' ' . $jadwal['jam_mulai'], new DateTimeZone('Asia/Jakarta'));
        if ($now < $startTime) {
            Response::json(false, 403, "Absensi untuk kegiatan ini belum dibuka. Silakan coba lagi pada atau setelah pukul " . $startTime->format('H:i') . " WIB.", null);
            return;
        }

        $sqlTargetOpd = "SELECT nama_opd FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :kode_akses ORDER BY nama_opd ASC";
        $stmtTargetOpd = $db->prepare($sqlTargetOpd);
        $stmtTargetOpd->bindParam(':kode_akses', $kodeAkses);
        $stmtTargetOpd->execute();
        $targetOpd = $stmtTargetOpd->fetchAll(PDO::FETCH_COLUMN, 0);

        $endTime = new DateTime($jadwal['tanggal'] . ' ' . $jadwal['jam_selesai'], new DateTimeZone('Asia/Jakarta'));
        $isTerlambat = $now > $endTime;

        $responsePayload = array_merge($jadwal, [
            'target_opd' => $targetOpd,
            'is_terlambat' => $isTerlambat,
            'server_time' => $now->format('Y-m-d H:i:s')
        ]);

        Response::json(true, 200, "Jadwal kegiatan berhasil ditemukan", $responsePayload);
    }

    // --- ADMIN JADWAL METHODS ---


    public function getOpdList() {
        AdminAuthHelper::validate();
        $db = Database::getConnection();
        $stmt = $db->query("SELECT nama_opd FROM " . DB_TBL_PREFIX . "list_opd ORDER BY nama_opd ASC");
        $opdList = $stmt->fetchAll(PDO::FETCH_COLUMN, 0);
        Response::json(true, 200, "OK", $opdList);
    }

    public function listJadwal() {
        AdminAuthHelper::validate();
        $db = Database::getConnection(); 
        $page = isset($_GET['page']) ? max(1, (int)$_GET['page']) : 1;
        $limit = isset($_GET['limit']) ? max(1, (int)$_GET['limit']) : 10;
        $search = trim((string)($_GET['search'] ?? $_GET['q'] ?? ''));
        $kategori = trim((string)($_GET['kategori'] ?? ''));
        $offset = ($page - 1) * $limit;

        $where = [];
        $params = [];

        if ($search !== '') {
            $where[] = "(kode_akses LIKE :search1 OR judul LIKE :search2)";
            $params[':search1'] = '%' . $search . '%';
            $params[':search2'] = '%' . $search . '%';
        }

        if ($kategori !== '' && strtolower($kategori) !== 'semua') {
            $where[] = "kategori = :kategori";
            $params[':kategori'] = $kategori;
        }

        $whereSql = !empty($where) ? ' WHERE ' . implode(' AND ', $where) : '';

        $countStmt = $db->prepare("SELECT COUNT(*) FROM " . DB_TBL_PREFIX . "jadwal_kegiatan" . $whereSql);
        foreach ($params as $key => $val) {
            $countStmt->bindValue($key, $val);
        }
        $countStmt->execute();
        $totalRows = $countStmt->fetchColumn();

        $stmt = $db->prepare("SELECT *, kv_sync_status FROM " . DB_TBL_PREFIX . "jadwal_kegiatan" . $whereSql . " ORDER BY tanggal DESC, jam_mulai DESC LIMIT :limit OFFSET :offset");
        foreach ($params as $key => $val) {
            $stmt->bindValue($key, $val);
        }
        $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $stmt->execute();
        $jadwal = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $payload = [
            'data' => $jadwal,
            'pagination' => [
                'total_rows' => (int)$totalRows,
                'total_pages' => ceil($totalRows / $limit),
                'current_page' => $page,
                'limit' => $limit
            ]
        ];

        Response::json(true, 200, "OK", $payload);
    }

    public function getJadwalAdmin($vars) {
        AdminAuthHelper::validate();
        $kodeAkses = $vars['kode_akses'] ?? null;
        $db = Database::getConnection();

        $stmtJadwal = $db->prepare("SELECT * FROM " . DB_TBL_PREFIX . "jadwal_kegiatan WHERE kode_akses = :kode_akses");
        $stmtJadwal->execute([':kode_akses' => $kodeAkses]); 
        $jadwal = $stmtJadwal->fetch(PDO::FETCH_ASSOC);

        if (!$jadwal) {
            Response::json(false, 404, "Jadwal tidak ditemukan.");
        }

        $stmtOpd = $db->prepare("SELECT nama_opd FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :kode_akses ORDER BY nama_opd ASC");
        $stmtOpd->execute([':kode_akses' => $kodeAkses]);
        $jadwal['target_opd'] = $stmtOpd->fetchAll(PDO::FETCH_COLUMN, 0);

        Response::json(true, 200, "OK", $jadwal);
    }

    public function generateJadwalToken($vars) {
        AdminAuthHelper::validate();
        $kodeAkses = $vars['kode_akses'] ?? null;
        if (!$kodeAkses) {
            Response::json(false, 400, "Kode akses tidak disediakan.");
        }
    
        $db = Database::getConnection();
    
        // Get schedule details
        $stmtJadwal = $db->prepare("SELECT * FROM " . DB_TBL_PREFIX . "jadwal_kegiatan WHERE kode_akses = :kode_akses");
        $stmtJadwal->execute([':kode_akses' => $kodeAkses]);
        $jadwal = $stmtJadwal->fetch(PDO::FETCH_ASSOC);
    
        if (!$jadwal) {
            Response::json(false, 404, "Jadwal tidak ditemukan.");
        }
    
        // Create JWT
        $config = require APP_PATH . '/config/config.php';
        $secretKey = $config['jwt_secret'];
        $issuedAt = time();
        
        // Set expiration to the end of the event day
        $eventDate = new DateTime($jadwal['tanggal'] . ' 23:59:59', new DateTimeZone('Asia/Jakarta'));
        $expirationTime = $eventDate->getTimestamp();
        
        $payload = [
            'iat' => $issuedAt, 'exp' => $expirationTime,
            'iss' => 'bais-pariaman-apps-jadwal',
            'data' => $jadwal
        ];
        $jwtToken = JWT::encode($payload, $secretKey, 'HS256');
        Response::json(true, 200, "Token jadwal berhasil dibuat", ['token' => $jwtToken]);
    }

    public function createJadwal() {
        AdminAuthHelper::validate();
        $input = json_decode(file_get_contents('php://input'), true);
        $db = Database::getConnection();

        $targetOpd = $input['target_opd'] ?? [];
        
        // Generate kode akses unik
        $kodeAkses = strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));

        try {
            $db->beginTransaction();

            $sqlJadwal = "INSERT INTO " . DB_TBL_PREFIX . "jadwal_kegiatan (kode_akses, judul, kategori, tanggal, jam_mulai, jam_selesai, koordinat, radius_meter, aktifkan_antrian, kv_sync_status, is_strict_time, is_strict_location, is_strict_opd) VALUES (:ka, :jd, :kat, :tgl, :jm, :js, :koord, :rad, :aa, 0, :ist, :isl, :iso)";
            $stmtJadwal = $db->prepare($sqlJadwal);
            $stmtJadwal->execute([
                ':ka' => $kodeAkses,
                ':jd' => $input['judul'] ?? '',
                ':kat' => $input['kategori'] ?? '',
                ':tgl' => $input['tanggal'] ?? '',
                ':jm' => $input['jam_mulai'] ?? '',
                ':js' => $input['jam_selesai'] ?? '',
                ':koord' => $input['koordinat'] ?? '',
                ':rad' => $input['radius_meter'] ?? 0,
                ':aa' => isset($input['aktifkan_antrian']) ? (int)$input['aktifkan_antrian'] : 0,
                ':ist' => $input['is_strict_time'] ?? 0,
                ':isl' => $input['is_strict_location'] ?? 0,
                ':iso' => $input['is_strict_opd'] ?? 0
            ]);

            // --- Simpan Target OPD dan Pre-seed data absensi dengan status ALPA ---
            if (!empty($targetOpd) && is_array($targetOpd)) {
                $stmtTarget = $db->prepare("INSERT INTO " . DB_TBL_PREFIX . "kegiatan_target_opd (kode_akses, nama_opd) VALUES (:ka, :opd)");
                foreach ($targetOpd as $opd) {
                    $stmtTarget->execute([':ka' => $kodeAkses, ':opd' => $opd]);
                }

                $placeholders = implode(',', array_fill(0, count($targetOpd), '?'));
                $sqlSeed = "INSERT INTO " . DB_TBL_PREFIX . "data_absensi (kode_akses, nip, nama_pegawai, opd, jabatan, kategori, status_verifikasi, status_kehadiran)
                            SELECT ?, nip, nama_pegawai, perangkat_daerah, jabatan, ?, 'ALPA', 'Alpa'
                            FROM " . DB_TBL_PREFIX . "data_pegawai
                            WHERE perangkat_daerah IN ($placeholders)";
                $paramsSeed = array_merge([$kodeAkses, $input['kategori'] ?? ''], $targetOpd);
                $stmtSeed = $db->prepare($sqlSeed);
                $stmtSeed->execute($paramsSeed);
            }

            $db->commit();

            // Sync ke Cloudflare KV setelah DB commit berhasil
            $payloadForKv = [
                'kode_akses' => $kodeAkses,
                'judul' => $input['judul'] ?? '',
                'kategori' => $input['kategori'] ?? '',
                'tanggal' => $input['tanggal'] ?? '',
                'jam_mulai' => $input['jam_mulai'] ?? '',
                'jam_selesai' => $input['jam_selesai'] ?? '',
                'koordinat' => $input['koordinat'] ?? '',
                'radius_meter' => $input['radius_meter'] ?? 0,
                'aktifkan_antrian' => $input['aktifkan_antrian'] ?? 0,
                'is_strict_time' => $input['is_strict_time'] ?? 0,
                'is_strict_location' => $input['is_strict_location'] ?? 0,
                'is_strict_opd' => $input['is_strict_opd'] ?? 0,
                'target_opd' => $targetOpd
            ];
            $syncSuccess = $this->syncJadwalToKv('POST', $payloadForKv, null, true);
            if ($syncSuccess) {
                $updateKvStmt = $db->prepare("UPDATE " . DB_TBL_PREFIX . "jadwal_kegiatan SET kv_sync_status = 1 WHERE kode_akses = :ka");
                $updateKvStmt->execute([':ka' => $kodeAkses]);
            }

            $message = "Jadwal berhasil dibuat.";
            if (!$syncSuccess) { $message .= " Gagal sinkronisasi ke cache."; }
            Response::json(true, 200, $message, ['kode_akses' => $kodeAkses]);

        } catch (\Exception $e) {
            $db->rollBack();
            error_log("[Jadwal] createJadwal gagal: " . $e->getMessage());
            Response::json(false, 500, "Server error. Silahkan hubungi BKPSDM Kota Pariaman.");
        }
    }

    public function updateJadwal($vars) {
        AdminAuthHelper::validate();
        $kodeAkses = $vars['kode_akses'] ?? null;
        $input = json_decode(file_get_contents('php://input'), true);
        $db = Database::getConnection();

        $targetOpd = $input['target_opd'] ?? [];

        try {
            $db->beginTransaction();

            // 1. Update tabel jadwal utama (kv_sync_status set to 0 first until sync succeeds)
            $sqlJadwal = "UPDATE " . DB_TBL_PREFIX . "jadwal_kegiatan SET judul=:jd, kategori=:kat, tanggal=:tgl, jam_mulai=:jm, jam_selesai=:js, koordinat=:koord, radius_meter=:rad, aktifkan_antrian=:aa, is_strict_time=:ist, is_strict_location=:isl, is_strict_opd=:iso, kv_sync_status = 0 WHERE kode_akses = :ka";
            $stmtJadwal = $db->prepare($sqlJadwal);
            $stmtJadwal->execute([
                ':jd' => $input['judul'] ?? '',
                ':kat' => $input['kategori'] ?? '',
                ':tgl' => $input['tanggal'] ?? '',
                ':jm' => $input['jam_mulai'] ?? '',
                ':js' => $input['jam_selesai'] ?? '',
                ':koord' => $input['koordinat'] ?? '',
                ':rad' => $input['radius_meter'] ?? 0,
                ':aa' => isset($input['aktifkan_antrian']) ? (int)$input['aktifkan_antrian'] : 0,
                ':ist' => $input['is_strict_time'] ?? 0,
                ':isl' => $input['is_strict_location'] ?? 0,
                ':iso' => $input['is_strict_opd'] ?? 0,
                ':ka' => $kodeAkses
            ]);

            // 2. Sinkronkan target OPD & kelola peserta ter-seed
            $stmtExisting = $db->prepare("SELECT nama_opd FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :ka");
            $stmtExisting->execute([':ka' => $kodeAkses]);
            $existingTargetOpds = $stmtExisting->fetchAll(PDO::FETCH_COLUMN, 0);

            $removedOpds = array_values(array_diff($existingTargetOpds, $targetOpd));
            $newOpds = array_values(array_diff($targetOpd, $existingTargetOpds));

            // Update tabel relasi target OPD
            $stmtDelTarget = $db->prepare("DELETE FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :ka");
            $stmtDelTarget->execute([':ka' => $kodeAkses]);

            if (!empty($targetOpd) && is_array($targetOpd)) {
                $stmtInsTarget = $db->prepare("INSERT INTO " . DB_TBL_PREFIX . "kegiatan_target_opd (kode_akses, nama_opd) VALUES (:ka, :opd)");
                foreach ($targetOpd as $opd) {
                    $stmtInsTarget->execute([':ka' => $kodeAkses, ':opd' => $opd]);
                }
            }

            // Hapus pre-seed unclocked yang OPD-nya dihapus dari target OPD (jangan hapus input manual/hadir)
            if (!empty($removedOpds)) {
                $placeholdersRem = implode(',', array_fill(0, count($removedOpds), '?'));
                $sqlDel = "DELETE FROM " . DB_TBL_PREFIX . "data_absensi WHERE kode_akses = ? AND waktu IS NULL AND (lokasi IS NULL OR lokasi = '' OR lokasi = '-') AND opd IN ($placeholdersRem)";
                $stmtDel = $db->prepare($sqlDel);
                $stmtDel->execute(array_merge([$kodeAkses], $removedOpds));
            }

            // Pre-seed pegawai untuk target OPD yang baru ditambahkan saja
            if (!empty($newOpds)) {
                $placeholdersNew = implode(',', array_fill(0, count($newOpds), '?'));
                $sqlSeed = "INSERT INTO " . DB_TBL_PREFIX . "data_absensi (kode_akses, nip, nama_pegawai, opd, jabatan, kategori, status_verifikasi, status_kehadiran)
                            SELECT ?, p.nip, p.nama_pegawai, p.perangkat_daerah, p.jabatan, ?, 'ALPA', 'Alpa'
                            FROM " . DB_TBL_PREFIX . "data_pegawai p
                            LEFT JOIN " . DB_TBL_PREFIX . "data_absensi a ON p.nip = a.nip AND a.kode_akses = ?
                            WHERE p.perangkat_daerah IN ($placeholdersNew) AND a.nip IS NULL";
                $paramsSeed = array_merge([$kodeAkses, $input['kategori'] ?? '', $kodeAkses], $newOpds);
                $stmtSeed = $db->prepare($sqlSeed);
                $stmtSeed->execute($paramsSeed);
            }

            $db->commit();

            // Sync ke Cloudflare KV setelah DB commit berhasil
            $payloadForKv = [
                'kode_akses' => $kodeAkses,
                'judul' => $input['judul'] ?? '',
                'kategori' => $input['kategori'] ?? '',
                'tanggal' => $input['tanggal'] ?? '',
                'jam_mulai' => $input['jam_mulai'] ?? '',
                'jam_selesai' => $input['jam_selesai'] ?? '',
                'koordinat' => $input['koordinat'] ?? '',
                'radius_meter' => $input['radius_meter'] ?? 0,
                'aktifkan_antrian' => $input['aktifkan_antrian'] ?? 0,
                'is_strict_time' => $input['is_strict_time'] ?? 0,
                'is_strict_location' => $input['is_strict_location'] ?? 0,
                'is_strict_opd' => $input['is_strict_opd'] ?? 0,
                'target_opd' => $targetOpd
            ];
            $syncSuccess = $this->syncJadwalToKv('PUT', $payloadForKv, $kodeAkses, true);
            if ($syncSuccess) {
                $updateKvStmt = $db->prepare("UPDATE " . DB_TBL_PREFIX . "jadwal_kegiatan SET kv_sync_status = 1 WHERE kode_akses = :ka");
                $updateKvStmt->execute([':ka' => $kodeAkses]);
            }

            $message = "Jadwal berhasil diperbarui.";
            if (!$syncSuccess) { $message .= " Gagal sinkronisasi ulang ke cache."; }
            Response::json(true, 200, $message);

        } catch (\Exception $e) {
            $db->rollBack();
            error_log("[Jadwal] updateJadwal gagal: " . $e->getMessage());
            Response::json(false, 500, "Server error. Silahkan hubungi BKPSDM Kota Pariaman.");
        }
    }

    public function deleteJadwal($vars) {
        AdminAuthHelper::validate();
        $kodeAkses = $vars['kode_akses'] ?? null;

        $db = Database::getConnection();
        try {
            $db->beginTransaction();

            // Hapus daftar target OPD
            $stmtTarget = $db->prepare("DELETE FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :ka");
            $stmtTarget->execute([':ka' => $kodeAkses]);

            // Ambil semua foto absensi terkait jadwal untuk dibersihkan dari server
            $stmtPhotos = $db->prepare("SELECT nama_file_foto FROM " . DB_TBL_PREFIX . "data_absensi WHERE kode_akses = :ka AND nama_file_foto IS NOT NULL AND nama_file_foto != '' AND nama_file_foto != '-' AND nama_file_foto != 'MANUAL_INPUT.jpg'");
            $stmtPhotos->execute([':ka' => $kodeAkses]);
            $photos = $stmtPhotos->fetchAll(PDO::FETCH_COLUMN, 0);

            // Hapus dari tabel jadwal utama
            $stmtJadwal = $db->prepare("DELETE FROM " . DB_TBL_PREFIX . "jadwal_kegiatan WHERE kode_akses = :ka");
            $stmtJadwal->execute([':ka' => $kodeAkses]);

            // Hapus data absensi terkait
            $stmtAbsen = $db->prepare("DELETE FROM " . DB_TBL_PREFIX . "data_absensi WHERE kode_akses = :ka");
            $stmtAbsen->execute([':ka' => $kodeAkses]);

            $db->commit();

            // Hapus file fisik foto jika transaksi database sukses
            foreach ($photos as $photoFile) {
                if (!preg_match('/^https?:\/\//i', $photoFile)) {
                    $filePath = __DIR__ . '/../../uploads/foto_absensi/' . $photoFile;
                    if (file_exists($filePath)) {
                        @unlink($filePath);
                    }
                }
            }

            // Lakukan sinkronisasi blocking untuk memastikan cache dihapus.
            $syncSuccess = $this->syncJadwalToKv('DELETE', null, $kodeAkses, true);

            $message = "Jadwal berhasil dihapus dari database.";
            if (!$syncSuccess) { $message .= " Namun, gagal menghapus dari cache."; }
            Response::json(true, 200, $message);

        } catch (\Exception $e) {
            $db->rollBack();
            error_log("[Jadwal] deleteJadwal gagal: " . $e->getMessage());
            Response::json(false, 500, "Server error. Silahkan hubungi BKPSDM Kota Pariaman.");
        }
    }

    public function syncKvCache($vars) {
        AdminAuthHelper::validate();
        $db = Database::getConnection();
        $kodeAkses = $vars['kode_akses'] ?? null;

        if (!$kodeAkses) {
            Response::json(false, 400, "Kode akses wajib diisi.");
            return;
        }

        // 1. Ambil data jadwal terbaru dari DB untuk memastikan data di KV adalah yang paling mutakhir.
        $stmtJadwal = $db->prepare("SELECT kode_akses, judul, kategori, tanggal, jam_mulai, jam_selesai, koordinat, radius_meter, aktifkan_antrian, is_strict_time, is_strict_location, is_strict_opd FROM " . DB_TBL_PREFIX . "jadwal_kegiatan WHERE kode_akses = :kode_akses");
        $stmtJadwal->bindParam(':kode_akses', $kodeAkses);
        $stmtJadwal->execute();
        $jadwal = $stmtJadwal->fetch(PDO::FETCH_ASSOC);

        if (!$jadwal) {
            Response::json(false, 404, "Jadwal dengan kode akses $kodeAkses tidak ditemukan di database.");
            return;
        }

        // Ambil target OPD
        $stmtOpd = $db->prepare("SELECT nama_opd FROM " . DB_TBL_PREFIX . "kegiatan_target_opd WHERE kode_akses = :kode_akses ORDER BY nama_opd ASC");
        $stmtOpd->execute([':kode_akses' => $kodeAkses]);
        $jadwal['target_opd'] = $stmtOpd->fetchAll(PDO::FETCH_COLUMN, 0);

        // 2. Siapkan payload untuk dikirim ke worker.
        $payloadForKv = $jadwal;

        // 3. Trigger a BLOCKING sync process and wait for the result.
        $syncSuccess = $this->syncJadwalToKv('PUT', $payloadForKv, $kodeAkses, true);

        if ($syncSuccess) {
            try {
                $stmt = $db->prepare("UPDATE " . DB_TBL_PREFIX . "jadwal_kegiatan SET kv_sync_status = 1 WHERE kode_akses = :kode_akses");
                $stmt->execute([':kode_akses' => $kodeAkses]);
                Response::json(true, 200, "Cache berhasil disinkronkan dengan Cloudflare KV.");
            } catch (\Exception $e) {
                // This is an edge case where the sync worked but the DB update failed.
                error_log("[Jadwal] syncKvCache gagal update status: " . $e->getMessage());
                Response::json(false, 500, "Sinkronisasi berhasil, tetapi status cache gagal diperbarui. Server error. Silahkan hubungi BKPSDM Kota Pariaman.");
            }
        } else {
            Response::json(false, 503, "Gagal menyinkronkan cache. Cloudflare KV mungkin sedang sibuk atau tidak dapat dijangkau. Coba lagi nanti.");
        }
    }

    /**
     * Menjalankan permintaan ke Cloudflare Worker untuk menyinkronkan data jadwal.
     * Berjalan dalam mode "fire-and-forget".
     *
     * @param string $method Metode HTTP (POST, PUT, DELETE).
     * @param array|null $payload Data yang akan dikirim (untuk POST/PUT).
     * @param string|null $kodeAkses Kode akses untuk URL (untuk PUT/DELETE).
     */
    private function syncJadwalToKv($method, $payload = null, $kodeAkses = null, $waitForResponse = false) {
        $config = require APP_PATH . '/config/config.php';
        $workerUrl = $config['worker_url'] ?? null;
        $workerSecret = $config['worker_secret'] ?? null;

        if (!$workerUrl || !$workerSecret) {
            error_log("[Jadwal KV Sync] Gagal: Konfigurasi Worker URL/secret tidak ada.");
            return;
        } 

        $url = rtrim($workerUrl, '/') . '/api/jadwal';
        if (($method === 'PUT' || $method === 'DELETE') && $kodeAkses) {
            $url .= '/' . $kodeAkses;
        }

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json',
            'X-Worker-Secret: ' . $workerSecret
        ]);

        if ($waitForResponse) {
            curl_setopt($ch, CURLOPT_TIMEOUT, 5); // Tunggu hingga 5 detik
        } else {
            // Mode fire-and-forget: timeout sangat singkat.
            curl_setopt($ch, CURLOPT_TIMEOUT_MS, 500);
        }

        if ($payload !== null && ($method === 'POST' || $method === 'PUT')) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        }

        $responseBody = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErrorNo = curl_errno($ch);
        $curlErrorMsg = curl_error($ch);

        if ($waitForResponse) {
            if ($curlErrorNo === 0 && $httpCode >= 200 && $httpCode < 300) {
                return true; // Sukses
            }
            error_log("[Blocking Jadwal KV Sync] Gagal untuk kode akses $kodeAkses. HTTP Code: $httpCode, cURL Error: $curlErrorMsg");
            return false; // Gagal
        } elseif ($curlErrorNo !== 0 && $curlErrorNo !== CURLE_OPERATION_TIMEDOUT) {
            error_log("[Fire-and-forget Jadwal KV Sync] cURL error untuk kode akses $kodeAkses: " . $curlErrorMsg);
        }
    }

}
