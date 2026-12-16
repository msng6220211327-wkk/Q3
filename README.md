# 授業質問・解決 Q&A サイト

学生が質問を投稿し、回答や検索ができるWebアプリです。

## 公開アプリを開く

**[Q&Aサイトをブラウザで開く](https://q3-questions.onrender.com/)**

このアプリはNode.js、Express、PostgreSQLで動作します。GitHubの「Code」からソースコードを確認できます。

## 主な機能

- 質問の投稿、一覧、詳細、編集、削除
- 回答の投稿と削除
- キーワード・カテゴリ・解決状態による検索
- ユーザー登録とログイン
- ベストアンサー、いいね、通知

## ローカルで起動する場合

PostgreSQLを用意し、`.env` に `DATABASE_URL` を設定してください。その後、次のコマンドを実行します。

```bash
npm ci
npx prisma db push
npm start
```

公開用の設定は `render.yaml` にあります。
