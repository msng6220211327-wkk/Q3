// データベースへの接続とカテゴリを準備する
const { PrismaClient } = require("@prisma/client");
const createError = require("http-errors");
const prisma = new PrismaClient();
const categories = ["授業", "課外活動", "その他"];

// 文字の前後の空白を取る
function text(value) {
  if (typeof value === "string") return value.trim();
  return "";
}

// 必須項目に入力があるか確認する
function required(value, label) {
  const result = text(value); //textが呼び出される
  if (!result || result.includes("\0")) throw createError(400, label + "を正しく入力してください。");
  return result;
}

// IDが正しい番号か確認する
function parseId(value) {
  const id = Number(value);
  if (!["string", "number"].includes(typeof value) || !/^[1-9]\d*$/.test(value) || id > 2147483647)
    throw createError(400, "IDが正しくありません。");
  return id;
}

// 質問の投稿と編集で使う入力チェック
function questionFields(body = {}) {
  const title = required(body.title, "タイトル"); //タイトルが正しく入力されているか確認する
  const sentence = required(body.sentence, "質問内容"); //質問内容が正しく入力されているか確認する
  const category = text(body.category); //カテゴリを文字列として整える
  if (!categories.includes(category)) throw createError(400, "カテゴリを選択してください。");
  return { title: title, sentence: sentence, category: category }; //確認済みのデータをオブジェクトとして返す
}

// ほかのファイルでも使えるようにする
module.exports = { prisma, categories, text, required, parseId, questionFields };
