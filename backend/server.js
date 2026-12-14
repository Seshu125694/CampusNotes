const env = require('./config/env');
const { prepareApp } = require('./app');

async function start() {
  const app = await prepareApp();
  app.listen(env.port, () => {
    console.log(`CampusNotes API running on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start CampusNotes backend:', err);
  process.exit(1);
});
