'use strict';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['','Mon','Tue','Wed','Thu','Fri','Sat'];
let api,user,data,tab='compare',draft=[],dirty=false,people=[],chosen=new Set(),comparison=[],groupId='',members=[],search='',filter='',length=1,only=false,checkedAt='';
let mutation=false,authReady=false,authUserId=null;
const fmt=x=>x?new Date(x).toLocaleString('en',{hour12:false}):'Unconfirmed';
function notice(text,error=false){const n=$('#notice');n.textContent=text;n.className=error?'error':'';n.hidden=false;}
function hideNotice(){$('#notice').hidden=true;}
async function rpc(action,params={}){const {data:d,error}=await api.rpc('P126Action',{p_action:action,p_data:params});if(error)throw error;return d;}
async function run(fn,button){if(mutation)return;mutation=true;if(button)button.disabled=true;try{await fn();}catch(e){notice(e.message||'Action failed，Please try again later。',true);}finally{mutation=false;if(button)button.disabled=false;}}
function openModal(html){$('#modal-content').innerHTML=html;if(!$('#modal').open)$('#modal').showModal();}
function closeModal(){$('#modal').close();}
function group(){return data.groups.find(g=>g.GroupID===groupId);}
function stamp(){return `<span class="badge ${data.timetable.ConfirmedAt?'':'warn'}">${data.timetable.ConfirmedAt?'Confirmed complete':'Not confirmed complete'}</span>`;}
function safeLeave(){return !dirty||confirm('You have unsaved changes，Discard them？');}
async function refresh(){data=await rpc('state');draft=structuredClone(data.slots);dirty=false;}
async function load(){data=await rpc('bootstrap');draft=structuredClone(data.slots);dirty=false;$('#auth').hidden=true;$('#workspace').hidden=false;$('#account').innerHTML=`<span>${esc(user.email)}</span> <button data-act="logout">Sign out</button>`;if(data.profile.DisplayName==='尚未設定姓名')tab='profile';await showTab(tab);}
async function showTab(next){tab=next;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 if(tab==='compare'){people=await rpc('people');const valid=new Set(people.map(p=>p.UserID));chosen=new Set([...chosen].filter(id=>valid.has(id)));comparison=[];renderCompare();}
 if(tab==='timetable')renderTimetable();if(tab==='profile')renderProfile();if(tab==='groups'){if(!group())groupId=data.groups[0]?.GroupID||'';await renderGroups();}
}
function periodLabel(p){const v=data.periods.find(x=>x.Period===p);return `Period ${p} ${v?.StartTime?`<small>${esc(v.StartTime.slice(0,5))}<br>${esc(v.EndTime.slice(0,5))}</small>`:''}`;}
function table(cell){let s='<div class="table-wrap"><table><thead><tr><th>Period</th>'+days.slice(1).map(d=>`<th>${d}</th>`).join('')+'</tr></thead><tbody>';for(let p=1;p<=12;p++){s+=`<tr><th>${periodLabel(p)}</th>`;for(let d=1;d<=6;d++)s+=cell(d,p);s+='</tr>';}return s+'</tbody></table></div>';}
function renderTimetable(){
 $('#content').innerHTML=`<div class="toolbar"><div><h2>My timetable</h2><p class="muted">Select a cell to edit，Set several consecutive periods at once。${dirty?' · Unsaved changes':''}</p></div><div class="row"><button data-act="clear" class="danger">Clear timetable</button><button data-act="save-draft">Save draft</button><button class="primary" data-act="save-confirm">Save and confirm</button></div></div><div class="row">${dirty?'<span class="badge warn">Editing，Unsaved</span>':stamp()}<small>Last saved：${fmt(data.timetable.UpdatedAt)}　Last confirmed：${fmt(data.timetable.ConfirmedAt)}</small></div>`+
 table((d,p)=>{const s=draft.find(s=>s.Day===d&&s.Period===p);return `<td class="${s?'slot-filled':''}"><button data-act="slot" data-day="${d}" data-period="${p}" aria-label="${days[d]}Period ${p}  ${esc(s?.Title||'Add activity')}">${s?`${esc(s.Title)}<small>${esc(s.Room)||'No room specified'}</small>`:'＋'}</button></td>`;})+`<p class="hint">Blank cells count as free only after confirmation。Saving a draft clears confirmation；Have no classes，You can confirm an empty timetable。</p>`;
}
function editSlot(day,period){const s=draft.find(s=>s.Day===day&&s.Period===period);openModal(`<h2>${days[day]} · Edit time slot</h2><form id="slot-form"><input type="hidden" name="day" value="${day}"><div class="row"><label>First period<select name="start">${periodOptions(period)}</select></label><label>Last period<select name="end">${periodOptions(period)}</select></label></div><label>Type<select name="kind"><option value="course">Class</option><option value="other" ${s?.Kind==='other'?'selected':''}>Other commitment</option></select></label><label>Course／Activity<input name="title" required maxlength="100" value="${esc(s?.Title)}"></label><label>Room／Location<input name="room" maxlength="100" value="${esc(s?.Room)}"></label><p class="muted">Existing entries in this range will be replaced。After applying，remember to save your timetable。</p><button class="primary" type="submit">Apply to timetable</button><button type="button" data-act="remove-slots" class="danger">Clear selected periods</button></form>`);}
function periodOptions(p){return Array.from({length:12},(_,i)=>`<option value="${i+1}" ${i+1===p?'selected':''}>Period ${i+1} </option>`).join('');}
function applySlots(remove=false){const f=new FormData($('#slot-form')),d=+f.get('day'),a=+f.get('start'),b=+f.get('end');if(a>b)throw Error('End period cannot precede start period');if(!remove&&!String(f.get('title')).trim())throw Error('Enter a course／Activity');draft=draft.filter(s=>s.Day!==d||s.Period<a||s.Period>b);if(!remove)for(let p=a;p<=b;p++)draft.push({Day:d,Period:p,Kind:f.get('kind'),Title:f.get('title').trim(),Room:f.get('room').trim()});dirty=true;closeModal();renderTimetable();}
function renderProfile(){const p=data.profile;$('#content').innerHTML=`<div class="card narrow"><h2>P126 timetable profile</h2><p class="muted">Edit only your P126 display name and department，Shared account details stay unchanged。Teacher／student status does not grant admin rights。</p><form id="profile-form"><label>Name<input name="name" maxlength="80" required value="${p.DisplayName==='尚未設定姓名'?'':esc(p.DisplayName)}"></label><label>Department／Unit<input name="department" maxlength="120" value="${esc(p.Department)}"></label><label>Role<select name="identity"><option value="student" ${p.Identity==='student'?'selected':''}>Student</option><option value="teacher" ${p.Identity==='teacher'?'selected':''}>Teacher</option><option value="other" ${p.Identity==='other'?'selected':''}>Other</option></select></label><button type="submit" class="primary">Save profile</button></form><hr><p class="muted">You are using a shared SBI Lab account。Changing the password affects all linked projects。</p>${accountLink('account','Account settings／Change password（P130）')}</div>`;}
async function renderGroups(){const g=group();members=g?await rpc('members',{group_id:g.GroupID}):[];
 $('#content').innerHTML=`<div class="toolbar"><div><h2>My groups</h2><p class="muted">One timetable，can be shared across groups。</p></div><div class="row"><button data-act="join">Enter invite code</button><button class="primary" data-act="create-group">Create group</button></div></div><div class="layout"><aside class="card"><h3>Groups</h3><div class="group-list">${data.groups.map(x=>`<button data-act="select-group" data-id="${x.GroupID}" class="${g?.GroupID===x.GroupID?'selected':''}">${esc(x.Name)}<small> · ${x.OwnerID===user.id?'Owner':x.Role==='admin'?'Admin':'Member'}</small></button>`).join('')||'<p class="muted">No groups yet</p>'}</div></aside><section class="card">${g?`<h2>${esc(g.Name)}</h2><p>${esc(g.Description)}</p><label><input id="share-details" type="checkbox" ${g.ShareDetails?'checked':''}> Share my course titles and rooms with this group</label><p class="muted">Unchecked: only busy status is shared。If two people share multiple groups，permission in any shared group allows access to details。</p><div class="row">${g.Role==='admin'?'<button data-act="rename-group">Edit group</button><button data-act="invite">Generate invite code</button><button data-act="revoke">Revoke invite code</button>':''}${g.OwnerID===user.id?'<button class="danger" data-act="delete-group">Delete group</button>':'<button class="danger" data-act="leave">Leave group</button>'}</div><div id="invite-output"></div><h3 style="margin-top:24px">Member · ${members.length} people</h3>${members.map(m=>`<div class="member"><div><strong>${esc(m.DisplayName)}</strong> <span class="badge">${g.OwnerID===m.UserID?'Owner':m.Role==='admin'?'Admin':'Member'}</span><small>${esc(m.Department)} · ${m.ConfirmedAt?'Confirmed '+fmt(m.ConfirmedAt):'Timetable unconfirmed'}</small></div><div class="row">${g.OwnerID===user.id&&m.UserID!==user.id?`<button data-act="role" data-id="${m.UserID}" data-role="${m.Role==='admin'?'member':'admin'}">${m.Role==='admin'?'Remove admin rights':'Make admin'}</button>`:''}${g.Role==='admin'&&m.UserID!==user.id&&m.UserID!==g.OwnerID&&(g.OwnerID===user.id||m.Role!=='admin')?`<button class="danger" data-act="remove-member" data-id="${m.UserID}">Remove</button>`:''}</div></div>`).join('')}`:'<div class="empty">Create group，or ask your teacher／classmate for an invite code。</div>'}</section></div>`;
}
function visiblePeople(){return people.filter(p=>(!filter||p.GroupIDs.includes(filter))&&`${p.DisplayName} ${p.Department}`.toLowerCase().includes(search.toLowerCase()));}
function renderPicker(){const shown=visiblePeople();$('#people').innerHTML=shown.map(p=>`<label class="person"><input type="checkbox" data-person="${p.UserID}" ${chosen.has(p.UserID)?'checked':''}><span>${esc(p.DisplayName)}${p.UserID===user.id?'（me）':''}<small>${esc(p.Department)} · ${p.ConfirmedAt?'Confirmed':'Unconfirmed'}</small></span></label>`).join('')||'<p class="muted">No matches</p>';$('#selected-count').textContent=`Selected ${chosen.size} people`;}
function renderCompare(){if(filter&&!data.groups.some(g=>g.GroupID===filter))filter='';$('#content').innerHTML=`<div class="toolbar"><div><h2>Find a common time</h2><p class="muted">Select people，then see who is free、or busy each period。</p></div><button data-act="reload-people">Reload members</button></div><div class="layout"><aside class="card"><h3>Participants</h3><label>Group<select id="group-filter"><option value="">All shared groups</option>${data.groups.map(g=>`<option value="${g.GroupID}" ${filter===g.GroupID?'selected':''}>${esc(g.Name)}</option>`).join('')}</select></label><label>Search names／Department<input id="person-search" value="${esc(search)}" placeholder="Enter keyword"></label><div class="row"><button data-act="select-visible">Select all shown</button><button data-act="clear-selection">Clear</button></div><div id="people" class="people"></div><p id="selected-count" class="muted"></p><button class="primary" data-act="compare">Compare</button></aside><section><div class="card row spread"><label style="margin:0">Consecutive periods required: <select id="duration" style="display:inline-block;width:auto;margin:0">${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${length===i+1?'selected':''}>${i+1}  </option>`).join('')}</select></label><label style="margin:0"><input id="only-free" type="checkbox" ${only?'checked':''}> Highlight common slots</label></div><div class="legend">Busy share：0% Everyone free <i aria-hidden="true" style="width:90px;background:linear-gradient(to right,white,#900024);border:1px solid #aaa"></i> 100% Everyone busy　／　Hatching：Unconfirmed availability</div><div id="compare-output"></div></section></div>`;renderPicker();renderResults();}
function renderResults(){if(!comparison.length){$('#compare-output').innerHTML=table(()=>'<td><button disabled>—</button></td>')+'<p class="hint">Select members and press「Compare」。Unconfirmed blank slots，do not count as free。</p>';return;}
 const windows=P126Compare.windows(comparison,length),matched=new Set();windows.forEach(w=>{for(let p=w.start;p<=w.end;p++)matched.add(`${w.day}-${p}`);});
 $('#compare-output').innerHTML=`<div class="summary"><strong>${comparison.length} people · Found ${windows.length} windows of ${length} consecutive periods</strong><small style="display:block">Compared at：${esc(checkedAt)}。Compare again after schedules change；Consecutive periods may include breaks，check actual times。</small>${comparison.some(p=>!p.ConfirmedAt)?'<div>Some timetables are unconfirmed。</div>':''}</div>`+table((d,p)=>{const c=P126Compare.cell(comparison,d,p);const match=matched.has(`${d}-${p}`);const busy=(c.total-c.free-c.unknown)/c.total,rgb=[144,0,36].map(v=>Math.round(255+(v-255)*busy)),lum=rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4),ink=lum[0]*.2126+lum[1]*.7152+lum[2]*.0722>.179?'black':'white';return `<td style="background-color:rgb(${rgb.join(',')});${c.unknown?'background-image:repeating-linear-gradient(135deg,transparent 0 8px,#8884 8px 10px);':''}${c.free===c.total?'box-shadow:inset 0 0 0 2px #504545;':''}" class="cell ${c.state} ${match?'match':''} ${only&&!match?'dim':''}"><button style="background:transparent;color:${ink}" data-act="detail" data-day="${d}" data-period="${p}">${c.unknown?`${c.free}/${c.total} free<small style="color:inherit">${c.unknown} unconfirmed</small>`:c.free===c.total?'Everyone free':c.free===0?'Everyone busy':`${c.free}/${c.total} free`}</button></td>`;})+`<div class="result-list">${windows.map(w=>`<button data-act="detail" data-day="${w.day}" data-period="${w.start}">${days[w.day]} ${w.start}${w.end!==w.start?'–'+w.end:''} </button>`).join('')}</div>`;
}
function detail(d,p){const c=P126Compare.cell(comparison,d,p);openModal(`<h2>${days[d]} · Period ${p} </h2>${c.rows.map(r=>`<div class="detail-row"><span><strong>${esc(r.person.DisplayName)}</strong><small style="display:block">Last confirmed：${fmt(r.person.ConfirmedAt)}</small></span><span>${r.status==='busy'?'Busy':r.status==='free'?'free':'Unconfirmed'}${r.slot?`<small style="display:block">${esc(r.slot.Title??'Course details private')}<br>${esc(r.slot.Room)}</small>`:''}</span></div>`).join('')}`);}
function groupForm(edit=false){const g=edit?group():null;openModal(`<h2>${edit?'Edit':'Create'}Group</h2><form id="group-form" data-edit="${edit}"><label>Group name<input name="name" maxlength="80" required value="${esc(g?.Name)}"></label><label>Description<textarea name="description" maxlength="500">${esc(g?.Description)}</textarea></label><button class="primary" type="submit">${edit?'Save':'Create group'}</button></form>`);}
function accountLink(kind,label){
 const base=window.P126_CONFIG?.accountCenterUrl ?? window.P126_ACCOUNT_CENTER_DEFAULT;
 if(!base)return `<span class="muted">${esc(label)}（Not configured P130 URL）</span>`;
 try{const url=new URL(base);if(url.protocol!=='https:'||url.username||url.password)throw Error();
 url.search='';url.hash='';if(!url.pathname.endsWith('/'))url.pathname+='/';
 if(kind==='forgot')url.pathname+='forgot-password.html';
 return `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
 }catch{return '<span class="muted">P130 Invalid URL，Contact an administrator。</span>';}
}
function hidePassword(){const input=$('#password');input.type='password';$('#toggle-password').textContent='Show password';$('#toggle-password').setAttribute('aria-pressed','false');}
async function authenticate(){
 if(!api)throw Error('Connection not configured，Contact an administrator。');
 const email=$('#email').value.trim(),password=$('#password').value;
 if(!email||!$('#email').checkValidity())throw Error('Enter a valid Email');
 if(!password)throw Error('Enter password');
 hidePassword();
 const result=await api.auth.signInWithPassword({email,password});
 if(result.error)throw result.error;
 $('#password').value='';
 user=result.data.user;authUserId=user.id;await load();notice('Signed in。');
}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.matches('.close')){closeModal();return;}if(b.dataset.tab){run(async()=>{if(tab==='timetable'&&b.dataset.tab!==tab&&!safeLeave())return;if(dirty){await refresh();}await showTab(b.dataset.tab);},b);return;}
 const act=b.dataset.act;if(!act)return;run(async()=>{
 if(act==='logout'){if(!safeLeave())return;const r=await api.auth.signOut({scope:'local'});if(r.error)throw r.error;location.reload();}
 if(act==='slot')editSlot(+b.dataset.day,+b.dataset.period);
 if(act==='remove-slots')applySlots(true);
 if(act==='clear'&&confirm('Clear this timetable？Save to apply。')){draft=[];dirty=true;renderTimetable();}
 if(act==='save-draft'||act==='save-confirm'){if(act==='save-confirm'&&!confirm('Confirm this timetable is complete？All blank slots will count as free。'))return;await rpc('save_timetable',{revision:data.timetable.Revision,slots:draft,confirmed:act==='save-confirm'});await refresh();renderTimetable();notice('Timetable saved。');}
 if(act==='create-group')groupForm();if(act==='rename-group')groupForm(true);
 if(act==='select-group'){groupId=b.dataset.id;await renderGroups();}
 if(act==='join')openModal('<h2>Join group</h2><form id="join-form"><label>Invite code<input name="code" required maxlength="32" autocomplete="off" placeholder="Paste a32character invite code"></label><p class="muted">After joining，members can see your busy status；Course titles and rooms are private by default。</p><button type="submit" class="primary">Join group</button></form>');
 if(act==='invite'){if(!confirm('Generate a new7day invite code？The previous code will stop working。'))return;const r=await rpc('invite',{group_id:groupId});$('#invite-output').innerHTML=`<p class="muted">Copy and share with members。This code appears only once，Expires ${fmt(r.expires_at)}。</p><div class="code">${esc(r.code)}</div>`;}
 if(act==='revoke'&&confirm('Revoke all invite codes for this group？Existing members are unaffected。')){await rpc('revoke_invites',{group_id:groupId});$('#invite-output').innerHTML='';notice('Invite codes revoked。');}
 if(act==='role'){await rpc('set_role',{group_id:groupId,user_id:b.dataset.id,role:b.dataset.role});await renderGroups();}
 if(act==='remove-member'&&confirm('Remove this member？Their timetable will be retained。')){await rpc('remove_member',{group_id:groupId,user_id:b.dataset.id});await renderGroups();}
 if((act==='leave'||act==='delete-group')&&confirm(act==='leave'?'Leave this group？Your timetable will be retained。':'Delete this group and memberships？All timetables will be retained。')){await rpc(act==='leave'?'leave':'delete_group',{group_id:groupId});await refresh();groupId='';await showTab('groups');}
 if(act==='reload-people'){await refresh();await showTab('compare');}
 if(act==='select-visible'){visiblePeople().forEach(p=>chosen.add(p.UserID));comparison=[];renderPicker();renderResults();}
 if(act==='clear-selection'){chosen.clear();comparison=[];renderPicker();renderResults();}
 if(act==='compare'){if(!chosen.size)throw Error('Select at least one person');comparison=await rpc('compare',{user_ids:[...chosen]});checkedAt=new Date().toLocaleString('en');renderResults();}
 if(act==='detail')detail(+b.dataset.day,+b.dataset.period);
 },b);
});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target;run(async()=>{
 if(f.id==='login-form')await authenticate();
 if(f.id==='slot-form')applySlots();
 if(f.id==='profile-form'){const v=Object.fromEntries(new FormData(f));if(!v.name.trim())throw Error('Enter a name');await rpc('profile',v);await refresh();renderProfile();notice('Profile saved，Next open「My timetable」。');}
 if(f.id==='group-form'){const v=Object.fromEntries(new FormData(f));if(f.dataset.edit==='true'){await rpc('rename_group',{...v,group_id:groupId});}else{const r=await rpc('create_group',v);groupId=r.group_id;}closeModal();await refresh();await renderGroups();}
 if(f.id==='join-form'){const r=await rpc('join',Object.fromEntries(new FormData(f)));groupId=r.group_id;closeModal();await refresh();await renderGroups();notice('Joined group。');}
 },f.querySelector('[type=submit]'));});
document.addEventListener('change',e=>{const t=e.target;
 if(t.dataset.person){t.checked?chosen.add(t.dataset.person):chosen.delete(t.dataset.person);comparison=[];renderPicker();renderResults();}
 if(t.id==='group-filter'){filter=t.value;renderPicker();}
 if(t.id==='duration'){length=+t.value;renderResults();}
 if(t.id==='only-free'){only=t.checked;renderResults();}
 if(t.id==='share-details')run(async()=>{try{await rpc('share',{group_id:groupId,share:t.checked});await refresh();await renderGroups();notice('Sharing updated。');}catch(e){t.checked=!t.checked;throw e;}});
});
document.addEventListener('input',e=>{if(e.target.id==='person-search'){search=e.target.value;renderPicker();}});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
async function start(){const c=window.P126_CONFIG;if(!c||!c.supabaseUrl||c.supabaseUrl.includes('YOUR_')||!c.supabaseAnonKey||c.supabaseAnonKey.includes('YOUR_')){notice('Site not configured：Follow the setup guide to create config.js。',true);$('#config-note').textContent='Sign in once configured；For registration and passwords visit P130。';$('#login-form').querySelector('[type=submit]').disabled=true;return;}if(!window.supabase)throw Error('Sign-in component failed to load，Check your connection and reload。');
 api=window.supabase.createClient(c.supabaseUrl,c.supabaseAnonKey,{auth:{storageKey:'p126-auth-token',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 api.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){user=null;authUserId=null;data=null;draft=[];comparison=[];chosen.clear();dirty=false;closeModal();$('#workspace').hidden=true;$('#auth').hidden=false;$('#account').innerHTML='';}if(authReady&&event==='SIGNED_IN'&&session?.user?.id!==authUserId)setTimeout(()=>{if(session.user.id!==authUserId)run(async()=>{user=session.user;authUserId=user.id;await load();});},0);});
 const {data:s,error}=await api.auth.getSession();if(error)throw error;if(s.session){user=s.session.user;authUserId=user.id;await load();}authReady=true;
}
$('#account-links').innerHTML=accountLink('signup','No account yet？Visit P130 Registration')+' · '+accountLink('forgot','Forgot password')+' · '+accountLink('account','Account settings');
$('#toggle-password').addEventListener('click',()=>{const input=$('#password'),show=input.type==='password';input.type=show?'text':'password';$('#toggle-password').textContent=show?'Hide password':'Show password';$('#toggle-password').setAttribute('aria-pressed',String(show));});
window.addEventListener('pagehide',hidePassword);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hidePassword();});
// Legacy verification/recovery links belong to P130; do not consume or forward credentials.
const callbackHash=new URLSearchParams(location.hash.slice(1)),callbackQuery=new URLSearchParams(location.search);
const legacyCallback=['access_token','refresh_token','type','error','error_description'].some(k=>callbackHash.has(k))||['code','token_hash','error_description'].some(k=>callbackQuery.has(k));
if(legacyCallback){history.replaceState(null,'',location.pathname);notice('This is an old verification／reset link。Visit P130 to manage your account；Request a new password reset email。',true);}
start().catch(e=>notice(e.message,true));
