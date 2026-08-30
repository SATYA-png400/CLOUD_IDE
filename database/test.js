import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://postgres:mysecretpassword@localhost:5432/postgres?schema=public' }
  }
});
async function main() {
  const subs = await prisma.submission.findMany({ orderBy: { createdAt: 'desc' }, take: 5 });
  console.log(subs);
}
main().finally(() => prisma.$disconnect());
