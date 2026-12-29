// Port acak dari rentang sempit bisa bertabrakan dengan tes lain yang jalan berdekatan,
// sehingga server gagal listen dan tes melaporkan "server did not start" secara acak.
// Biarkan OS memilih port bebas, lalu baca nomornya dari server.
import net from 'node:net';

export function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Batas tunggu pesan WebSocket: runner CI bisa lambat, 4 detik terlalu ketat.
export const WS_TIMEOUT_MS = 15000;
