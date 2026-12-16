// リクエストを受け付けるルーターと必要な道具を準備する
var express = require("express");
var router = express.Router();

const { prisma, parseId } = require("./common");

// POST：自分の質問をIDで指定して削除する
router.post("/", async function (req, res, next) {
  try {
    const id = parseId(req.body?.id);
    // 外部キーの onDelete: Cascade により関連する回答も削除される
    await prisma.ask.delete({
      where: { id: id, ownerId: req.user.id },
    });
    res.redirect(303, "/");
  } catch (error) {
    next(error);
  }
});

// このルーターをapp.jsで使えるようにする
module.exports = router;
