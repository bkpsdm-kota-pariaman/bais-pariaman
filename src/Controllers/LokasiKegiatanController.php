<?php
// src/Controllers/LokasiKegiatanController.php

namespace App\Controllers;

use App\Helpers\Response;
use App\Helpers\Database;
use App\Helpers\AdminAuthHelper;
use PDO;

class LokasiKegiatanController {

    // Nama tabel diminta eksplisit oleh user, tidak memakai DB_TBL_PREFIX.
    const TABLE = 'bais_lokasi_kegiatan';

    public function listLokasi() {
        AdminAuthHelper::validate();
        $db = Database::getConnection();
        $stmt = $db->query("SELECT id, nama_lokasi, lat, lng FROM " . self::TABLE . " ORDER BY nama_lokasi ASC, id ASC");
        Response::json(true, 200, "OK", $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function createLokasi() {
        AdminAuthHelper::validate();
        $input = json_decode(file_get_contents('php://input'), true) ?: [];

        $nama = trim((string)($input['nama_lokasi'] ?? ''));
        $lat = $input['lat'] ?? null;
        $lng = $input['lng'] ?? null;

        $error = $this->validatePayload($nama, $lat, $lng);
        if ($error !== null) {
            Response::json(false, 400, $error);
            return;
        }

        $db = Database::getConnection();
        $stmtCheck = $db->prepare("SELECT COUNT(*) FROM " . self::TABLE . " WHERE nama_lokasi = ?");
        $stmtCheck->execute([$nama]);
        if ($stmtCheck->fetchColumn() > 0) {
            Response::json(false, 409, "Nama lokasi sudah ada.");
            return;
        }

        $stmt = $db->prepare("INSERT INTO " . self::TABLE . " (nama_lokasi, lat, lng) VALUES (?, ?, ?)");
        if ($stmt->execute([$nama, $lat, $lng])) {
            Response::json(true, 200, "Lokasi kegiatan berhasil ditambahkan.");
        } else {
            Response::json(false, 500, "Gagal menambahkan lokasi kegiatan ke database.");
        }
    }

    public function updateLokasi($vars) {
        AdminAuthHelper::validate();
        $id = $vars['id'] ?? null;
        if (empty($id) || !ctype_digit((string)$id)) {
            Response::json(false, 400, "ID lokasi tidak valid.");
            return;
        }

        $input = json_decode(file_get_contents('php://input'), true) ?: [];
        $nama = trim((string)($input['nama_lokasi'] ?? ''));
        $lat = $input['lat'] ?? null;
        $lng = $input['lng'] ?? null;

        $error = $this->validatePayload($nama, $lat, $lng);
        if ($error !== null) {
            Response::json(false, 400, $error);
            return;
        }

        $db = Database::getConnection();

        $stmtExists = $db->prepare("SELECT COUNT(*) FROM " . self::TABLE . " WHERE id = ?");
        $stmtExists->execute([(int)$id]);
        if ($stmtExists->fetchColumn() == 0) {
            Response::json(false, 404, "Lokasi kegiatan tidak ditemukan.");
            return;
        }

        $stmtDup = $db->prepare("SELECT COUNT(*) FROM " . self::TABLE . " WHERE nama_lokasi = ? AND id != ?");
        $stmtDup->execute([$nama, (int)$id]);
        if ($stmtDup->fetchColumn() > 0) {
            Response::json(false, 409, "Nama lokasi sudah ada.");
            return;
        }

        $stmt = $db->prepare("UPDATE " . self::TABLE . " SET nama_lokasi = ?, lat = ?, lng = ? WHERE id = ?");
        if ($stmt->execute([$nama, $lat, $lng, (int)$id])) {
            Response::json(true, 200, "Lokasi kegiatan berhasil diperbarui.");
        } else {
            Response::json(false, 500, "Gagal memperbarui lokasi kegiatan.");
        }
    }

    public function deleteLokasi($vars) {
        AdminAuthHelper::validate();
        $id = $vars['id'] ?? null;
        if (empty($id) || !ctype_digit((string)$id)) {
            Response::json(false, 400, "ID lokasi tidak valid.");
            return;
        }

        $db = Database::getConnection();
        $stmt = $db->prepare("DELETE FROM " . self::TABLE . " WHERE id = ?");
        $stmt->execute([(int)$id]);

        if ($stmt->rowCount() === 0) {
            Response::json(false, 404, "Lokasi kegiatan tidak ditemukan.");
            return;
        }
        Response::json(true, 200, "Lokasi kegiatan berhasil dihapus.");
    }

    /**
     * Validasi nama + koordinat. Mengembalikan pesan error atau null bila valid.
     */
    private function validatePayload($nama, $lat, $lng) {
        if ($nama === '') {
            return "Nama lokasi wajib diisi.";
        }
        if (mb_strlen($nama) > 255) {
            return "Nama lokasi maksimal 255 karakter.";
        }
        if ($lat === null || $lng === null || $lat === '' || $lng === '') {
            return "Koordinat lokasi wajib diisi.";
        }
        if (!is_numeric($lat) || !is_numeric($lng)) {
            return "Koordinat lokasi harus berupa angka.";
        }
        $latF = (float)$lat;
        $lngF = (float)$lng;
        if ($latF < -90 || $latF > 90) {
            return "Latitude harus di antara -90 dan 90.";
        }
        if ($lngF < -180 || $lngF > 180) {
            return "Longitude harus di antara -180 dan 180.";
        }
        return null;
    }
}
