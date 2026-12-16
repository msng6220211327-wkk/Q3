// 環境変数とPrismaの設定用の関数を読み込む
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

// データベースの設計ファイルと接続先を指定する
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  engine: "classic",
  datasource: {
    url: env("DATABASE_URL"),
  },
});