// リクエストを受け付けるルーターと必要な道具を準備する
var express = require("express");
var router = express.Router();

const { prisma, text, required, parseId } = require("./common");

// 一覧と検索で共通の処理。まず検索条件をまとめる
async function list(req, res) {
  const keyword = text(req.body?.keyword);
  const category = text(req.body?.category);
  const state = text(req.body?.state);
  const popular = req.body?.order === "popular";
  const where = {};
  if (state === "open" || state === "closed") where.resolved = state === "closed";
  if (category) where.category = category;
  if (keyword) {
    const contains = keyword.replace(/[\\%_]/g, "\\$&");
    // タイトルか本文にキーワードを含む質問を探す
    where.OR = [{ title: { contains: contains } }, { sentence: { contains: contains } }];
  }
  // 通常は新しい順。回答数順を選んだ場合は回答数を優先する
  const orderBy = [{ createdAt: "desc" }, { id: "desc" }];
  if (popular) {
    orderBy.unshift({ answers: { _count: "desc" } });
  }

  // 条件に合う質問と回答数を取得して並べる
  const ask = await prisma.ask.findMany({
    where: where,
    include: { _count: { select: { answers: true } } },
    orderBy: orderBy,
  });
  res.render("index", {
    ask: ask,
    keyword: keyword,
    category: category,
    state: state,
    popular: popular,
  });
}

// GET：質問一覧を表示する
router.get("/", list);
// POST：検索結果を表示する
router.post("/search", list);

// GET：質問の詳細と、その質問への回答を表示する
router.get("/detail/:id", async function (req, res, next) {
  try {
    const id = parseId(req.params.id);
    const ask = await prisma.ask.findUniqueOrThrow({
      where: { id: id },
      include: {
        best: true,
        answers: {
          orderBy: { id: "asc" },
          include: {
            _count: { select: { likes: true } },
            likes: { where: { userId: req.user?.id || -1 } }
          }
        }
      }
    });
    res.render("detail", { ask: ask });
  } catch (error) {
    next(error);
  }
});

// POST：質問に回答を追加する
router.post("/answer", async function (req, res, next) {
  try {
    const askId = parseId(req.body?.askId);
    const name = required(req.body.name, "回答者名");
    const sentence = required(req.body.sentence, "回答内容");
    await prisma.answer.create({
      data: {
        askId: askId,
        name: name,
        sentence: sentence,
        ownerId: req.user.id,
      },
    });
    res.redirect(303, "/detail/" + askId + "#answers");
  } catch (error) {
    next(error);
  }
});

// POST：自分の回答を削除する
router.post("/answer/delete", async function (req, res, next) {
  try {
    const id = parseId(req.body?.id);
    const answer = await prisma.answer.delete({ where: { id: id, ownerId: req.user.id } });
    res.redirect(303, "/detail/" + answer.askId + "#answers");
  } catch (error) {
    next(error);
  }
});

// POST：自分の質問を解決済み・未解決に切り替える
router.post("/status", async function (req, res, next) {
  try {
    const id = parseId(req.body?.id);
    const resolved = req.body.resolved === "true";
    await prisma.ask.update({ where: { id: id, ownerId: req.user.id }, data: { resolved: resolved } });
    res.redirect(303, "/detail/" + id);
  } catch (error) {
    next(error);
  }
});

// POST：ベストアンサーを選ぶ
router.post("/best", async function (req, res, next) {
  try {
    const answerId = parseId(req.body?.id);
    // 回答から質問を特定し、ログイン中の質問者だけに選択を許可する
    const { askId } = await prisma.answer.findFirstOrThrow({
      where: { id: answerId, question: { ownerId: req.user.id } }
    });
    await prisma.best.upsert({
      where: { askId: askId },
      create: { askId: askId, answerId: answerId },
      update: { answerId: answerId },
    });
    res.redirect(303, "/detail/" + askId + "#answers");
  } catch (error) {
    next(error);
  }
});

// POST：いいねを付ける、または取り消す
router.post("/like", async function (req, res, next) {
  try {
    const answerId = parseId(req.body?.id);
    const { askId } = await prisma.answer.findUniqueOrThrow({ where: { id: answerId } });
    const vote = { userId: req.user.id, answerId: answerId };
    if (req.body.action === "remove") {
      await prisma.vote.deleteMany({ where: vote });
    } else {
      await prisma.vote.createMany({ data: [vote], skipDuplicates: true });
    }
    res.redirect(303, "/detail/" + askId + "#answer-" + answerId);
  } catch (error) {
    next(error);
  }
});

// このルーターをapp.jsで使えるようにする
module.exports = router;
