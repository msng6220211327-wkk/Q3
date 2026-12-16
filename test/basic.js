// 一時サーバーの全操作を同じトランザクションに入れ、最後にロールバックする
const assert = require('node:assert/strict');
const common = require('../routes/common');
const db = common.prisma;
const rollback = new Error('rollback');

// テスト用のサーバーを起動する
async function check(tx) {
  common.prisma = tx;
  const app = require('../app');
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  // ブラウザの代わりにリクエストを送り、結果を確認する
  let cookie = "";
  async function request(path, body, status = body ? 303 : 200) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      headers: {cookie}, redirect: 'manual', method: body ? 'POST' : 'GET',
      body: body ? new URLSearchParams(body) : undefined
    });
    if (response.headers.has("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
    const html = await response.text();
    assert.equal(response.status, status, path);
    return html;
  }
  try {
    // 新規登録と質問の投稿を試す
    const title = 'QA-' + Date.now();
    const fields = { title, name:'テスト', sentence:'質問'+title, category:'授業' };
    await request('/');
    await request('/login');
    await request('/register');
    await request('/create',fields,401);
    const credentials = {username:title,password:'local-test-only'};
    await request('/register',credentials);
    const owner = cookie;
    assert.match(await request('/create'), /質問タイトル/);
    await request('/create', {...fields, name:' '}, 400);
    await request('/create', fields);
    const {id} = await tx.ask.findFirstOrThrow({where:{title}});
    const detail = '/detail/' + id;
    await request('/create', {...fields, title:title+'別',category:'その他'});
    const other = await tx.ask.findFirstOrThrow({where:{title:title+'別'}});
    const list = await request('/');
    assert(list.indexOf('href="/detail/'+other.id+'"') < list.indexOf('href="'+detail+'"'));
    // 質問の編集と検索、解決状態の切り替えを試す
    assert((await request('/update?id='+id)).includes(title));
    await request('/update', {...fields,id,title:' '},400);
    await request('/update', {...fields,id,title:'編集'+title,category:'課外活動'});
    assert((await request('/search',{keyword:fields.sentence,category:'課外活動'},200)).includes('全 1 件'));
    assert((await request('/search',{keyword:'編集'+title},200)).includes('全 1 件'));
    assert((await request('/search',{keyword:title,category:'授業'},200)).includes('条件に一致'));
    await request('/status',{id,resolved:'true'});
    assert((await request('/search',{keyword:title,state:'closed'},200)).includes('全 1 件'));
    await request('/status',{id,resolved:'false'});
    // 別のユーザーで他人の質問を変更できないか確認する
    cookie = '';
    await request('/register',{...credentials,username:title+'B'});
    const respondent = cookie;
    await request('/update',{...fields,id},404);
    await request('/delete',{id},404);
    await request('/status',{id,resolved:'true'},404);
    // 回答の投稿と表示を確認する
    await request('/answer',{askId:id,name:' ',sentence:'a'},400);
    for (const sentence of ['回答A','回答B']) await request('/answer',{askId:id,name:'回答者',sentence});
    const page = await request(detail);
    assert(page.includes('回答A') && page.includes('回答B') && page.includes('confirm('));
    assert(!(await request('/detail/'+other.id)).includes('回答A'));
    const first = await tx.answer.findFirstOrThrow({where:{askId:id,sentence:'回答A'}});
    const second = await tx.answer.findFirstOrThrow({where:{askId:id,sentence:'回答B'}});
    await request('/best',{id:first.id},404);
    await request('/notifications/read',{id:first.id},404);
    cookie = owner;
    await request('/answer/delete',{id:first.id},404);
    // 回答数順の並びと通知の既読・未読を確認する
    const sorted = await request('/search',{keyword:title,order:'popular'},200);
    assert(sorted.indexOf('href="'+detail+'"') < sorted.indexOf('href="/detail/'+other.id+'"'));
    assert((await request('/notifications')).includes('未読 2'));
    await request('/notifications/read',{id:first.id});
    assert((await request('/notifications')).includes('未読 1'));
    // ベストアンサーの変更といいねの重複防止を確認する
    await request('/best',{id:first.id});
    await request('/best',{id:second.id});
    assert.equal((await request(detail)).split('★ ベストアンサー').length,2);
    await request('/like',{id:first.id});
    await request('/like',{id:first.id});
    assert.equal(await tx.vote.count({where:{answerId:first.id}}),1);
    await request('/like',{id:first.id,action:'remove'});
    assert.equal(await tx.vote.count({where:{answerId:first.id}}),0);
    // 回答の削除、ログアウト、再ログインと質問の削除を試す
    cookie = respondent;
    await request('/answer/delete',{id:first.id});
    cookie = owner;
    await request('/logout',{});
    cookie = owner;
    await request('/delete',{id},401);
    await request(detail);
    await request('/login',credentials);
    assert.equal(await tx.answer.count({where:{askId:id}}),1);
    await request('/delete',{id});
    assert.equal(await tx.answer.count({where:{askId:id}}),0);
    await request(detail,null,404);
    await request('/detail/bad',null,400);
    await request('/detail/'+other.id);
  } finally {
    server.close();
  }
  // テストで行った変更を取り消す
  throw rollback;
}

db.$transaction(check,{timeout:30000}).catch(err=>{
  if(err!==rollback) throw err;
  console.log('基本・発展機能テスト成功・ロールバック完了');
}).finally(()=>db.$disconnect());
