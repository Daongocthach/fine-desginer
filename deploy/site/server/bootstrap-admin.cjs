/**
 * Tạo tài khoản quản trị đầu tiên cho bản cài tại nhà máy.
 *
 * Chạy trong container server (install.sh gọi):
 *   FINE_ADMIN_USERNAME=admin FINE_ADMIN_PASSWORD=... node site/bootstrap-admin.cjs
 *
 * - Chỉ tạo khi database chưa có user ADMIN nào đang ACTIVE; nếu đã có thì bỏ qua
 *   (chạy lại an toàn, không đổi mật khẩu của ai).
 * - Không dùng prisma seed: seed tạo dữ liệu demo với mật khẩu cố định.
 */
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,100}$/;

async function main() {
  const username = String(process.env.FINE_ADMIN_USERNAME || 'admin').trim();
  const password = String(process.env.FINE_ADMIN_PASSWORD || '');
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error('FINE_ADMIN_USERNAME: 3-100 ký tự chữ, số, . _ -');
  }
  if (password.length < 10 || password.length > 72) {
    throw new Error('FINE_ADMIN_PASSWORD phải dài 10-72 ký tự');
  }

  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.count({
      where: { role: 'ADMIN', status: 'ACTIVE' },
    });
    if (existing > 0) {
      console.log(`Đã có ${existing} tài khoản ADMIN, bỏ qua bước tạo admin.`);
      return;
    }
    const role = await prisma.accessRole.findUnique({ where: { code: 'ADMIN' } });
    if (!role) {
      throw new Error('Chưa có role ADMIN: migration chưa chạy đủ');
    }
    const taken = await prisma.user.findUnique({ where: { username } });
    if (taken) {
      throw new Error(`Username "${username}" đã tồn tại nhưng không phải ADMIN đang hoạt động`);
    }
    await prisma.user.create({
      data: {
        username,
        displayName: 'Site Administrator',
        role: 'ADMIN',
        status: 'ACTIVE',
        passwordHash: await bcrypt.hash(password, 12),
      },
    });
    console.log(`Đã tạo tài khoản quản trị "${username}".`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`[bootstrap-admin] ${error.message}`);
  process.exit(1);
});
