const Studio = (() => {
  const ink='#321f30', dark='#583038', red='#ad503b', clay='#dc7542', gold='#f7b94e', light='#ffeaac', aqua='#65cabb', leaf='#659845';
  let ctx, seed;
  function random(limit) {
    seed = seed * 16807 % 2147483647;
    return Math.floor(limit * seed / 2147483647);
  }
  function begin(canvas,width,height) {
    canvas.width=width;
    canvas.height=height;
    ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    seed=724;
  }
  function box(left,top,width,height,color) {
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(left),Math.round(top),Math.round(width),Math.round(height));
  }
  function rim(left,top,width,height,color,edge=ink,size=1) {
    box(left,top,width,height,edge);
    box(left+size,top+size,width-size*2,height-size*2,color);
  }
  function soft(left,top,width,height,radius,color) {
    box(left+radius,top,width-radius*2,height,color);
    box(left,top+radius,width,height-radius*2,color);
    for(let step=1;step<radius;step++){
      const cut=Math.round(radius-Math.sqrt(radius**2-(radius-step)**2));
      box(left+cut,top+step,width-2*cut,1,color);
      box(left+cut,top+height-step-1,width-2*cut,1,color);
    }
  }
  function dot(left,top,radius,color) {
    for(let row=-radius;row<=radius;row++){
      const half=Math.round(Math.sqrt(radius*radius-row*row));
      box(left-half,top+row,half*2+1,1,color);
    }
  }
  function beam(left,top,end,bottom,width,color) {
    const length=Math.max(Math.abs(left-end),Math.abs(top-bottom),1);
    for(let step=0;step<=length;step++){
      box(left+(end-left)*step/length,top+(bottom-top)*step/length,width,width,color);
    }
  }
  function wood(left,top,width,height,color='#96513b'){
    rim(left,top,width,height,color);
    box(left+1,top+1,width-2,1,'#f09c56');
    box(left+1,top+height-3,width-2,2,'#692f32');
    for(let index=0;index<width*height/70;index++)box(left+1+random(width-9),top+2+random(height-5),random(7)+1,1,'#68273a55');
  }
  function flower(left,base){
    for(let bud=0;bud<17;bud++){
      let end=left+random(28)-14,top=base-15-random(16);
      beam(left,base-7,end,top,1,'#335536');
      soft(end-3,top-2,7,5,2,'#28523f');
      soft(end-2,top-3,6,4,2,[leaf,'#8fbb44','#428353'][bud%3]);
      box(end-1,top-3,3,1,'#c6d96a');
    }
    rim(left-7,base-10,15,10,red);
    rim(left-9,base-13,19,5,clay);
    box(left-6,base-12,10,1,light);
    box(left-5,base-8,3,6,'#f4955f');
  }
  function books(left,base,count){
    for(let index=0;index<count;index++){
      const height=random(9)+13;
      const color=['#ad4037','#398c83','#e79f56','#b9523a','#405978'][index%5];
      rim(left,base-height,6,height,color);
      box(left+1,base-height+2,3,1,gold);
      box(left+1,base-4,4,1,light);
      box(left+1,base-height+4,1,height-9,'#ffffff44');
      left+=5;
    }
  }
  function view(){
    const sky=['#4eaab9','#6ecbd5','#94dedd','#ace9dd','#c7ecd7','#f9e7b8','#ffda99'];
    sky.forEach((color,index)=>box(-87,10+index*14,174,15,color));
    for(const [left,top] of [[-76,71],[51,61],[-31,39],[28,84],[-61,89]]){
      for(let index=0;index<7;index++){
        const height=random(8)+2;
        soft(left+index*5,top-height,14,height,3,'#fff2c8');
      }
      box(left-6,top,47,1,'#fff2c8');
    }
    dot(47,89,9,'#fff9cb');
    for(let layer=0;layer<2;layer++){
      for(let left=-86;left<87;left++){
        const height=Math.round(Math.sin(left/10+layer*4)*5+Math.abs(left)*0.15+random(3));
        box(left,105-height+layer*6,1,Math.max(0,height+3),layer?'#387886':'#77aa96');
      }
    }
    box(-87,105,174,48,'#298da0');
    box(-87,105,174,10,'#5bc3c0');
    for(let index=0;index<215;index++){
      box(random(169)-87,106+random(39),1+random(7),1,['#8bdfd9','#318394','#4ca7b3'][index%3]);
    }
    for(let index=0;index<40;index++)box(38+random(16),105+random(25),random(5)+2,1,'#fff0ad');
    for(const [left,top] of [[30,76],[-25,83],[20,71]]){
      beam(left,top,left+3,top+2,1,'#416579');beam(left+3,top+2,left+6,top-1,1,'#416579');
    }
    soft(-72,106,38,9,4,'#38535a');
    soft(-70,103,29,6,3,leaf);
    rim(-58,84,9,21,'#ffeaad',dark);
    box(-57,92,7,5,'#e36041');
    rim(-59,80,11,6,gold,dark);
    box(-61,79,15,2,dark);box(-58,77,9,2,'#bd4537');box(-55,75,3,2,dark);
    for(const left of [-85,-39,35,79]){
      wood(left,7,6,139,'#aa5734');
      box(left+6,10,1,135,'#ffbe61');
    }
    wood(-85,52,170,5);
    wood(-89,140,178,10);
    box(-86,150,172,5,dark);
  }
  function shelves(left){
    box(left,0,96,160,'#563036');
    for(const top of [0,45,82,117]){
      for(let index=0;index<2;index++){
        const start=left+index*45+6;
        if(top===45&&index===0)flower(start+14,top+37);
        else if((top+index)%2)books(start,top+37,7);
        else{
          for(let shelf=0;shelf<2;shelf++){
            wood(start,top+15+shelf*11,39,11);
            rim(start+15,top+19+shelf*11,10,4,gold);
          }
        }
      }
      wood(left,top,96,7);
    }
    wood(left,0,5,160);
    wood(left+92,0,5,160);
  }
  function lamp(left){
    rim(left-14,148,28,6,'#286363');
    beam(left-1,149,left-15,111,5,ink);
    beam(left,149,left-14,111,2,gold);
    beam(left-15,110,left+9,84,5,ink);
    beam(left-14,110,left+10,84,2,clay);
    dot(left-12,112,5,ink);dot(left-12,112,3,gold);
    dot(left+14,100,5,light);
    for(let row=0;row<14;row++){
      const half=Math.floor(3+row*.85);
      box(left+15-half,85+row,half*2,1,ink);
      box(left+17-half,85+row,half*2-4,1,'#238174');
      box(left+17-half,85+row,2,1,aqua);
    }
    rim(left,97,30,4,'#ffcc5c');
    for(let step=0;step<45;step++)box(left-step*.37,102+step,30+step*.75,1,'#ffe68822');
  }
  function room(state){
    const canvas=document.querySelector('#room');
    const width=Math.ceil(innerWidth*150/innerHeight)*2;
    begin(canvas,width,300);
    ctx.translate(width/2,0);
    for(let pos=80;pos<=width/2+10;pos+=96){
      shelves(pos);shelves(-pos-96);
    }
    view();
    for(const left of [-83,70]){
      for(let vine=0;vine<5;vine++){
        const start=left+random(11);
        const end=20+random(55);
        beam(start,0,start,end,1,'#485339');
        for(let bud=6;bud<end;bud+=5)soft(start+random(6)-4,bud,6,5,2,[leaf,'#345940','#82ae4a'][random(3)]);
      }
    }
    wood(-width/2,0,width,9);
    if(width>235)lamp(-109);
    flower(73,143);
    books(-78,142,4);
    if(state.decorate){
      wood(-79,116,26,6);
      rim(-75,104,19,12,light);box(-73,106,15,8,red);
      dot(-67,110,3,gold);
    }
    if(state.stars>=5){
      for(let left=-90;left<92;left++){
        const down=27+8*Math.cos(left/17);
        box(left,down,1,1,dark);
        if(left%12===0){dot(left,down+3,2,gold);dot(left,down+3,1,light);}
      }
    }
    if(state.stars>=10){
      rim(53,47,22,35,light);
      box(55,49,18,26,'#288079');dot(64,59,6,gold);
      box(57,76,14,2,clay);
    }
    for(let top=154;top<300;top+=19){
      wood(-width/2-1,top,width+2,20,top%2?'#bf6741':'#d37d47');
      for(let mark=0;mark<width/6;mark++)box(random(width)-width/2,top+3+random(13),random(21)+4,1,mark%2?'#f8ba6955':'#81383066');
    }
    for(let index=0;index<5;index++)box(-width/2,155+index,width,1,'#59263566');
    for(let row=0;row<73;row++){
      const half=98+Math.floor(row*.44);
      box(-half,166+row,half*2,1,ink);
      if(row<2||row>68)continue;
      box(-half+2,166+row,half*2-4,1,row%9===0?'#438787':'#236466');
      for(let col=-9;col<10;col++)box(col*(half-5)/10,166+row,1,1,'#3c8181');
    }
    if(width>292){
      rim(-159,172,25,35,'#f7d896');
      for(let pos=0;pos<6;pos++)box(-155,178+pos*4,15-random(6),1,'#bb8256');
      beam(-136,183,-144,212,3,dark);beam(-135,182,-143,211,2,gold);
      dot(146,179,14,ink);dot(146,178,12,clay);dot(146,177,10,light);dot(146,178,8,dark);
      rim(122,201,44,6,dark);box(123,203,42,1,gold);rim(153,199,22,9,'#b94035');
    }
  }
  function knob(left,top,radius,color=gold){
    dot(left,top+1,radius+1,ink);dot(left,top,radius,dark);
    dot(left,top-1,radius-1,color);dot(left-1,top-2,radius-3,light);
    box(left-1,top-radius,2,radius-2,dark);
  }
  function speaker(left,top,size){
    dot(left,top,size,ink);dot(left,top,size-2,gold);dot(left,top,size-4,'#5b3b40');
    for(let row=-size+5;row<size-4;row+=3){
      const half=Math.round(Math.sqrt((size-4)**2-row**2));
      box(left-half,top+row,half*2,1,'#d49154');
    }
    dot(left,top,Math.floor(size/2),ink);
    dot(left,top,Math.floor(size/2)-2,'#684043');
    dot(left,top,Math.floor(size/4),clay);
    box(left-3,top-3,3,2,light);
  }
  function radio(step){
    beam(114,32,143,4,3,ink);beam(115,31,144,3,1,light);dot(145,4,3,dark);
    soft(41,9,78,25,5,ink);soft(44,12,72,22,4,red);soft(47,16,66,19,3,ink);
    ctx.clearRect(50,19,60,15);
    box(48,12,60,1,gold);
    for(const left of [24,118])rim(left,94,18,9,dark);
    soft(8,26,144,72,7,ink);soft(11,28,138,67,6,'#883335');
    soft(11,28,138,63,6,'#de553f');soft(13,29,134,58,5,'#ff8053');
    soft(14,32,132,55,5,'#e35139');
    box(18,29,39,2,'#ffdf88');box(60,29,9,2,'#ffd08a');
    soft(15,36,130,52,4,ink);soft(17,37,126,49,4,'#d89658');
    soft(18,37,124,46,3,'#ffe3a1');
    speaker(47,60,21);
    for(let pos=0;pos<2;pos++){
      rim(71,42+pos*16,67,16,'#267077',dark,2);
      for(let index=0;index<19;index++)box(76+index*3,46+pos*16,1,index%3?3:6,light);
      box(108-pos*17,44+pos*16,2,12,'#ff6741');
    }
    box(71,56,67,11,'#ffe3a1');box(71,64,67,5,'#ffe3a1');
    box(70,57,70,5,'#ffd083');
    for(let index=0;index<5;index++)rim(73+index*7,71,7,9,index===4?'#d94931':light,dark);
    if(step>1)knob(124,72,9);
    else {dot(124,72,9,dark);dot(124,72,6,ink);dot(124,72,2,'#a88b68');}
    dot(65,78,3,ink);dot(65,78,2,step>=3?'#67dd67':'#b93837');
  }
  function disc(left,top,number){
    dot(left,top,36,ink);
    for(let rad=33;rad>=14;rad-=1)dot(left,top,rad,rad%3===0?'#534259':'#292339');
    for(let index=0;index<5;index++)beam(left-23+index,top-20-index,left-9,top-8-index,1,'#7b7485');
    dot(left,top,14,number===7?'#ed7752':aqua);
    dot(left,top-4,2,ink);
    ctx.fillStyle=ink;ctx.font='bold 10px monospace';ctx.fillText(number===7?'07':'17',left-6,top+8);
  }
  function deck(step){
    soft(9,23,142,72,6,ink);soft(12,25,136,66,5,'#396678');
    rim(16,30,128,56,aqua,dark,2);rim(23,35,114,39,'#4f404c',ink,2);
    for(const left of [50,110]){
      dot(left,54,16,ink);dot(left,54,13,light);dot(left,54,8,dark);dot(left,54,4,gold);
      for(let index=0;index<4;index++)box(left-1+Math.round(6*Math.sin(index*1.57)),53+Math.round(6*Math.cos(index*1.57)),3,3,light);
    }
    rim(71,45,18,18,clay);
    for(let index=0;index<6;index++)rim(33+index*16,77,14,10,index===step?clay:light);
  }
  function cabinet(step){
    wood(20,12,120,84);rim(26,18,108,70,'#a75437',ink,2);
    speaker(57,53,27);speaker(108,40,15);speaker(108,72,12);
    for(const [left,top] of [[29,21],[131,21],[29,85],[131,85]])if(step===0)knob(left,top,4);
    if(step===1){
      rim(37,27,86,52,'#397766',ink,2);
      for(let index=0;index<6;index++)beam(46+index*11,32,49+index*11,72,2,gold);
      rim(69,44,22,18,dark);
    }
  }
  function object(canvas,kind,step=0,dust=[]){
    begin(canvas,160,110);
    soft(4,94,152,12,5,'#241c3399');
    if(kind===0)radio(step);
    if(kind===1){disc(41,56,17);disc(119,56,7);}
    if(kind===2)cabinet(step);
    if(kind===3)deck(step);
    if(kind===4){
      wood(7,10,146,88);rim(13,16,134,75,'#336265',ink,2);
      disc(55,53,7);
      knob(125,72,10);
      beam(117,31,95,69,5,ink);beam(118,31,96,69,3,light);
      dot(119,32,9,ink);dot(119,31,6,gold);
    }
    for(const [left,top] of dust){
      for(let index=0;index<44;index++){
        box(left+random(20)-10,top+random(14)-7,1+random(6),1+random(4),'#ad92678f');
      }
    }
  }
  function avatar(canvas,level){
    begin(canvas,28,28);
    soft(0,0,28,28,4,'#328d8a');
    soft(3,21,22,10,4,ink);box(5,23,18,5,'#da6643');
    rim(9,17,10,8,clay);soft(4,5,20,16,4,ink);
    soft(6,8,16,13,3,'#ef9d64');box(8,11,13,8,'#ffce89');
    box(6,9,4,5,dark);box(20,10,2,6,red);
    box(10,14,2,3,ink);box(18,14,2,3,ink);box(13,18,4,1,dark);
    soft(3,3,21,9,3,ink);soft(4,4,19,6,2,level>=6?clay:'#f7b94e');
    box(8,9,18,3,dark);box(10,9,15,2,'#ff833d');box(7,5,9,2,light);
    if(level>1){rim(7,23,3,6,light);rim(19,23,3,6,light);}
  }
  function item(canvas,kind){
    begin(canvas,24,24);
    if(kind==='coin'){dot(12,12,10,dark);dot(12,12,9,clay);dot(12,11,8,gold);dot(12,11,6,'#ef9037');box(10,7,4,9,light);box(5,6,3,2,light);}
    if(kind==='part'){for(let index=0;index<8;index++)rim(9+8*Math.sin(index*.785),9+8*Math.cos(index*.785),6,6,'#a2c5d3');dot(12,12,8,ink);dot(12,12,7,'#afcdd4');dot(12,12,4,'#364258');}
    if(kind==='book'){rim(4,3,17,19,'#b54931');rim(5,4,15,15,red);box(6,5,2,14,gold);box(10,8,8,4,light);box(7,19,13,2,light);}
    if(kind==='box'){rim(7,3,10,9,gold,ink,2);rim(1,7,22,14,'#b24732',ink,2);rim(1,8,22,6,clay);rim(10,12,5,5,gold);}
    if(kind==='shop'){rim(4,8,16,14,light);rim(9,14,7,8,'#88503c');for(let index=0;index<5;index++)rim(2+index*4,5,5,7,index%2?light:'#e3583b');}
    if(kind==='award'){rim(6,12,12,11,red);dot(12,10,9,ink);dot(12,10,8,gold);dot(12,10,6,clay);dot(12,10,4,light);}
    if(kind==='cloth'){for(let row=0;row<16;row++){const start=7-Math.floor(row/3);box(start,4+row,15,1,ink);if(row>0&&row<15)box(start+1,4+row,13,1,row%4?'#89d7d1':'#4cb1b7');}box(9,6,6,2,light);}
    if(kind==='lens'){beam(4,17,5,16,5,ink);beam(3,19,11,11,4,ink);beam(4,19,12,11,2,clay);dot(15,9,8,ink);dot(15,9,7,gold);dot(15,9,5,'#54b9c8');box(12,6,5,2,light);}
    if(kind==='bit'){beam(3,18,18,3,4,ink);beam(4,18,19,3,2,'#d3ece5');beam(3,16,9,10,6,ink);beam(4,16,10,10,4,clay);}
    if(kind==='ears'){dot(12,11,10,ink);dot(12,11,8,gold);dot(12,12,7,ink);ctx.clearRect(6,10,12,13);rim(1,11,7,10,aqua);rim(16,11,7,10,aqua);}
    if(kind==='meter'){rim(4,1,16,22,clay,ink,2);rim(7,4,10,6,aqua);knob(12,16,4);}
    if(kind==='record'){dot(12,12,10,ink);dot(12,12,5,clay);dot(12,12,2,light);}
  }
  function show(canvas,complete){
    begin(canvas,180,62);
    box(0,0,180,62,ink);
    rim(2,2,176,58,'#233251',gold);
    for(let spot=0;spot<40;spot++)box(5+random(170),4+random(43),1,1,light);
    for(const start of [4,145]){
      for(let row=0;row<49;row++){
        const length=16+Math.round(Math.cos(row/10)*12);
        const left=start===4?start:176-length;
        box(left,row+3,length,1,'#ab393d');
        box(left+3,row+3,3,1,'#ef6448');
      }
    }
    for(let lamp=0;lamp<14;lamp++)dot(31+lamp*9,7,1,lamp%2?light:gold);
    rim(33,11,114,22,complete?'#953e4c':'#356264',gold);
    ctx.font='bold 13px Microsoft YaHei';
    ctx.fillStyle=light;
    ctx.fillText('海 风 剧 场',56,27);
    for(const [left,hair,coat] of [[52,'#734341',clay],[90,ink,aqua],[128,'#dbd6c4',gold]]){
      soft(left-10,37,20,16,4,hair);
      soft(left-8,42,16,12,3,'#f7b072');
      box(left-5,45,2,3,ink);box(left+4,45,2,3,ink);box(left-2,50,5,1,dark);
      soft(left-12,54,24,5,2,coat);
    }
  }
  return {room,object,avatar,item,show};
})();
