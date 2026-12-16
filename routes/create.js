// リクエストを受け付けるルーターと必要な道具を準備する
var express = require("express");
var router = express.Router();

const { prisma, required, questionFields } = require("./common");

// GET：質問の投稿画面を表示する
router.get("/", function (req, res, next) {
  res.render("create");
});

// POST：入力を確認して質問を保存する
router.post("/", async function (req, res, next) {
  try {
    // フォームの入力を確認し、3つの値を取り出す
    const { title, sentence, category } = questionFields(req.body);
    const name = required(req.body.name, "投稿者名");
    // 投稿日時はデータベースの現在時刻を使う
    await prisma.ask.create({
      data: {
        title: title,
        sentence: sentence,
        category: category,
        name: name,
        ownerId: req.user.id, // ログイン中の人を質問者として記録する
      },
    });
    // 保存後は一覧に戻る
    res.redirect(303, "/");
  } catch (error) {
    next(error);
  }
});

// このルーターをapp.jsで使えるようにする
module.exports = router;
