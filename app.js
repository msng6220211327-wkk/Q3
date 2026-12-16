// アプリに必要な道具を読み込む
var createError = require('http-errors');
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');

// 各ページの処理を読み込む
var indexRouter = require('./routes/index');
var usersRouter = require('./routes/users');
var createRouter = require('./routes/create');
var deleteRouter = require('./routes/delete');
var updateRouter = require('./routes/update');

// Expressでアプリを作る
var app = express();
// 全画面で使うカテゴリと日付の表示方法を設定する
app.locals.categories = require('./routes/common').categories;
app.locals.formatDate = function (date) {
  return date.toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo', dateStyle: 'medium', timeStyle: 'short'
  });
};

// 画面を作るためにEJSを使う設定
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// ミドルウェアの設定（アクセス記録、フォームやCookieの読み取り、CSSの配信）
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// URLに応じて処理を振り分ける。最初にログイン状態を確認する
app.use('/', usersRouter);
app.use('/', indexRouter);

app.use('/create', createRouter);
app.use('/delete', deleteRouter);
app.use('/update', updateRouter);
app.use('/users', usersRouter);

// どのURLにも当てはまらなければ404エラーにする
app.use(function(req, res, next) {
  next(createError(404));
});

// エラーの種類に合わせてメッセージを表示する
app.use(function(err, req, res, next) {
  const missing = ['P2025', 'P2003'].includes(err.code);
  let status = err.status || 500;
  if (missing) status = 404;
  let message = err.message;
  if (status === 404) message = '指定された質問・回答またはページが見つかりません。';
  if (status >= 500) {
    console.error(err);
    message = '処理に失敗しました。時間をおいて再度お試しください。';
  }
  res.status(status).render('error', { status: status, message: message });
});

// 起動ファイルからアプリを使えるようにする
module.exports = app;
