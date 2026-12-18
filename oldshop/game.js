'use strict';
const get = id => document.getElementById(id);
const modal = get('modal');
const levels = [
  ['失声的收音机',60,2,80,'爷爷的收音机传来一阵海浪声。背板上还有一串模糊的编号。'],
  ['两张同名唱片',80,3,120,'林姨认出了剧场的旧唱片，送来一张票根。票面印着：夏夜特别演出。'],
  ['父亲的音响',100,3,160,'小川抱着父亲的音响走出店门。熟悉的旋律又响了起来。'],
  ['最后一盘磁带',110,4,180,'周伯安静地听完了整首歌。这是妻子年轻时录下的最后一次演出。'],
  ['最后一场演出',150,6,260,'海风剧场的灯重新亮起。林姨、小川和周伯坐在第一排，和你一起听完了这场迟来的演出。']
];
const equipment = [
  ['lens','黄铜放大镜','放大编号','自动定位号码','双片并排鉴定'],
  ['bit','磁吸批头','逐枚拆卸','成对吸附','整组拆卸'],
  ['ears','试听耳机','分段试听','重复片段','降噪对照'],
  ['meter','双路检测仪','分别检测','保留读数','同时对比']
];
const titles = ['见习学徒','铭牌学徒','拆装修理员','声音修复师','独立技师','海风镇匠人'];
const bonuses = [
  [['找到背板铭牌','背板上哪一处刻着剧场名？','电池盖内','天线顶端','电池盖内刻着「海风剧场 07」'],
   ['调到海风电台','把指针调到 93.7 MHz',937]],
  [['手刻编号','边缘刻着 0 和 7，哪张是原版？','17 号','07 号','收录了编号 07 的拓片。'],
   ['修补封套','把三段印章复原','海风剧场']],
  [['未寄出的信','箱体里还有个纸角，要打开哪里？','喇叭正面','后盖夹层','小川收到了信，寄回一张父亲和爷爷的合照。'],
   ['复原旋钮','对准旧照片上留下的刻度 42',42]],
  [['备份录音','将声音留给周伯，选一种存档方式','新建副本','覆盖原带','周伯送来了手写录音笔记。'],
   ['报幕人姓名','磁带片头：「我是林夏，欢迎来到海风剧场。」','小川','林夏','报幕人原来是年轻时的林姨。']],
  [['两路校准','把两路信号调到 50 附近',50],
   ['演出日期','票根背面：盛夏八月的第七天。','8 月 7 日','7 月 8 日','节目单已收入纪念册。']]
];
const solutions = [[0,0],[1,0],[1,0],[0,1],[0,0]];
const steps = [
  ['擦净收音机上的灰尘','装回右侧的旋钮','按下开关，听听它的声音'],
  ['用放大镜找到 07 号唱片','擦净唱片表面','播放海风电台的录音'],
  ['取下后盖上的四颗螺丝','把松动的插片装回插槽','合上后盖，试听音响'],
  ['试听三段录音，找出断音','换上完好的磁带片段','播放修复后的录音'],
  ['根据票根，找出 07 号原版','比较两路信号，修好弱的一侧','按演出顺序排列三段录音']
];
const taskIcon = [['cloth','bit','play'],['lens','cloth','play'],['bit','bit','play'],['ears','bit','play'],['lens','meter','ears']];
const taskLabel = [['擦拭','装旋钮','打开电源'],['鉴定','擦拭','试听唱片'],['拆螺丝','安装插片','试听音响'],['分段试听','更换磁带','播放录音'],['鉴定原版','检测声道','拼接演出']];
const storage = 'oldshop.seawind.v2';
const stock = [['复古收音机',50,85,20],['黑胶唱片',20,45,10],['老音响',120,175,45],['磁带机',30,65,18]];
function newStock(kind,rare=false){
  const chance=Math.random();
  return {kind,quality:rare?2:chance<.65?0:chance<.9?1:2,rate:Math.floor(Math.random()*5)+8};
}
function job(){return {step:0,removed:[],dust:null,errors:0};}
let state={
  active:0,jobs:levels.map(job),cleared:0,bonus:[0,0,0,0,0],coins:500,parts:0,
  tools:[1,1,1,1],muted:false,upgraded:false,decorate:false,
  listings:stock.map((item,index)=>newStock(index,index===1)),owned:[],discovered:[],
  errand:null,receipt:null,music:false
};
let localOnly=false;
try{Object.assign(state,JSON.parse(localStorage.getItem(storage)||'{}'));}catch{localOnly=true;}
function save(){
  try{localStorage.setItem(storage,JSON.stringify(state));}catch{localOnly=true;}
}
const active=()=>state.active;
const current=()=>state.jobs[active()];
const score=index=>Number(index<state.cleared)+Number(!!(state.bonus[index]&1))+Number(!!(state.bonus[index]&2));
const stars=()=>levels.reduce((total,item,index)=>total+score(index),0);
const xp=()=>levels.slice(0,state.cleared).reduce((sum,item)=>sum+item[1],0);
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const img=name=>'<canvas class="sprite" data-art="'+name+'"></canvas>';
const btn=(action,label,css='',disabled=false)=>'<button class="'+css+'" data-action="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const line=(left,right)=>'<div class="line"><div class="grow">'+left+'</div>'+right+'</div>';
const starRow=count=>'<div class="stars" aria-label="'+count+' 星">'+[1,2,3].map(value=>'<span class="'+(value<=count?'won':'')+'">'+icon('star')+'</span>').join('')+'</div>';
const number=()=>active()+1;
function paint(root){
  root.querySelectorAll('[data-art]').forEach(canvas=>Studio.item(canvas,canvas.dataset.art));
}
function panel(title,content){
  modal.innerHTML='<header><h2>'+title+'</h2><button title="关闭" aria-label="关闭" data-action="close">'+icon('x')+'</button></header><article>'+content+'<div class="notice" role="status"></div></article>';
  paint(modal);
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
let toastTimer;
function notify(message){
  if(modal.open){modal.querySelector('.notice').textContent=message;return;}
  clearTimeout(toastTimer);
  get('toast').textContent=message;
  toastTimer=setTimeout(()=>get('toast').textContent='',2100);
}
let audio,musicTimer;
function tone(notes,pace=.135){
  if(state.muted||!window.AudioContext)return;
  try{
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
    notes.forEach((hz,index)=>{
      if(!hz)return;
      const start=audio.currentTime+index*pace;
      const sound=audio.createOscillator(),gain=audio.createGain();
      sound.type='triangle';
      sound.frequency.value=hz;
      gain.gain.setValueAtTime(.085,start);
      gain.gain.exponentialRampToValueAtTime(.0001,start+pace*1.8);
      sound.connect(gain).connect(audio.destination);
      sound.start(start);sound.stop(start+pace*2);
    });
  }catch{}
}
function song(){tone([392,494,587,0,659,587,494,440,392,330,392,494,440,0,330,294,392,494,587,740,659,587,494,440,392,0],.23);}
function music(){
  clearInterval(musicTimer);
  if(!state.music||state.muted||document.hidden)return;
  song();musicTimer=setInterval(song,8300);
}
document.onvisibilitychange=music;
function backdrop(){Studio.room({decorate:state.decorate,stars:stars()});}
function drawObject(){
  const work=current(),kind=active()===4&&work.step===0?1:active();
  Studio.object(get('object'),kind,work.step,work.dust||[]);
}
function dashboard(){
  const completed=state.cleared;
  const rank=completed+1;
  get('hud').innerHTML=btn('profile','<canvas id="portrait"></canvas><span>Lv.'+rank+' '+titles[completed]+'<span class="progress"><i style="width:'+xp()/5+'%"></i></span></span>','profile')
    +'<div class="counter">'+img('coin')+state.coins+'</div><div class="counter">'+img('part')+state.parts+'</div>'
    +'<button data-action="sound" title="'+(state.muted?'开启声音':'静音')+'" aria-label="声音">'+icon(state.muted?'volume-x':'volume-2')+'</button>';
  Studio.avatar(get('portrait'),rank);
  paint(get('hud'));
  get('dock').innerHTML=[['map','book','委托'],['tools','box','改装'],['market','coin','市场'],['home','shop','店铺'],['memory','award','成就']].map(([action,art,label])=>btn(action,img(art)+label)).join('');
  paint(get('dock'));
}
function render(){
  const index=active(),work=current(),step=work.step;
  const clean=taskIcon[index][step]==='cloth';
  if(clean&&!work.dust)work.dust=[[38,46],[55,62],[79,51],[100,68],[124,47],[27,73]];
  backdrop();dashboard();
  get('chapter').innerHTML=btn('map','海风剧场　1-'+number())+'<h1>'+levels[index][0]+'</h1>'+starRow(score(index));
  const bench=get('bench');
  bench.innerHTML='<canvas id="object" aria-label="'+levels[index][0]+'"></canvas>';
  function spot(left,top,action,label,name){
    bench.insertAdjacentHTML('beforeend','<button class="hotspot" aria-label="'+name+'" data-action="'+action+'" style="left:'+left+'%;top:'+top+'%">'+label+'</button>');
  }
  let hint=steps[index][step];
  let action='task',label=taskLabel[index][step];
  if(clean){
    const [left,top]=work.dust[0];
    bench.insertAdjacentHTML('beforeend','<div class="scrub" style="left:'+left/1.6+'%;top:'+top/1.1+'%">'+img('cloth')+'</div>');
    label+=' '+(6-work.dust.length)+'/6';
  }else if(index===2&&step===0){
    [[18,20],[82,20],[18,77],[82,77]].forEach(([left,top],screw)=>{
      if(!work.removed.includes(screw))spot(left,top,'screw:'+screw,img('bit'),'取下螺丝 '+(screw+1));
    });
    label+=' '+work.removed.length+'/4';
  }else if(step<3){
    const [left,top]=index===0?(step===1?[78,64]:[40,70]):[50,53];
    spot(left,top,action,step===2&&index!==4?icon('play'):img(taskIcon[index][step]),label);
  }
  drawObject();paint(bench);
  const area=get('task');
  if(step===3){
    area.innerHTML='<div class="hint">修复完成！还可以探索两个细节</div><div class="row">'+btn('bonus','追加目标')+btn('finish','交付委托 '+icon('check'),'green')+'</div>';
  }else{
    area.innerHTML='<div class="hint"><span>'+(step+1)+'/3</span>'+hint+'</div><div class="row">'+btn('goals',icon('star')+'目标')+btn(action,(taskIcon[index][step]==='play'?icon('circle-power'):img(taskIcon[index][step]))+label,'main')+'</div>';
  }
  paint(area);save();
}
function close(){if(modal.open)modal.close();}
function advance(){
  close();
  const work=current();
  work.step++;work.errors=0;work.dust=null;
  tone(work.step===3?[392,494,587,784]:[523,659]);
  render();
}
function scrub(left,top){
  const work=current();
  if(!work.dust)return;
  const previous=work.dust.length;
  work.dust=work.dust.filter(([px,py])=>Math.hypot(left-px,top-py)>24);
  if(previous===work.dust.length)return;
  if(!work.dust.length){advance();return;}
  tone([190],.055);
  render();
}
const bench=get('bench');
let pointer;
function touch(event){
  const rect=bench.getBoundingClientRect();
  scrub((event.clientX-rect.x)*160/rect.width,(event.clientY-rect.y)*110/rect.height);
}
bench.onpointerdown=event=>{
  if(current().dust){
    pointer=event.pointerId;
    bench.setPointerCapture(pointer);touch(event);
  }
};
bench.onpointermove=event=>{if(pointer===event.pointerId)touch(event);};
bench.onlostpointercapture=()=>pointer=null;
function unscrew(which){
  const work=current();
  const count=[1,2,4][state.tools[1]-1];
  const order=[which,0,1,2,3];
  for(const screw of [...new Set(order)].filter(value=>!work.removed.includes(value)).slice(0,count))work.removed.push(screw);
  if(work.removed.length===4)advance();
  else {tone([220,330],.065);render();}
}
function mistake(message){
  current().errors++;
  save();tone([195,146]);
  notify(current().errors>=2?message:'再看看线索，换一个试试。');
}
function task(){
  const index=active(),work=current();
  if(work.dust){scrub(...work.dust[0]);return;}
  if(!work.step){
    if(index===2)return unscrew([0,1,2,3].find(screw=>!work.removed.includes(screw)));
    if(index===3)return listening();
    return inspectDisc();
  }
  if(work.step===1){
    if(index===4)return signals();
    const labels=[['圆形旋钮','金属插片','圆形轴心'],[],['唱针','六脚插片','六孔插槽'],['磁带接头','旋钮','断开的磁带']][index];
    panel('装回备件','<p>待修部位：'+labels[2]+'</p><div class="row">'+btn('fit:0',labels[0])+btn('fit:1',labels[1])+'</div>');
  }else if(index===4)arrange(false,[]);
  else advance();
}
function inspectDisc(chosen=-1){
  const grade=state.tools[0];
  const labels=['左侧','右侧'];
  const details=labels.map((side,index)=>{
    const known=grade===3||chosen===index||grade===2&&index===1;
    return line(side+'唱片'+(known?'<small>海风剧场 '+(index?'07':'17')+' 号</small>':''),known?btn('pick:'+index,'选这张','main'):btn('look:'+index,img('lens')+'查看'));
  }).join('');
  panel('黄铜放大镜 '+grade+' 级','<p>收音机背板刻着「海风剧场 07」。找到编号相同的唱片。</p>'+details);
}
function listening(index=-1){
  const sequences=[[392,494,587,659],[392,0,0,659],[659,587,494,392]];
  if(index>=0){
    const sounds=sequences[index];
    tone(state.tools[2]>1?[...sounds,...sounds]:sounds,.22);
  }
  const waves=['▂▄▆█','▂▁▁█','█▆▄▂'];
  panel('周伯的录音带','<p>播放每一段，对照波形找出中间有断音的片段。</p>'+waves.map((wave,slot)=>line('第 '+(slot+1)+' 段 '+(slot===index||state.tools[2]===3?wave:''),
    btn('listen:'+slot,icon('play')+'试听')+(slot===index?btn('break:'+slot,'选定','main'):''))).join(''));
}
function signals(channel=-1){
  const seen=state.tools[3]===1?[]:(current().seen||[]);
  if(channel>=0&&!seen.includes(channel))seen.push(channel);
  current().seen=seen;save();
  panel('双路检测仪','<p>正常信号为 50。找到较弱的一侧，接回它的插片。</p>'+['左','右'].map((side,index)=>{
    const visible=seen.includes(index)||state.tools[3]===3;
    return line(side+'声道 '+(visible?(index?'12':'50'):'?'),btn('read:'+index,'测量')+(visible?btn('repair:'+index,'接回','main'):''));
  }).join(''));
}
function arrange(extra,order){
  const pieces=extra?['海','风','剧场']:['报幕','前奏','合奏'];
  const content='<p>'+(extra?'复原「海风剧场」印章。':'将报幕、前奏和合奏按先后排好。')+'</p><div class="row large">'+(order.map(index=>pieces[index]).join('　')||'＿　＿　＿')+'</div>';
  const choices=[2,0,1].map(index=>btn('order:'+Number(extra)+':'+order.concat(index).join(''),pieces[index],'',order.includes(index))).join('');
  panel(extra?'拼齐封套':'重现整场演出',content+'<div class="row">'+choices+'</div>'+btn('order:'+Number(extra)+':','重新排列','wide')+(order.length===3?btn('arranged:'+Number(extra)+':'+order.join(''),'确认顺序','main wide'):''));
}
function goals(){
  const index=active(),done=current().step===3;
  panel('1-'+number()+'　'+levels[index][0],'<p>'+['让爷爷留下的收音机重新响起来。','林姨带来两张唱片，只有一张是原版。','小川想修好父亲留下的旧音响。','周伯想再听一次妻子的歌声。','剧场停演多年。找对唱片，接回声道，重新排好演出。'][index]+'</p>'
    +line('恢复核心功能',done||index<state.cleared?'已修复':'进行中')
    +bonuses[index].map(([label],slot)=>line(label,(state.bonus[index]&(1<<slot))?'已达成':btn('extra:'+slot,'探索','main',!done))).join('')
    +(done?btn('finish','交付委托','green wide'):'<small>完成修复后可探索追加目标，也可以日后回来补星。</small>'));
}
function slider(label,slot,value){
  const radio=value===937;
  return '<label>'+label+' <output>'+(radio?'88.0':'20')+'</output><input id="scale'+slot+'" type="range" min="'+(radio?880:0)+'" max="'+(radio?980:100)+'" value="'+(radio?880:20)+'"></label>';
}
function extra(slot){
  const [title,text,first,second]=bonuses[active()][slot];
  if(active()===1&&slot===1)return arrange(true,[]);
  const controls=typeof first==='number'?slider(first===50?'左路':'刻度',0,first)+(first===50?slider('右路',1,first):'')+btn('calibrate:'+slot,'确定','wide main')
    :btn('answer:'+slot+':0',first,'wide')+btn('answer:'+slot+':1',second,'wide');
  panel(title,'<p>'+text+'</p>'+controls);
}
function achieve(slot){
  const entry=bonuses[active()][slot];
  state.bonus[active()]|=1<<slot;
  tone([659,880,988]);
  render();
  panel('发现细节',starRow(score(active()))+'<p>'+(entry[4]||entry[0]+'，完成！')+'</p>'+btn('bonus','返回目标','wide main'));
}
function finish(){
  const index=active();
  if(current().step!==3||index>state.cleared)return;
  const first=index===state.cleared;
  const [,experience,parts,fee]=levels[index];
  if(first){
    state.cleared++;
    state.parts+=parts;
    state.coins=money(state.coins+fee);
  }
  state.receipt={index,first};
  render();
  if(index===4)song();else tone([392,494,587,784,988]);
  receipt();
}
function receipt(){
  const {index,first}=state.receipt;
  const [,experience,parts,fee,story]=levels[index];
  const gift=equipment[index]||['record','便携唱机'];
  const bonus=first?'<div class="row">'+img('coin')+'+'+fee+img('part')+'+'+parts+'　经验 +'+experience+'</div>'
    +'<div class="col accent">Lv.'+(index+2)+' '+titles[index+1]+'<div class="row">'+img(gift[0])+'获得'+gift[1]+'</div></div>':'<p>已保留最佳星级。本关首通奖励已领取。</p>';
  panel(index===4?'首章通关 · 海风剧场':'交付成功',starRow(score(index))+(index===4?'<canvas class="show"></canvas>':'')+'<p>'+story+'</p>'+bonus+
    (first&&index===0?btn('trylens','试用放大镜','wide'):'')+
    (first&&index===1?btn('tools','第一次改装','wide'):'')+
    (index<4?btn('select:'+(index+1),'下一关　'+levels[index+1][0],'main wide'):btn('home','回店听完整演出','main wide'))+
    btn('map','我的委托','wide'));
  if(index===4)Studio.show(modal.querySelector('canvas.show'),stars()===15);
}
function map(){
  panel('海风剧场　'+stars()+'/15 星',levels.map(([name,experience,parts],index)=>{
    const cleared=index<state.cleared;
    const locked=index>state.cleared;
    const label=locked?icon('lock'):cleared?'回顾':state.jobs[index].step?'继续':'开始';
    return line('1-'+(index+1)+' '+name+(cleared?starRow(score(index)):'<small>经验 +'+experience+'　零件 +'+parts+'</small>'),btn('select:'+index,label,locked?'':'main',locked));
  }).join('')+(state.cleared===5?'<p>下章预告：一张没寄出的旧照片。</p>':''));
}
function select(index,replay=false){
  if(index>state.cleared)return;
  state.active=index;
  if(replay)state.jobs[index]=job();
  close();render();
  if(current().step===3&&!replay){
    panel(levels[index][0],starRow(score(index))+btn('bonus','补星与交付','wide main')+btn('replay:'+index,'重新修复','wide'));
  }
}
function profile(){
  const rank=state.cleared;
  panel('人物手账','<div class="large">Lv.'+(rank+1)+' '+titles[rank]+'</div><p>手艺经验 '+xp()+' / 500　　总星数 '+stars()+' / 15</p>'+
    titles.map((name,index)=>line('Lv.'+(index+1)+' '+name+'<small>'+(index>0?(equipment[index-1]?.[1]||'唱机与刻名铜牌'):'软布、手动螺丝刀')+'</small>',
      index<=rank?icon('check'):levels.slice(0,index).reduce((sum,item)=>sum+item[1],0)+' 经验')).join('')+
    '<small>'+(localOnly?'浏览器存储不可用，刷新后进度会丢失。':'进度自动保存在此浏览器。')+'</small>');
}
function tools(){
  const can=state.cleared>=2;
  panel('工具箱　'+state.parts+' 零件',(can?'<p>改装件可免费拆下，零件全额退回。</p>':'<p>完成 1-2 后可进行改装。</p>')+
    equipment.map(([art,name,...descs],index)=>{
      const grade=state.tools[index];
      const lock=index>=state.cleared;
      return line('<div class="row">'+img(art)+'<div class="grow">'+name+(lock?'':' '+['I','II','III'][grade-1])+'<small>'+(lock?'完成 1-'+(index+1)+' 领取':descs[grade-1])+'</small></div></div>',
        lock?icon('lock'):btn('tool:'+index,'详情'));
    }).join('')+(state.cleared===5?btn('practice','练习单　+2 零件','main wide'):''));
}
function tool(index){
  const [art,name,...descs]=equipment[index],grade=state.tools[index];
  const cost=grade*3;
  panel(name+'　'+grade+' 级','<div class="row">'+img(art)+'库存 '+state.parts+' 零件</div>'+descs.map((text,slot)=>line(['I','II','III'][slot]+'　'+text,slot+1===grade?'当前':slot+1<grade?'已解锁':slot*3+' 零件')).join('')+
    (grade<3?btn('upgrade:'+index,'升级　消耗 '+cost+' 零件','wide main',state.cleared<2||state.parts<cost):'')+
    btn('trial:'+index,'试用当前工具','wide')+
    (grade>1?btn('remove:'+index,'拆下一级　返还 '+(grade-1)*3+' 零件','wide'):'')+btn('tools','返回工具箱','wide'));
}
function trial(index,count=0){
  const grade=state.tools[index];
  const sample=[
    ['观察铭牌','放大后：左 17 号','自动锁定 07 号','并排对照：左 17 号，右 07 号'],
    ['拆下螺丝','取下 1 枚','取下 2 枚','取下整组'],
    ['试听样带','单次播放','循环两遍','对照原声与修复录音'],
    ['检测两路','左路 50','已保留左路 50，右路 12','左路 50，右路 12，右路偏弱']
  ][index];
  const removed=Math.min(4,count*[1,2,4][grade-1]);
  if(count&&index===2)tone([392,0,0,659,...(grade===1?[]:grade===2?[392,0,0,659]:[392,494,587,659])],.2);
  const text=index===1?'已取下 '+removed+' / 4 枚':count?sample[grade]:equipment[index][grade+1];
  panel('样品试用　'+equipment[index][1],'<canvas class="preview"></canvas><div class="row">'+text+'</div>'+
    btn('trial:'+index+':'+(removed===4&&index===1?0:count+1),removed===4&&index===1?'还原背板':sample[0],'wide main')+btn('tool:'+index,'返回改装','wide'));
  Studio.object(modal.querySelector('canvas'),[1,2,3,4][index],index===1&&removed===4?1:0);
}
function changeTool(index,increase){
  const grade=state.tools[index];
  if(state.cleared<2||index>=state.cleared)return;
  if(increase){
    if(grade>=3||state.parts<grade*3)return;
    state.parts-=grade*3;
    state.tools[index]++;
    state.upgraded=true;
  }else{
    if(grade<2)return;
    state.tools[index]--;
    state.parts+=(grade-1)*3;
  }
  tone([440,660,880]);save();dashboard();tool(index);
}
function memory(){
  const count=stars();
  const list=[['第一声','第一张维修合照',state.cleared>0],['趁手的家伙','改装铜徽章',state.upgraded],['5 星','海风灯串',count>=5],['10 星','剧场海报',count>=10],['15 星','纪念版唱机',count>=15],['海风剧场','刻名铜牌',state.cleared===5]];
  const stories=levels.slice(0,state.cleared).map(([title],index)=>btn('story:'+index,title,'wide')).join('');
  panel('成就与回忆　'+count+'/15',list.map(([name,gift,earned])=>line(name+'<small>'+gift+'</small>',earned?img('award'):icon('lock'))).join('')+stories);
}
function story(index){
  const memories=bonuses[index].filter((entry,slot)=>state.bonus[index]&(1<<slot)).map(entry=>'<p>'+(entry[4]||entry[0])+'</p>').join('');
  panel(levels[index][0],starRow(score(index))+'<p>'+levels[index][4]+'</p>'+memories+btn('memory','返回纪念册','wide'));
}
const money=value=>Math.round(value*10)/10;
const quality=item=>['普通','精良','稀有'][item.quality];
const resale=item=>money(stock[item.kind][2]*[1,1.5,3][item.quality]*item.rate/10);
function market(){
  if(state.cleared<2)return panel('旧货市场','<p>林姨想带你一起去集市。先帮她找回 07 号唱片吧。</p>'+btn('map','前往委托','wide main'));
  panel('旧货市场　'+state.coins+' 金币',state.listings.map((item,index)=>{
    const [name,price,,cost]=stock[item.kind];
    return line(name+'<small>收购 '+price+'　维修 '+cost+'　'+(item.quality===2?'刻有纪念印章':item.quality?'保存完好':'磨损明显')+'</small>',btn('buy:'+index,'购入','main',state.coins<price));
  }).join('')+btn('collection','我的藏品（'+state.owned.length+'）','wide')+btn('clean','帮忙清洁　+50 金币','wide green'));
}
function collection(){
  panel('藏品　已发现 '+state.discovered.length+'/4 类',state.owned.map((item,index)=>{
    const [name,,,cost]=stock[item.kind];
    return line(quality(item)+' '+name+'<small>'+(item.fixed?'展示中':'待修复')+'</small>',item.fixed?btn('sell:'+index,'售出 '+resale(item),'green'):btn('fix:'+index,'维修 '+cost,'main',state.coins<cost));
  }).join('')+(state.owned.length?'':'<p>修好的旧物可以在这里收藏或出售。</p>')+btn('market','返回市场','wide'));
}
function trade(action,index){
  if(state.cleared<2)return;
  const item=state.owned[index];
  if(action==='buy'){
    const listing=state.listings[index],price=stock[listing.kind][1];
    if(state.coins<price)return;
    state.coins=money(state.coins-price);
    state.owned.push(listing);
    state.listings[index]=newStock(listing.kind);
  }else if(action==='fix'){
    const cost=stock[item.kind][3];
    if(item.fixed||state.coins<cost)return;
    state.coins=money(state.coins-cost);
    item.fixed=true;
    if(!state.discovered.includes(item.kind))state.discovered.push(item.kind);
  }else if(action==='sell'&&item.fixed){
    state.coins=money(state.coins+resale(item));
    state.owned.splice(index,1);
  }
  tone([494,659]);save();dashboard();collection();
}
function home(){
  panel(state.decorate?'整洁维修铺　Lv.2':'旧物时光铺　Lv.1',
    line('店内余额',state.coins+' 金币')+line('收藏图鉴',state.discovered.length+'/4')+
    (state.decorate?'<p>新店招亮了，窗边多了一层展架。</p>':btn('renovate','修缮店铺　500 金币','wide main',state.coins<500||state.cleared<2))+
    (state.cleared<2?'<small>通过 1-2 后可装修。</small>':'')+
    (state.cleared===5?btn('music',img('record')+(state.music?'停止播放':'播放《海风》'),'wide green'):'')+
    btn('collection','我的藏品','wide')+btn('profile','角色成长','wide')+btn('clean','街坊清洁单　+50 金币','wide'));
}
function practice(type,done=[]){
  const toolsMode=type==='practice';
  if(toolsMode&&state.cleared!==5)return;
  if(done.length===4){
    if(toolsMode)state.parts+=2;
    else state.coins=money(state.coins+50);
    save();dashboard();tone([392,494,587]);
    panel('委托完成','<p>获得 '+(toolsMode?'2 个零件':'50 金币')+'。</p>'+btn(toolsMode?'tools':'market','返回','wide main'));
    return;
  }
  panel(toolsMode?'练习单：拆下四枚螺丝':'街坊委托：清除四处污渍',
    '<canvas class="preview"></canvas><div class="row">'+[0,1,2,3].map(slot=>btn('practiceStep:'+type+':'+done.concat(slot).join(''),done.includes(slot)?icon('check'):img(toolsMode?'bit':'cloth'),'',done.includes(slot))).join('')+'</div>');
  Studio.object(modal.querySelector('canvas'),toolsMode?2:0,0,toolsMode?[]:[[40,45],[60,55],[100,43],[125,60]].filter((point,slot)=>!done.includes(slot)));
}
function tryLens(){
  panel('爷爷的黄铜放大镜','<canvas class="preview"></canvas><p>背板上有一行褪色的小字。</p>'+btn('engraving',img('lens')+'放大铭牌','wide main'));
  Studio.object(modal.querySelector('canvas'),0,3);
}
function handle(action,value,detail){
  const index=Number(value);
  switch(action){
    case 'close':close();break;
    case 'map':map();break;
    case 'select':select(index);break;
    case 'replay':select(index,true);break;
    case 'task':task();break;
    case 'sound':
      state.muted=!state.muted;
      if(state.muted&&audio){audio.close();audio=null;}
      music();save();dashboard();tone([523,659]);break;
    case 'music':
      state.music=!state.music;
      if(state.music)state.muted=false;
      else if(audio){audio.close();audio=null;}
      music();save();dashboard();home();break;
    case 'profile':profile();break;
    case 'goals':case 'bonus':goals();break;
    case 'finish':finish();break;
    case 'trylens':tryLens();break;
    case 'engraving':panel('海风剧场　07 号','<p>印记和林姨的唱片一模一样。</p>'+btn('select:1','找林姨','wide main'));break;
    case 'screw':unscrew(index);break;
    case 'look':inspectDisc(index);break;
    case 'pick':if(index===1)advance();else mistake('背板写着 07 号，看看右侧唱片。');break;
    case 'fit':if(index===Number(active()===2))advance();else mistake('留意备件的形状和插槽。');break;
    case 'listen':listening(index);break;
    case 'break':if(index===1)advance();else mistake('第二段中间有一段空白。');break;
    case 'read':signals(index);break;
    case 'repair':if(index===1)advance();else mistake('右路只有 12，接回右路。');break;
    case 'order':arrange(index,[...detail].map(Number));break;
    case 'arranged':
      if(detail!=='012')mistake(index?'印章上是「海风剧场」。':'先报幕，再前奏，最后合奏。');
      else if(index)achieve(1);
      else advance();
      break;
    case 'extra':extra(index);break;
    case 'answer':
      if(Number(detail)===solutions[active()][index])achieve(index);
      else mistake('换另一个答案试试。');break;
    case 'calibrate':{
      const target=bonuses[active()][index][2];
      if([...modal.querySelectorAll('input')].every(input=>Math.abs(Number(input.value)-target)<=(target===937?0:2)))achieve(index);
      else notify('刻度还没对齐。');
      break;
    }
    case 'tools':tools();break;
    case 'tool':tool(index);break;
    case 'trial':trial(index,Number(detail)||0);break;
    case 'upgrade':case 'remove':changeTool(index,action==='upgrade');break;
    case 'memory':memory();break;
    case 'story':story(index);break;
    case 'home':home();break;
    case 'market':market();break;
    case 'collection':collection();break;
    case 'buy':case 'fix':case 'sell':trade(action,index);break;
    case 'clean':case 'practice':practice(action);break;
    case 'practiceStep':practice(value,[...detail].map(Number));break;
    case 'renovate':
      if(state.coins>=500&&!state.decorate&&state.cleared>=2){
        state.decorate=true;state.coins=money(state.coins-500);render();close();notify('修缮完成！展架已安放在窗边。');
      }
      break;
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-action]');
  if(!button||button.disabled)return;
  if(state.receipt){state.receipt=null;save();}
  handle(...button.dataset.action.split(':'));
});
modal.oncancel=()=>{state.receipt=null;save();};
modal.oninput=event=>{
  const input=event.target;
  input.previousElementSibling.textContent=input.max==='980'?(input.value/10).toFixed(1):input.value;
};
window.onresize=backdrop;
render();
if(state.receipt)receipt();

