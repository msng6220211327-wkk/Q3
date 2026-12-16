// リクエストを受け付けるルーターと必要な道具を準備する
var express = require("express");
var router = express.Router();

const { randomBytes, createHash, timingSafeEqual } = require("node:crypto");
const scrypt = require("node:util").promisify(require("node:crypto").scrypt);
const error = require("http-errors");
const { prisma, required, parseId } = require("./common");
// ログイン用のCookieと、パスワードなどをハッシュ化する処理を準備する
const cookie = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" };
function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}
function derive(password, salt) {
  return scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 67108864 });
}

// 自分の質問に届いた他の人の回答を通知の対象にする
function notifications(ownerId) {
  return { question: { ownerId: ownerId }, NOT: { ownerId: ownerId } };
}

// ミドルウェア：送信元とログイン状態を確認し、未読の通知を数える
router.use(async function (req, res, next) {
  res.locals.user = null;
  res.locals.unread = 0;
  if (req.method === "POST" && (req.get("sec-fetch-site") === "cross-site" ||
      (req.get("origin") && URL.parse(req.get("origin"))?.host !== req.get("host"))))
    throw error(403, "送信元を確認できません。");
  if (req.cookies.q3sid) {
    req.digest = digest(req.cookies.q3sid);
    const session = await prisma.session.findUnique({
      where: { digest: req.digest },
      include: { user: { select: { id: true, username: true } } }
    });
    if (session && session.expires > new Date()) {
      req.user = res.locals.user = session.user;
      const where = notifications(req.user.id);
      where.readAt = null;
      res.locals.unread = await prisma.answer.count({ where: where });
    }
  }
  next();
});

// GET：ログイン画面と新規登録画面を表示する
router.get("/login", function (req, res, next) {
  res.render("login", { register: false });
});
router.get("/register", function (req, res, next) {
  res.render("login", { register: true });
});

// 新規登録とログインで入力内容を確認する
async function authenticate(req, res) {
  const username = required(req.body?.username, "ユーザー名");
  const password = req.body.password;
  if (username.length > 40 || typeof password !== "string" || password.trim().length < 8 || password.length > 128)
    throw error(400, "ユーザー名は40文字以内、パスワードは8〜128文字で入力してください。");
  let user;
  // 新規登録ではパスワードをハッシュ化して保存する
  if (req.path === "/register") {
    const salt = randomBytes(16).toString("hex");
    const hash = await derive(password, salt);
    try {
      user = await prisma.user.create({ data: { username: username, passwordHash: salt + ":" + hash.toString("hex") } });
    } catch (err) {
      if (err.code === "P2002") throw error(409, "このユーザー名は使用されています。");
      throw err;
    }
  } else {
    // ログインでは入力したパスワードが登録済みのものと合うか確認する
    user = await prisma.user.findUnique({ where: { username: username } });
    const [salt, hash] = (user?.passwordHash || "dummy:").split(":");
    const actual = await derive(password, salt);
    if (!user || !timingSafeEqual(actual, Buffer.from(hash, "hex")))
      throw error(401, "ユーザー名またはパスワードが違います。");
  }
  // ログイン状態を7日間保存する（セッションの作成）
  const token = randomBytes(32).toString("hex");
  const maxAge = 7 * 86400000;
  await prisma.session.deleteMany({ where: { OR: [{ expires: { lte: new Date() } }, { digest: req.digest || "" }] } });
  await prisma.session.create({ data: { digest: digest(token), userId: user.id, expires: new Date(Date.now() + maxAge) } });
  res.cookie("q3sid", token, Object.assign({}, cookie, { maxAge: maxAge }));
  res.redirect(303, "/");
}
// POST：新規登録とログインの送信を受け付ける
router.post(["/register", "/login"], authenticate);

// ミドルウェア：ログインが必要な操作を制限する
router.use(function (req, res, next) {
  if (req.user || req.path === "/search" || (req.method === "GET" && (req.path === "/" || req.path.startsWith("/detail/")))) return next();
  if (req.method === "GET") return res.redirect("/login");
  next(error(401, "ログインしてください。"));
});

// POST：セッションとCookieを消してログアウトする
router.post("/logout", async function (req, res, next) {
  await prisma.session.deleteMany({ where: { digest: req.digest } });
  res.clearCookie("q3sid", cookie);
  res.redirect(303, "/");
});

// GET：通知の一覧を表示する
router.get("/notifications", async function (req, res, next) {
  const answers = await prisma.answer.findMany({
    where: notifications(req.user.id), include: { question: true }, orderBy: { id: "desc" }
  });
  res.render("notifications", { answers: answers });
});

// POST：自分の通知を既読にする
router.post("/notifications/read", async function (req, res, next) {
  const id = parseId(req.body?.id);
  const where = notifications(req.user.id);
  where.id = id;
  await prisma.answer.update({
    where: where,
    data: { readAt: new Date() },
  });
  res.redirect(303, "/notifications");
});
// このルーターをapp.jsで使えるようにする
module.exports = router;
