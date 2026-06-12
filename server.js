const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const express = require('express');
const qrcode = require('qrcode-terminal');

const app = express();
app.use(express.json());

let sock = null;

async function hubungkanKeWhatsApp() {
  // Menyimpan sesi login di dalam folder 'auth_session'
  const { state, saveCreds } = await useMultiFileAuthState('auth_session');

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false // Kita handle manual agar tampil rapi
  });

  // Dengarkan perubahan status koneksi
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    // Jika sistem memunculkan QR Code, cetak langsung di terminal VS Code kamu
    if (qr) {
      console.log('\n=== SILAKAN SCAN QR CODE DI BAWAH INI ===\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const alasan = lastDisconnect?.error?.output?.statusCode;
      console.log(`Koneksi terputus karena kode: ${alasan}. Mencoba menghubungkan ulang...`);
      hubungkanKeWhatsApp();
    } else if (connection === 'open') {
      console.log('\n====================================');
      console.log('STATUS: WhatsApp Gateway (Baileys) SIAP!');
      console.log('====================================\n');
    }
  });

  // Simpan kredensial otomatis setiap kali selesai scan atau interaksi
  sock.ev.on('creds.update', saveCreds);
}

// Endpoint API untuk ditembak dari Laravel
app.post('/api/kirim-wa', async (req, res) => {
  const { nomor_hp, pesan } = req.body;

  if (!sock) {
    return res.status(500).json({ status: 'error', message: 'Gateway belum siap.' });
  }

  try {
    // Format nomor HP ke standar internasional (62xxxx)
    let formattedPhone = nomor_hp;
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '62' + formattedPhone.slice(1);
    }
    const whatsappId = `${formattedPhone}@s.whatsapp.net`;

    // Jalankan perintah kirim pesan tanpa browser
    await sock.sendMessage(whatsappId, { text: pesan });

    console.log(`[SUKSES] Pesan terkirim ke ${nomor_hp}`);
    return res.json({ status: 'success', message: 'Pesan berhasil dikirim!' });

  } catch (error) {
    console.error(`[GAGAL] Gagal kirim ke ${nomor_hp}:`, error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
});

// Jalankan server jembatan di Port 3000
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server Jembatan WA berjalan di http://localhost:${PORT}`);
  hubungkanKeWhatsApp();
});