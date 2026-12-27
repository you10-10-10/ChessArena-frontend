// TEST ONLY. Stands in for Supabase Auth's /auth/v1/user inside the throwaway test network.
import fs from 'node:fs';
import https from 'node:https';

const users = {
  'white.player.token': '11111111-1111-4111-8111-111111111111',
  'black.player.token': '22222222-2222-4222-8222-222222222222',
};

https.createServer({ cert: fs.readFileSync('/certs/cert.pem'), key: fs.readFileSync('/certs/key.pem') }, (req, res) => {
  const id = users[(req.headers.authorization || '').replace('Bearer ', '')];
  res.writeHead(id ? 200 : 403, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(id ? { id, email_confirmed_at: '2024-01-01T00:00:00Z' } : {}));
}).listen(443);
