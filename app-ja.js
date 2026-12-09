'use strict';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['','月','火','水','木','金','土'];
let api,user,data,tab='compare',draft=[],dirty=false,people=[],chosen=new Set(),comparison=[],groupId='',members=[],search='',filter='',length=1,only=false,checkedAt='';
let mutation=false,authReady=false,authUserId=null;
const fmt=x=>x?new Date(x).toLocaleString('ja',{hour12:false}):'未確認';
function notice(text,error=false){const n=$('#notice');n.textContent=text;n.className=error?'error':'';n.hidden=false;}
function hideNotice(){$('#notice').hidden=true;}
async function rpc(action,params={}){const {data:d,error}=await api.rpc('P126Action',{p_action:action,p_data:params});if(error)throw error;return d;}
async function run(fn,button){if(mutation)return;mutation=true;if(button)button.disabled=true;try{await fn();}catch(e){notice(e.message||'操作に失敗しました，しばらくして再試行してください。',true);}finally{mutation=false;if(button)button.disabled=false;}}
function openModal(html){$('#modal-content').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();}
function closeModal(){$('#modal').close();}
function group(){return data.groups.find(g=>g.GroupID===groupId);}
function stamp(){return `<span class="badge ${data.timetable.ConfirmedAt?'':'warn'}">${data.timetable.ConfirmedAt?'確認済み':'未確認'}</span>`;}
function safeLeave(){return !dirty||confirm('未保存の変更があります，破棄しますか？');}
async function refresh(){data=await rpc('state');draft=structuredClone(data.slots);dirty=false;}
async function load(){data=await rpc('bootstrap');draft=structuredClone(data.slots);dirty=false;$('#auth').hidden=true;$('#workspace').hidden=false;$('#account').innerHTML=`<span>${esc(user.email)}</span> <button data-act="logout">ログアウト</button>`;if(data.profile.DisplayName==='尚未設定姓名')tab='profile';await showTab(tab);}
async function showTab(next){tab=next;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 if(tab==='compare'){people=await rpc('people');const valid=new Set(people.map(p=>p.UserID));chosen=new Set([...chosen].filter(id=>valid.has(id)));comparison=[];renderCompare();}
 if(tab==='timetable')renderTimetable();if(tab==='profile')renderProfile();if(tab==='groups'){if(!group())groupId=data.groups[0]?.GroupID||'';await renderGroups();}
}
function periodLabel(p){const v=data.periods.find(x=>x.Period===p);return `第${p}時限${v?.StartTime?`<small>${esc(v.StartTime.slice(0,5))}<br>${esc(v.EndTime.slice(0,5))}</small>`:''}`;}
function table(cell){let s='<div class="table-wrap"><table><thead><tr><th>時限</th>'+days.slice(1).map(d=>`<th>${d}</th>`).join('')+'</tr></thead><tbody>';for(let p=1;p<=12;p++){s+=`<tr><th>${periodLabel(p)}</th>`;for(let d=1;d<=6;d++)s+=cell(d,p);s+='</tr>';}return s+'</tbody></table></div>';}
function renderTimetable(){
 $('#content').innerHTML=`<div class="toolbar"><div><h2>私の時間割</h2><p class="muted">セルを選択して編集，連続する時限をまとめて設定できます。${dirty?' · 未保存の変更あり':''}</p></div><div class="row"><button data-act="clear" class="danger">時間割をクリア</button><button data-act="save-draft">下書き保存</button><button class="primary" data-act="save-confirm">保存して確認済みにする</button></div></div><div class="row">${dirty?'<span class="badge warn">編集中，未保存</span>':stamp()}<small>最終保存：${fmt(data.timetable.UpdatedAt)}　最終確認：${fmt(data.timetable.ConfirmedAt)}</small></div>`+
 table((d,p)=>{const s=draft.find(s=>s.Day===d&&s.Period===p);return `<td class="${s?'slot-filled':''}"><button data-act="slot" data-day="${d}" data-period="${p}" aria-label="${days[d]}第${p}時限 ${esc(s?.Title||'予定を追加')}">${s?`${esc(s.Title)}<small>${esc(s.Room)||'教室未入力'}</small>`:'＋'}</button></td>`;})+`<p class="hint">空欄は確認後にのみ空き時間になります。下書き保存すると確認が解除されます；授業がない場合も，空の時間割を確認できます。</p>`;
}
function editSlot(day,period){const s=draft.find(s=>s.Day===day&&s.Period===period);openModal(`<h2>${days[day]} · 時限の編集</h2><form id="slot-form"><input type="hidden" name="day" value="${day}"><div class="row"><label>開始時限<select name="start">${periodOptions(period)}</select></label><label>終了時限<select name="end">${periodOptions(period)}</select></label></div><label>種類<select name="kind"><option value="course">授業</option><option value="other" ${s?.Kind==='other'?'selected':''}>その他の固定予定</option></select></label><label>授業名／予定<input name="title" required maxlength="100" value="${esc(s?.Title)}"></label><label>教室／場所<input name="room" maxlength="100" value="${esc(s?.Room)}"></label><p class="muted">範囲内の既存の予定を置き換えます。適用後は，時間割を保存してください。</p><button class="primary" type="submit">時間割に適用</button><button type="button" data-act="remove-slots" class="danger">選択時限をクリア</button></form>`);}
function periodOptions(p){return Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i+1===p?'selected':''}>第${i+1}時限</option>`).join('');}
function applySlots(remove=false){const f=new FormData($('#slot-form')),d=+f.get('day'),a=+f.get('start'),b=+f.get('end');if(a>b)throw Error('終了時限は開始時限以降にしてください');if(!remove&&!String(f.get('title')).trim())throw Error('授業名を入力／予定');draft=draft.filter(s=>s.Day!==d||s.Period<a||s.Period>b);if(!remove)for(let p=a;p<=b;p++)draft.push({Day:d,Period:p,Kind:f.get('kind'),Title:f.get('title').trim(),Room:f.get('room').trim()});dirty=true;closeModal();renderTimetable();}
function renderProfile(){const p=data.profile;$('#content').innerHTML=`<div class="card narrow"><h2>P126 時間割プロフィール</h2><p class="muted">ここでは P126 時間割用の名前と所属を編集します，共通アカウントは変更されません。教員／学生の区別による管理権限の付与はありません。</p><form id="profile-form"><label>名前<input name="name" maxlength="80" required value="${p.DisplayName==='尚未設定姓名'?'':esc(p.DisplayName)}"></label><label>学科／所属<input name="department" maxlength="120" value="${esc(p.Department)}"></label><label>区分<select name="identity"><option value="student" ${p.Identity==='student'?'selected':''}>学生</option><option value="teacher" ${p.Identity==='teacher'?'selected':''}>教員</option><option value="other" ${p.Identity==='other'?'selected':''}>その他</option></select></label><button type="submit" class="primary">プロフィールを保存</button></form><hr><p class="muted">SBI Lab 共通アカウントを使用しています。パスワード変更はすべての共通プロジェクトに反映されます。</p>${accountLink('account','アカウント設定／パスワード変更（P130）')}</div>`;}
async function renderGroups(){const g=group();members=g?await rpc('members',{group_id:g.GroupID}):[];
 $('#content').innerHTML=`<div class="toolbar"><div><h2>私のグループ</h2><p class="muted">一つの時間割で，複数グループに参加できます。</p></div><div class="row"><button data-act="join">招待コード入力</button><button class="primary" data-act="create-group">グループを作成</button></div></div><div class="layout"><aside class="card"><h3>グループ一覧</h3><div class="group-list">${data.groups.map(x=>`<button data-act="select-group" data-id="${x.GroupID}" class="${g?.GroupID===x.GroupID?'selected':''}">${esc(x.Name)}<small> · ${x.OwnerID===user.id?'所有者':x.Role==='admin'?'管理者':'メンバー'}</small></button>`).join('')||'<p class="muted">参加グループなし</p>'}</div></aside><section class="card">${g?`<h2>${esc(g.Name)}</h2><p>${esc(g.Description)}</p><label><input id="share-details" type="checkbox" ${g.ShareDetails?'checked':''}> このグループに授業名と教室を共有</label><p class="muted">未選択時は予定の有無のみ共有します。複数の共通グループがある場合，いずれかで許可すると詳細を閲覧できます。</p><div class="row">${g.Role==='admin'?'<button data-act="rename-group">グループ編集</button><button data-act="invite">招待コードを発行</button><button data-act="revoke">招待コードを無効化</button>':''}${g.OwnerID===user.id?'<button class="danger" data-act="delete-group">グループ削除</button>':'<button class="danger" data-act="leave">グループ退出</button>'}</div><div id="invite-output"></div><h3 style="margin-top:24px">メンバー · ${members.length} 人</h3>${members.map(m=>`<div class="member"><div><strong>${esc(m.DisplayName)}</strong> <span class="badge">${g.OwnerID===m.UserID?'所有者':m.Role==='admin'?'管理者':'メンバー'}</span><small>${esc(m.Department)} · ${m.ConfirmedAt?'確認済み '+fmt(m.ConfirmedAt):'時間割未確認'}</small></div><div class="row">${g.OwnerID===user.id&&m.UserID!==user.id?`<button data-act="role" data-id="${m.UserID}" data-role="${m.Role==='admin'?'member':'admin'}">${m.Role==='admin'?'管理権限を解除':'管理者に設定'}</button>`:''}${g.Role==='admin'&&m.UserID!==user.id&&m.UserID!==g.OwnerID&&(g.OwnerID===user.id||m.Role!=='admin')?`<button class="danger" data-act="remove-member" data-id="${m.UserID}">削除</button>`:''}</div></div>`).join('')}`:'<div class="empty">グループを作成，または教員／学生から招待コードを受け取ってください。</div>'}</section></div>`;
}
function visiblePeople(){return people.filter(p=>(!filter||p.GroupIDs.includes(filter))&&`${p.DisplayName} ${p.Department}`.toLowerCase().includes(search.toLowerCase()));}
function renderPicker(){const shown=visiblePeople();$('#people').innerHTML=shown.map(p=>`<label class="person"><input type="checkbox" data-person="${p.UserID}" ${chosen.has(p.UserID)?'checked':''}><span>${esc(p.DisplayName)}${p.UserID===user.id?'（自分）':''}<small>${esc(p.Department)} · ${p.ConfirmedAt?'確認済み':'未確認'}</small></span></label>`).join('')||'<p class="muted">一致する人がいません</p>';$('#selected-count').textContent=`選択済み ${chosen.size} 人`;}
function renderCompare(){if(filter&&!data.groups.some(g=>g.GroupID===filter))filter='';$('#content').innerHTML=`<div class="toolbar"><div><h2>共通の空き時間を検索</h2><p class="muted">メンバーを選び，時限ごとの空き時間と、予定を確認できます。</p></div><button data-act="reload-people">再読み込み</button></div><div class="layout"><aside class="card"><h3>参加者</h3><label>グループ<select id="group-filter"><option value="">すべての共通グループ</option>${data.groups.map(g=>`<option value="${g.GroupID}" ${filter===g.GroupID?'selected':''}>${esc(g.Name)}</option>`).join('')}</select></label><label>名前で検索／学科<input id="person-search" value="${esc(search)}" placeholder="キーワードを入力"></label><div class="row"><button data-act="select-visible">表示中の全員を選択</button><button data-act="clear-selection">クリア</button></div><div id="people" class="people"></div><p id="selected-count" class="muted"></p><button class="primary" data-act="compare">比較する</button></aside><section><div class="card row spread"><label style="margin:0">必要な連続時限数 <select id="duration" style="display:inline-block;width:auto;margin:0">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${length===i+1?'selected':''}>${i+1} 時限</option>`).join('')}</select></label><label style="margin:0"><input id="only-free" type="checkbox" ${only?'checked':''}> 全員が空いている時間を強調</label></div><div class="legend">予定ありの割合：0% 全員空き <i aria-hidden="true" style="width:90px;background:linear-gradient(to right,white,#900024);border:1px solid #aaa"></i> 100% 全員予定あり　／　斜線：未確認の人がいます</div><div id="compare-output"></div></section></div>`;renderPicker();renderResults();}
function renderResults(){if(!comparison.length){$('#compare-output').innerHTML=table(()=>'<td><button disabled>—</button></td>')+'<p class="hint">メンバーを選び次を押してください「比較する」。未確認の空欄は，空き時間に含まれません。</p>';return;}
 const windows=P126Compare.windows(comparison,length),matched=new Set();windows.forEach(w=>{for(let p=w.start;p<=w.end;p++)matched.add(`${w.day}-${p}`);});
 $('#compare-output').innerHTML=`<div class="summary"><strong>${comparison.length} 人 · 候補数 ${windows.length} 件・連続 ${length} 時限の開始候補</strong><small style="display:block">比較日時：${esc(checkedAt)}。時間割変更後は再度比較してください；連続時限には休憩を含む場合があります，実際の時間をご確認ください。</small>${comparison.some(p=>!p.ConfirmedAt)?'<div>時間割未確認の人がいます。</div>':''}</div>`+table((d,p)=>{const c=P126Compare.cell(comparison,d,p);const match=matched.has(`${d}-${p}`);const busy=(c.total-c.free-c.unknown)/c.total,rgb=[144,0,36].map(v=>Math.round(255+(v-255)*busy)),lum=rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),ink=lum[0]*.2126+lum[1]*.7152+lum[2]*.0722>.179?'black':'white';return `<td style="background-color:rgb(${rgb.join(',')});${c.unknown?'background-image:repeating-linear-gradient(135deg,transparent 0 8px,#8884 8px 10px);':''}${c.free===c.total?'box-shadow:inset 0 0 0 2px #504545;':''}" class="cell ${c.state} ${match?'match':''} ${only&&!match?'dim':''}"><button style="background:transparent;color:${ink}" data-act="detail" data-day="${d}" data-period="${p}">${c.unknown?`${c.free}/${c.total} 空き<small style="color:inherit">${c.unknown} 人未確認</small>`:c.free===c.total?'全員空き':c.free===0?'全員予定あり':`${c.free}/${c.total} 空き`}</button></td>`;})+`<div class="result-list">${windows.map(w=>`<button data-act="detail" data-day="${w.day}" data-period="${w.start}">${days[w.day]} ${w.start}${w.end!==w.start?'–'+w.end:''}時限</button>`).join('')}</div>`;
}
function detail(d,p){const c=P126Compare.cell(comparison,d,p);openModal(`<h2>${days[d]} · 第${p}時限</h2>${c.rows.map(r=>`<div class="detail-row"><span><strong>${esc(r.person.DisplayName)}</strong><small style="display:block">最終確認：${fmt(r.person.ConfirmedAt)}</small></span><span>${r.status==='busy'?'予定あり':r.status==='free'?'空き':'未確認'}${r.slot?`<small style="display:block">${esc(r.slot.Title??'詳細非公開')}<br>${esc(r.slot.Room)}</small>`:''}</span></div>`).join('')}`);}
function groupForm(edit=false){const g=edit?group():null;openModal(`<h2>${edit?'編集':'作成'}グループ</h2><form id="group-form" data-edit="${edit}"><label>グループ名<input name="name" maxlength="80" required value="${esc(g?.Name)}"></label><label>説明<textarea name="description" maxlength="500">${esc(g?.Description)}</textarea></label><button class="primary" type="submit">${edit?'保存':'グループを作成'}</button></form>`);}
function accountLink(kind,label){
 const base=window.P126_CONFIG?.accountCenterUrl ?? window.P126_ACCOUNT_CENTER_DEFAULT;
 if(!base)return `<span class="muted">${esc(label)}（未設定 P130 URL）</span>`;
 try{const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password)throw Error();
 url.search='';url.hash='';if(!url.pathname.endsWith('/'))url.pathname+='/';
 if(kind==='forgot')url.pathname+='forgot-password.html';
 return `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
 }catch{return '<span class="muted">P130 URL設定エラー，管理者にお問い合わせください。</span>';}
}
function hidePassword(){const input=$('#password');input.type='password';$('#toggle-password').textContent='パスワードを表示';$('#toggle-password').setAttribute('aria-pressed','false');}
async function authenticate(){
 if(!api)throw Error('接続未設定，管理者にお問い合わせください。');
 const email=$('#email').value.trim(),password=$('#password').value;
 if(!email||!$('#email').checkValidity())throw Error('有効な値を入力してください： Email');
 if(!password)throw Error('パスワードを入力');
 hidePassword();
 const result=await api.auth.signInWithPassword({email,password});
 if(result.error)throw result.error;
 $('#password').value='';
 user=result.data.user;authUserId=user.id;await load();notice('ログインしました。');
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.matches('.close')){closeModal();return;}if(b.dataset.tab){run(async()=>{if(tab==='timetable'&&b.dataset.tab!==tab&&!safeLeave())return;if(dirty){await refresh();}await showTab(b.dataset.tab);},b);return;}
 const act=b.dataset.act;if(!act)return;run(async()=>{
 if(act==='logout'){if(!safeLeave())return;const r=await api.auth.signOut({scope:'local'});if(r.error)throw r.error;location.reload();}
 if(act==='slot')editSlot(+b.dataset.day,+b.dataset.period);
 if(act==='remove-slots')applySlots(true);
 if(act==='clear'&&confirm('時間割をクリアしますか？保存すると反映されます。')){draft=[];dirty=true;renderTimetable();}
 if(act==='save-draft'||act==='save-confirm'){if(act==='save-confirm'&&!confirm('時間割の入力完了を確認しますか？空欄はすべて空き時間になります。'))return;await rpc('save_timetable',{revision:data.timetable.Revision,slots:draft,confirmed:act==='save-confirm'});await refresh();renderTimetable();notice('保存しました。');}
 if(act==='create-group')groupForm();if(act==='rename-group')groupForm(true);
 if(act==='select-group'){groupId=b.dataset.id;await renderGroups();}
 if(act==='join')openModal('<h2>グループに参加</h2><form id="join-form"><label>招待コード<input name="code" required maxlength="32" autocomplete="off" placeholder="貼り付け：32文字の招待コード"></label><p class="muted">参加すると，予定の有無がメンバーに共有されます；授業名と教室は初期設定で非公開です。</p><button type="submit" class="primary">グループに参加</button></form>');
 if(act==='invite'){if(!confirm('有効期間7日の新コードを発行しますか？以前のコードは無効になります。'))return;const r=await rpc('invite',{group_id:groupId});$('#invite-output').innerHTML=`<p class="muted">コピーしてメンバーに共有してください。コードの表示は一度だけです，有効期限 ${fmt(r.expires_at)}。</p><div class="code">${esc(r.code)}</div>`;}
 if(act==='revoke'&&confirm('全招待コードを無効にしますか？既存メンバーには影響しません。')){await rpc('revoke_invites',{group_id:groupId});$('#invite-output').innerHTML='';notice('無効にしました。');}
 if(act==='role'){await rpc('set_role',{group_id:groupId,user_id:b.dataset.id,role:b.dataset.role});await renderGroups();}
 if(act==='remove-member'&&confirm('このメンバーを削除しますか？本人の時間割は保持されます。')){await rpc('remove_member',{group_id:groupId,user_id:b.dataset.id});await renderGroups();}
 if((act==='leave'||act==='delete-group')&&confirm(act==='leave'?'退出しますか？自分の時間割は保持されます。':'グループと参加関係を削除しますか？全員の時間割は保持されます。')){await rpc(act==='leave'?'leave':'delete_group',{group_id:groupId});await refresh();groupId='';await showTab('groups');}
 if(act==='reload-people'){await refresh();await showTab('compare');}
 if(act==='select-visible'){visiblePeople().forEach(p=>chosen.add(p.UserID));comparison=[];renderPicker();renderResults();}
 if(act==='clear-selection'){chosen.clear();comparison=[];renderPicker();renderResults();}
 if(act==='compare'){if(!chosen.size)throw Error('一人以上選択してください');comparison=await rpc('compare',{user_ids:[...chosen]});checkedAt=new Date().toLocaleString('ja');renderResults();}
 if(act==='detail')detail(+b.dataset.day,+b.dataset.period);
 },b);
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;run(async()=>{
 if(f.id==='login-form')await authenticate();
 if(f.id==='slot-form')applySlots();
 if(f.id==='profile-form'){const v=Object.fromEntries(new FormData(f));if(!v.name.trim())throw Error('名前を入力してください');await rpc('profile',v);await refresh();renderProfile();notice('保存しました，次に開いてください：「私の時間割」。');}
 if(f.id==='group-form'){const v=Object.fromEntries(new FormData(f));if(f.dataset.edit==='true'){await rpc('rename_group',{...v,group_id:groupId});}else{const r=await rpc('create_group',v);groupId=r.group_id;}closeModal();await refresh();await renderGroups();}
 if(f.id==='join-form'){const r=await rpc('join',Object.fromEntries(new FormData(f)));groupId=r.group_id;closeModal();await refresh();await renderGroups();notice('参加しました。');}
 },f.querySelector('[type=submit]'));});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.person){t.checked?chosen.add(t.dataset.person):chosen.delete(t.dataset.person);comparison=[];renderPicker();renderResults();}
 if(t.id==='group-filter'){filter=t.value;renderPicker();}
 if(t.id==='duration'){length=+t.value;renderResults();}
 if(t.id==='only-free'){only=t.checked;renderResults();}
 if(t.id==='share-details')run(async()=>{try{await rpc('share',{group_id:groupId,share:t.checked});await refresh();await renderGroups();notice('共有設定を更新しました。');}catch(e){t.checked=!t.checked;throw e;}});
});
document.addEventListener('input',e=>{if(e.target.id==='person-search'){search=e.target.value;renderPicker();}});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
async function start(){const c=window.P126_CONFIG;if(!c||!c.supabaseUrl||c.supabaseUrl.includes('YOUR_')||!c.supabaseAnonKey||c.supabaseAnonKey.includes('YOUR_')){notice('サイト未設定：手順に従って作成してください： config.js。',true);$('#config-note').textContent='設定後にログインできます；登録とパスワード管理はこちら： P130。';$('#login-form').querySelector('[type=submit]').disabled=true;return;}if(!window.supabase)throw Error('ログイン機能を読み込めませんでした，接続を確認して再読み込みしてください。');
 api=window.supabase.createClient(c.supabaseUrl,c.supabaseAnonKey,{auth:{storageKey:'p126-auth-token',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 api.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){user=null;authUserId=null;data=null;draft=[];comparison=[];chosen.clear();dirty=false;closeModal();$('#workspace').hidden=true;$('#auth').hidden=false;$('#account').innerHTML='';}if(authReady&&event==='SIGNED_IN'&&session?.user?.id!==authUserId)setTimeout(()=>{if(session.user.id!==authUserId)run(async()=>{user=session.user;authUserId=user.id;await load();});},0);});
 const {data:s,error}=await api.auth.getSession();if(error)throw error;if(s.session){user=s.session.user;authUserId=user.id;await load();}authReady=true;
}
$('#account-links').innerHTML=accountLink('signup','アカウントをお持ちでない方？こちらへ P130 登録')+' · '+accountLink('forgot','パスワードを忘れた方')+' · '+accountLink('account','アカウント設定');
$('#toggle-password').addEventListener('click',()=>{const input=$('#password'),show=input.type==='password';input.type=show?'text':'password';$('#toggle-password').textContent=show?'パスワードを隠す':'パスワードを表示';$('#toggle-password').setAttribute('aria-pressed',String(show));});
window.addEventListener('pagehide',hidePassword);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePassword();});
// Legacy verification/recovery links belong to P130; do not consume or forward credentials.
const callbackHash=new URLSearchParams(location.hash.slice(1)),callbackQuery=new URLSearchParams(location.search);
const legacyCallback=['access_token','refresh_token','type','error','error_description'].some(k=>callbackHash.has(k))||['code','token_hash','error_description'].some(k=>callbackQuery.has(k));
if(legacyCallback){history.replaceState(null,'',location.pathname);notice('旧形式の認証／再設定リンクです。こちらへ P130 アカウント操作を行ってください；再設定メールをもう一度申請してください。',true);}
start().catch(e=>notice(e.message,true));
