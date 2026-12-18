import 'dotenv/config';
import app from './app.js';
import prisma from './lib/prisma.js';

const PORT = Number(process.env.PORT || 5000);

async function start() {
  try {
    await prisma.$connect();
    console.log('Connected to PostgreSQL via Prisma');
    app.listen(PORT, () => {
      console.log(`ThinkPrep / ExaBoost API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
