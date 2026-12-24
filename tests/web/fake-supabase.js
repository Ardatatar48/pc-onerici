// Tarayıcı için sahte Supabase (test). window.supabase.createClient'i taklit eder.
(function(){
const db={users:{},session:null,factors:[],sub:null,notifs:[],favs:[],prices:[],feedback:[],handlers:{},listeners:[],invokes:[]};
window.__fake=db;
const ok=data=>({data,error:null}); const err=m=>({data:null,error:{message:m}});
const notify=ev=>db.listeners.forEach(cb=>cb(ev,db.session));
function builder(table){
  const q={table,ops:[]};
  const chain=new Proxy(q,{get(t,k){ if(k==='then') return (res,rej)=>Promise.resolve(run(q)).then(res,rej);
    return (...a)=>{q.ops.push([k,a]);return chain;}; }});
  return chain;
}
function run(q){
  const has=k=>q.ops.find(o=>o[0]===k);
  if(q.table==='subscriptions') return ok(db.sub);
  if(q.table==='notifications'){ if(has('update')){db.notifs.forEach(n=>n.read=true);return ok(null);} return ok([...db.notifs]); }
  if(q.table==='favorites'){ const ins=has('insert'); if(ins){db.favs.unshift({product_key:ins[1][0].product_key,item:ins[1][0].item});return ok(null);}
    if(has('delete')){const k=has('eq')[1][1]; db.favs=db.favs.filter(f=>f.product_key!==k); return ok(null);} return ok([...db.favs]); }
  if(q.table==='price_history'){ const up=has('upsert'); if(up){db.prices.push(...up[1][0]);return ok(null);} 
    return ok(db.prices.map(r=>({product_key:r.product_key,seen_on:'2026-12-10',price:r.price+3000}))); }
  if(q.table==='parse_feedback'){ const ins=has('insert'); if(ins){db.feedback.push(ins[1][0]);return ok(null);} return ok(db.feedback.map(f=>({correct:f.correct}))); }
  return ok(null);
}
window.supabase={createClient:()=>({
  auth:{
    startAutoRefresh(){},stopAutoRefresh(){},
    onAuthStateChange(cb){db.listeners.push(cb);return {data:{subscription:{unsubscribe(){}}}};},
    async getSession(){return ok({session:db.session});},
    async signUp({email,password}){ if(db.users[email]) return err('User already registered'); db.users[email]={password,id:'u-'+email}; db.session={user:{id:'u-'+email,email},aal:'aal1'}; notify('SIGNED_IN'); return ok({session:db.session,user:db.session.user}); },
    async signInWithPassword({email,password}){ const u=db.users[email]; if(!u||u.password!==password) return err('Invalid login credentials'); db.session={user:{id:u.id,email},aal:'aal1'}; notify('SIGNED_IN'); return ok({}); },
    async signOut(){db.session=null;notify('SIGNED_OUT');return {error:null};},
    mfa:{
      async listFactors(){return ok({all:db.factors,totp:db.factors.filter(f=>f.status==='verified')});},
      async enroll(){const f={id:'f'+db.factors.length,status:'unverified'};db.factors.push(f);return ok({id:f.id,totp:{secret:'JBSWY3DPEHPK3PXPJBSW',uri:'otpauth://totp/PC%20Onerici?secret=JBSW',qr_code:'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'}});},
      async unenroll({factorId}){db.factors=db.factors.filter(f=>f.id!==factorId);return ok({});},
      async challengeAndVerify({factorId,code}){ if(code!=='123456') return err('Invalid TOTP code entered'); db.factors.find(f=>f.id===factorId).status='verified'; db.session.aal='aal2'; notify('MFA_CHALLENGE_VERIFIED'); return ok({}); },
      async getAuthenticatorAssuranceLevel(){return ok({currentLevel:db.session.aal,nextLevel:'aal2'});},
    }},
  from:t=>builder(t),
  functions:{async invoke(name){db.invokes.push(name); if(db.session.aal!=='aal2') return {data:null,error:{message:'x',context:{json:async()=>({error:'Ödeme için iki adımlı doğrulama (2FA) gerekli'})}}}; return ok({url:'https://sandbox.polar.sh/checkout/polar_c_test'});}},
  channel(){const ch={on(type,filter,cb){db.handlers[filter.table]=cb;return ch;},subscribe(){return ch;}};return ch;},
  removeChannel(){},
})};
})();
