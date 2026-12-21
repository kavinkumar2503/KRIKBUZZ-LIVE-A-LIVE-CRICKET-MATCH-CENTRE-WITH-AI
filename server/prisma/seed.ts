import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const DEMO_MATCH_ID = 'demo';
export const TEAM_A = 'India XI';
export const TEAM_B = 'Australia XI';

async function main() {
  // 1. Seed always-live demo match
  await prisma.match.upsert({
    where: { id: DEMO_MATCH_ID },
    update: {},
    create: {
      id: DEMO_MATCH_ID,
      name: `${TEAM_A} vs ${TEAM_B} — T20 Live`,
      status: 'live',
      format: 'T20',
      oversPerInnings: Number(process.env.SIMULATOR_OVERS_PER_INNINGS || 20),
      currentCycle: 1,
      currentInnings: 1,
      teamA: TEAM_A,
      teamB: TEAM_B,
      battingTeam: TEAM_A,
      bowlingTeam: TEAM_B,
    },
  });

  // 2. Seed development admin from env vars (only when configured)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin12345';
  const adminName = process.env.ADMIN_NAME || 'Krikbuzz Admin';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: adminName,
      role: 'admin',
      passwordHash: adminHash,
    },
    create: {
      email: adminEmail,
      name: adminName,
      role: 'admin',
      passwordHash: adminHash,
    },
  });

  // 3. Seed demo fan account for easy local testing
  const fanEmail = (process.env.DEMO_FAN_EMAIL || 'fan@krikbuzz.live').toLowerCase().trim();
  const fanPassword = process.env.DEMO_FAN_PASSWORD || 'password123';
  const fanName = process.env.DEMO_FAN_NAME || 'Cricket Fan';

  const fanHash = await bcrypt.hash(fanPassword, 10);
  await prisma.user.upsert({
    where: { email: fanEmail },
    update: {},
    create: {
      email: fanEmail,
      name: fanName,
      role: 'fan',
      passwordHash: fanHash,
    },
  });

  console.log('Seed complete:');
  console.log(`  - Match: ${DEMO_MATCH_ID} (${TEAM_A} vs ${TEAM_B})`);
  console.log(`  - Admin: ${adminEmail}`);
  console.log(`  - Demo Fan: ${fanEmail}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

