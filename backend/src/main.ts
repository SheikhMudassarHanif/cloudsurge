import { createApp } from './app.module';

async function main() {
  const { app } = await createApp(process.env.DB_PATH ?? 'portal.db');
  await app.listen(4000, '127.0.0.1'); // reachable from this machine only
  console.log('API listening on http://127.0.0.1:4000');
}
void main();
