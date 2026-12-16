// リクエストを受け付けるルーターと必要な道具を準備する
var express = require("express");
var router = express.Router();

const { prisma, parseId, questionFields } = require("./common");

// GET：自分の質問を読み込んで編集画面を表示する
router.get("/", async function (req, res, next) {
  try {
    const id = parseId(req.query.id);
    const ask = await prisma.ask.findUniqueOrThrow({ where: { id: id, ownerId: req.user.id } });
    res.render("update", { ask: ask });
  } catch (error) {
    next(error);
  }
});

// POST：編集内容を確認して自分の質問を更新する
router.post("/", async function (req, res, next) {
  try {
    const id = parseId(req.body?.id);
    const { title, sentence, category } = questionFields(req.body);
    await prisma.ask.update({
      where: { id: id, ownerId: req.user.id }, // 自分の質問だけを更新する
      data: {
        title: title,
        sentence: sentence,
        category: category,
      },
    });
    res.redirect(303, "/detail/" + id);
  } catch (error) {
    next(error);
  }
});

// このルーターをapp.jsで使えるようにする
module.exports = router;
