import * as T from 'three';
import {businessPlacements,civicBuildings,mappedBusinesses} from './map/bazar-businesses.js?v=resort';

const prefixes=[
  ['Karnali','कर्णाली'],['Chisapani','चिसापानी'],['Seti','सेती'],['Sajha','साझा'],
  ['Janasewa','जनसेवा'],['Himali','हिमाली'],['Sangam','सङ्गम'],['Naya Bihani','नयाँ बिहानी'],
  ['Sajilo','सजिलो'],['Laligurans','लालीगुराँस'],['Diyo','दियो'],['Pipal Chautari','पीपल चौतारी'],
  ['Sunakhari','सुनाखरी'],['Pragati','प्रगति'],['Sahayatri','सहयात्री'],['Purbeli','पूर्वेली'],
  ['Belauti','बेलौती'],['Nawa Jyoti','नव ज्योति'],['Miteri','मितेरी'],['Kalika','कालिका'],
  ['Kailali','कैलाली'],['Srijana','सिर्जना'],['Sajani','सजनी'],['Chautara','चौतारा']
];
const trades=[
  ['Kirana','किराना'],['General Store','जनरल स्टोर'],['Tailors','टेलर्स'],
  ['Fancy Store','फेन्सी स्टोर'],['Tea Shop','चिया पसल'],['Fruit Shop','फलफूल पसल'],
  ['Fresh Vegetables','ताजा तरकारी'],['Hardware','हार्डवेयर'],['Cycle Repair','साइकल मर्मत'],
  ['Mobile Repair','मोबाइल मर्मत'],['Shoe Store','जुत्ता पसल'],['Stationery','स्टेसनरी'],
  ['Dairy','डेरी'],['Bakery','बेकरी'],['Khaja Ghar','खाजा घर'],['Momo Corner','मःमः कर्नर'],
  ['Spice Shop','मसला पसल'],['Seed Centre','बीउ केन्द्र'],['Barber Shop','कपाल काट्ने पसल'],
  ['Electric Store','इलेक्ट्रिक पसल'],['Agrovet','एग्रोभेट'],['Bike Workshop','बाइक वर्कसप'],
  ['Photo & Print','फोटो तथा प्रिन्ट'],['Sweets','मिठाई पसल'],['Grain Shop','अन्न पसल'],
  ['Housewares','घरायसी सामान'],['Readymade Garments','रेडिमेड कपडा'],['Cold Store','कोल्ड स्टोर'],
  ['Dal Bhat House','दालभात घर'],['Footwear Repair','जुत्ता मर्मत'],['Repair Centre','मर्मत केन्द्र']
];
const playful=[
  ['Momo Made Me Late','मःमःले ढिलो गरायो'],
  ['Chiya First','पहिले चिया'],
  ['Just One More Sel Roti','अझै एउटा सेलरोटी'],
  ['Noisy Goat Kirana','हल्ला गर्ने बाख्रा किराना'],
  ['My Other Ride Is a Buffalo','मेरो अर्को सवारी भैँसी हो'],
  ['Spicy Enough to Call Home','घर सम्झाउने पिरो']
];
const palettes=[
  ['#214b61','#fff8df','#d5b775'],['#e9d8ad','#472923','#aa493d'],
  ['#315043','#f6f0d1','#9db18b'],['#79372f','#fff2d1','#e8ac64'],
  ['#e5e3d7','#234457','#638b9b']
];
const nepaliFont='700 42px "Noto Sans Devanagari", "Nirmala UI", sans-serif';

export function matchBazarBuildings(footprints){
  const choices=[];
  for(const [id,x,z,english,nepali,civic] of [...mappedBusinesses,...civicBuildings]){
    const location=new T.Vector2(x,z);
    const placement=businessPlacements.get(id);
    if(placement){
      const [px,pz]=placement.vertex;
      const footprint=footprints.find(points=>points.some(([vx,vz])=>vx===px&&vz===pz));
      if(footprint) choices.push({id,location,footprint,name:[english,nepali],facade:placement.facade,distance:-1});
      continue;
    }
    for(const footprint of footprints){
      if(footprint.length<3) continue;
      let distance=Infinity,inside=false;
      for(let i=0,j=footprint.length-1;i<footprint.length;j=i++){
        const [ax,az]=footprint[j],[bx,bz]=footprint[i];
        if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax) inside=!inside;
        const dx=bx-ax,dz=bz-az,lengthSq=dx*dx+dz*dz;
        const t=lengthSq?T.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/lengthSq,0,1):0;
        distance=Math.min(distance,Math.hypot(x-ax-t*dx,z-az-t*dz));
      }
      if(inside||distance<=26) choices.push({id,location,footprint,name:[english,nepali],civic,distance:inside?0:distance});
    }
  }
  const assigned=new Map(),used=new Set();
  for(const entry of choices.sort((a,b)=>a.distance-b.distance)){
    if(used.has(entry.id)||assigned.has(entry.footprint)) continue;
    used.add(entry.id);
    assigned.set(entry.footprint,entry);
  }
  return assigned;
}

export function assignStorefrontNames(storefronts){
  // Give mapped businesses first choice, then spread the remaining boards across the bazar.
  const assigned=new Map(storefronts.filter(shop=>shop.name).map(shop=>[shop,shop.name]));
  const civicCount=storefronts.filter(shop=>shop.civic).length;
  const capacity=Math.round((storefronts.length-civicCount)*.7)+civicCount;
  const fictional=storefronts.filter(shop=>!assigned.has(shop))
    .sort((a,b)=>a.rank-b.rank).slice(0,Math.max(0,capacity-assigned.size));
  for(const [index,shop] of fictional.entries()){
    const joke=(index-5)/37;
    if(Number.isInteger(joke)&&playful[joke]){
      assigned.set(shop,playful[joke]);
      continue;
    }
    const serial=index*97%(prefixes.length*trades.length);
    const prefix=prefixes[serial%prefixes.length],trade=trades[Math.floor(serial/prefixes.length)];
    assigned.set(shop,[prefix[0]+' '+trade[0],prefix[1]+' '+trade[1]]);
  }
  return assigned;
}

export async function addStorefrontSigns(scene,assigned){
  if(!assigned.size) return;
  const boards=[...assigned];
  const glyphs=boards.map(([,name])=>name[1]).join(' ');
  await document.fonts.load(nepaliFont,glyphs).catch(()=>{});

  // Keep each board surrounded by its own background through the first
  // mip levels. Without gutters, neighbouring signs bleed into one another.
  const width=384,height=112,pad=12,columns=5,perAtlas=75;
  const strideX=width+2*pad,strideY=height+2*pad;
  for(let offset=0;offset<boards.length;offset+=perAtlas){
    const batch=boards.slice(offset,offset+perAtlas);
    const canvas=document.createElement('canvas');
    canvas.width=strideX*columns;
    canvas.height=strideY*Math.ceil(batch.length/columns);
    const ctx=canvas.getContext('2d');
    ctx.textAlign='center';
    ctx.textBaseline='alphabetic';
    const positions=[],uvs=[];
    for(const [index,[shop,[english,nepali]]] of batch.entries()){
      const x=(index%columns)*strideX+pad,y=Math.floor(index/columns)*strideY+pad;
      const [background,lettering,border]=shop.civic==='police'?['#193c64','#fff9e6','#9db8cb']:
        shop.civic==='hospital'?['#275c57','#fff9e6','#abd9c8']:palettes[shop.rank%palettes.length];
      ctx.fillStyle=background;
      ctx.fillRect(x-pad,y-pad,strideX,strideY);
      ctx.strokeStyle=border;
      ctx.lineWidth=3;
      ctx.strokeRect(x+5,y+5,width-10,height-10);
      ctx.fillStyle=lettering;
      ctx.font=nepaliFont;
      ctx.fillText(nepali,x+width/2,y+51,width-24);
      ctx.font='700 28px system-ui, sans-serif';
      ctx.fillText(english,x+width/2,y+89,width-24);

      const centerX=shop.x+shop.normal.x*shop.depth,centerZ=shop.z+shop.normal.y*shop.depth;
      const point=(side,h)=>[centerX+shop.normal.y*side,shop.y+h,centerZ-shop.normal.x*side];
      const half=shop.width/2;
      const corners=[point(-half,-.25),point(half,-.25),point(half,.25),point(-half,.25)];
      const left=(x+2)/canvas.width,right=(x+width-2)/canvas.width;
      const top=1-(y+2)/canvas.height,bottom=1-(y+height-2)/canvas.height;
      const uv=[[left,bottom],[right,bottom],[right,top],[left,top]];
      for(const corner of [0,1,2,0,2,3]){
        positions.push(...corners[corner]);
        uvs.push(...uv[corner]);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
    geometry.computeVertexNormals();
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;
    const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({map:texture,roughness:.83}));
    mesh.name='Chisapani Bazar storefront signs';
    mesh.receiveShadow=true;
    scene.add(mesh);
  }
}
