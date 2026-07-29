const prisma = require('./prisma');

async function main() {
  await prisma.user.upsert({
    where: { email: 'user@example.com' },
    update: {
      password: 'userpass123',
    },
    create: {
      email: 'user@example.com',
      password: 'userpass123',
      role: 'user',
    },
  });

  console.log('Dummy data berhasil diperbarui!');
}

main()
  .catch((e) => console.error(e))
  .finally(async () => await prisma.$disconnect());