const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const express = require('express');
const qrcode = require('qrcode-terminal');
const cors = require('cors'); // Tambahan: Import CORS

const app = express();
app.use(express.json());
app.use(cors()); // Tambahan: Izinkan HP fisik mengakses server Node.js ini

let sock = null;

async function hubungkanKeWhatsApp() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_session');

  sock = makeWASocket({
    auth: state,
    printQRInTerminal: false 
  });

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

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

  sock.ev.on('creds.update', saveCreds);
}

// Endpoint API untuk ditembak dari Laravel
app.post('/api/kirim-wa', async (req, res) => {
  const { nomor_hp, pesan } = req.body;

  if (!sock) {
    return res.status(500).json({ status: 'error', message: 'Gateway belum siap.' });
  }

  try {
    let formattedPhone = nomor_hp;
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '62' + formattedPhone.slice(1);
    }
    const whatsappId = `${formattedPhone}@s.whatsapp.net`;

    await sock.sendMessage(whatsappId, { text: pesan });

    console.log(`[SUKSES] Pesan terkirim ke ${nomor_hp}`);
    return res.json({ status: 'success', message: 'Pesan berhasil dikirim!' });

  } catch (error) {
    console.error(`[GAGAL] Gagal kirim ke ${nomor_hp}:`, error);
    return res.status(500).json({ status: 'error', message: error.message });
  }
});

// Endpoint untuk mengecek apakah nomor terdaftar di WA
app.get('/api/check-number', async (req, res) => {
    const { number } = req.query;

    if (!number) {
        return res.status(400).json({ status: false, message: 'Nomor HP harus diisi' });
    }

    try {
        let formattedNumber = number;
        if (formattedNumber.startsWith('0')) {
            formattedNumber = '62' + formattedNumber.slice(1);
        }
        
        const jid = `${formattedNumber}@s.whatsapp.net`;

        if (!sock) {
            return res.status(500).json({ status: false, message: 'Koneksi WhatsApp Baileys belum siap' });
        }

        const [result] = await sock.onWhatsApp(jid);

        if (result && result.exists) {
            return res.json({ 
                status: true, 
                message: 'Nomor terdaftar di WhatsApp',
                jid: result.jid 
            });
        } else {
            return res.json({ 
                status: false, 
                message: 'Nomor TIDAK terdaftar di WhatsApp' 
            });
        }
    } catch (error) {
        console.error(error);
        return res.status(500).json({ status: false, message: 'Gagal mengecek nomor' });
    }
});

// PORT DISAMAKAN KE 8001 AGAR REAK-NATIVE BISA TERKONEKSI OTOMATIS
const PORT = 8001;
app.listen(PORT, () => {
  console.log(`Server Jembatan WA berjalan di http://localhost:${PORT}`);
  hubungkanKeWhatsApp();
});