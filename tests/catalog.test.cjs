const test = require('node:test');
const assert = require('node:assert/strict');
global.window = {};
require('../assets/js/data.js');
const catalog = window.AromoCatalog;
const item = {brand:'Lattafa',name:'Test',section:0,ph:[],v:[['100 мл тестер',80,100],['100 мл',90,null]]};
const files = {
  'catalog.json': {brands:['Old'],items:[[1,0,0,'Deleted',1,'',0],[2,1,0,'Edited',2,'',0],[3,1,0,'Base',80,'',0]]},
  'shop.json': {admin_api:'https://example.org'},
  changes: {1:null,2:item,4:item},
  '0.json': {3:item}
};
global.fetch = async url => {
  const data = files[String(url).split('/').pop()];
  return {ok:!!data, json:async()=>data};
};
test('merge additions, replacements and deletions, keep exact variants',async()=>{
  const {products,offline}=await catalog.load();
  assert.ok(!offline);
  assert.deepEqual(products.map(p=>p.id),['4','2','3']);
  assert.equal(products[1].min,80);
  assert.equal(products[1].b,'Lattafa');
  assert.equal(products[2].options,undefined);
  await catalog.details(products[2]);
  assert.deepEqual(products[2].options.map(v=>[v.title,v.price,v.old]),item.v);
  assert.ok(catalog.matcher('латтафа test')(catalog.norm('Lattafa Test')));
});
test('flag unavailable edits and retain base catalog',async()=>{
  files.changes=null;
  const result=await catalog.load();
  assert.equal(result.offline,true);
  assert.deepEqual(result.products.map(p=>p.id),['1','2','3']);
});

test('hide under 3 ml, keep master indices and use optional minimum-price sidecar',async()=>{
  files.changes = {
    2:{...item,v:[['2 мл',20,null],['3 мл',30,null],['100 мл',90,null]]},
    4:{...item,v:[['1,5 мл',20,null]]},
  };
  files['min3.json'] = {1:null,3:70};
  const {products}=await catalog.load();
  assert.deepEqual(products.map(p=>p.id),['2','3']);
  assert.deepEqual(products[0].options.map(v=>[v.title,v.index]),[['3 мл',1],['100 мл',2]]);
  assert.equal(products[0].min,30);
  assert.equal(products[1].min,70);
});

test('hides the four brands in source cards and overrides without shifting variant indices',async()=>{
  files['catalog.json'] = {brands:['Marc-Antoine Barrois','Fueguía 1833','Au Pays de la Fleur d’Oranger','Filippo Sorcinelli'],items:[
    [11,0,0,'Ganymede',100,'',1],[12,0,1,'Perfume',100,'',1],
    [13,0,2,'Keep',100,'',1],[14,0,3,'Remove',100,'',1],
  ]};
  files['1.json'] = {13:{...item, v:[['2 мл',20,null],['3 мл',30,null]]}};
  files['min3.json'] = {};
  files.changes = {
    11:{...item,brand:'Other name'},
    21:{...item,brand:'Etat Libre d’Orange'},
    22:{...item,brand:'Etat Libre De Orange'},
    23:{...item,brand:'Philipp Sarchineli'},
    24:{...item,brand:'Fueegia'},
    25:{...item,brand:'Philipp Plein'},
  };
  const {products}=await catalog.load();
  assert.deepEqual(products.map(p=>p.id),['25','13']);
  await catalog.details(products[1]);
  assert.deepEqual(products[1].options.map(x=>[x.title,x.index]),[['3 мл',1]]);
});
