import { buildServer } from '../server.mjs';

const server = buildServer(
  process.env.TURSO_URL,
  process.env.TURSO_TOKEN
);

export default async function handler(req, res) {
  await new Promise((resolve, reject) => {
    server.emit('request', req, res);
    res.on('finish', resolve);
    res.on('error', reject);
  });
}
