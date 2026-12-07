import test from 'node:test';
import assert from 'node:assert/strict';
import {bindFileDrop, catalogFrom, editChoice, mergeCatalogs, readTextFile, sampleOrigins, validateCatalog} from '../dist/intake.mjs';
import {categories, findConflicts, missingFields, validateBackup} from '../dist/review-model.mjs';
import {validateCandidates} from '../dist/model-validation.mjs';

const fresh = () => ({category:[],origin:[]});
const med = 'Medical Bill';
const base = {id:'a',matter:'PI-1042',category:med,text:'',facts:[],history:[]};

test('TXT files are read locally including upper-case extensions, empty selection is a no-op',async () => {
  const f = new File(['A fictional bill'],'Bill.TXT',{type:'text/plain'});
  assert.deepEqual(await readTextFile([f]),{name:'Bill.TXT',contents:'A fictional bill'});
  assert.equal(await readTextFile([]),null);
  const limit = new File(['a'.repeat(1000000)],'max.txt');
  assert.equal((await readTextFile([limit])).contents.length,1000000);
});

test('rejects multi-file, non-TXT, oversized, blank, binary, malformed UTF-8 and unreadable entries before replacing the draft',async () => {
  const f = new File(['x'],'a.txt');
  for (const bad of [[f,f],[new File(['a'],'a.pdf')],[new File(['a'.repeat(1000001)],'big.txt')],
    [new File([' \n '],'e.txt')],[new File(['A\0B'],'b.txt')],[new File([new Uint8Array([0xc3,0x28])],'encoding.txt')],[{name:'f.txt',size:1,arrayBuffer(){throw Error()}}]]) {
    await assert.rejects(readTextFile(bad),Error);
  }
});

test('two drop areas use one chooser and delegate file collections unchanged',() => {
  const files = [new File(['source'],'case.txt')], calls = [];
  const input = {value:'cleared before reuse',click(){calls.push('browse')}};
  const makeArea = () => {
    const area = Object.assign(new EventTarget(),{classList:{add(){},remove(){}}});
    const trigger = new EventTarget();
    bindFileDrop(area,input,trigger,(found,zone)=>calls.push([found,zone]));
    return {area,trigger};
  };
  for (const {area,trigger} of [makeArea(),makeArea()]) {
    trigger.dispatchEvent(new Event('click'));
    const drop = Object.assign(new Event('drop',{cancelable:true}),{dataTransfer:{types:['Files'],files}});
    area.dispatchEvent(drop);
    assert.equal(drop.defaultPrevented,true);
    assert.deepEqual(calls.splice(0),['browse',[files,area]]);
    assert.equal(input.value,'');
  }
});

test('custom choices retain entered casing, deduplicate, rename, and leave earlier documents unchanged',() => {
  const old = {...base,category:'Intake note'};
  const initial = editChoice(fresh(),'category',' Intake note ',categories);
  const duplicate = editChoice(initial.catalog,'category','INTAKE NOTE',categories);
  assert.equal(duplicate.value,'Intake note');
  assert.equal(duplicate.catalog.category.length,1);
  const renamed = editChoice(duplicate.catalog,'category','Clinic note',categories,duplicate.value);
  assert.deepEqual(renamed.catalog.category,['Clinic note']);
  assert.equal(old.category,'Intake note');
  const builtIn = editChoice(fresh(),'origin','harbor physical therapy',sampleOrigins);
  assert.equal(builtIn.value,'Harbor Physical Therapy');
  assert.deepEqual(builtIn.catalog.origin,[]);
  assert.deepEqual(editChoice(renamed.catalog,'category','medical bill',categories).catalog,renamed.catalog);
  assert.throws(()=>editChoice(renamed.catalog,'category','Medical Bill',categories,'Clinic note'));
  assert.throws(()=>editChoice(fresh(),'origin','Example\nSource'));
  assert.throws(()=>editChoice(fresh(),'origin','x'.repeat(201)));
});

test('backup round trip retains custom category, sender and unused choices while older backups recover metadata',() => {
  const source = {reviews:[{...base,category:'Clinic notes',detectedCategory:med,categoryOverride:true,origin:'Fictional clinic'}],
    intakeCatalog:{category:['Clinic notes','Old records'],origin:['Fictional clinic','Demo clinic']}};
  const backup = JSON.parse(JSON.stringify(source));
  assert.deepEqual(validateBackup(backup),source.reviews);
  assert.deepEqual(catalogFrom(backup,categories),source.intakeCatalog);
  const legacy = {reviews:[{...base,origin:'Example Practice'}]};
  assert.deepEqual(catalogFrom(legacy,categories),{category:[],origin:['Example Practice']});
  assert.deepEqual(mergeCatalogs(source.intakeCatalog,{category:['clinic notes','Chronology'],origin:[]}).category,['Clinic notes','Old records','Chronology']);
  assert.throws(()=>validateBackup({...backup,intakeCatalog:{category:['OK','ok'],origin:[]}}));
  assert.throws(()=>validateBackup({reviews:[{...base,category:'a'.repeat(81)}]}));
  assert.throws(()=>validateCatalog({origin:['ok'],category:null}));
});

test('a filing label preserves medical-bill checks and comparable approved dates without enlarging the AI schema',() => {
  const provider = {label:'Provider',original:'Harbor'}, date = {label:'Treatment date',status:'Pending Review',value:'October 19'};
  const r = {...base,detectedCategory:med,category:'Invoices',facts:[provider,date]};
  assert.ok(missingFields(r).includes('Amount'));
  const earlier = {...base,id:'b',facts:[provider,{...date,value:'October 12',status:'Approved'}]};
  assert.equal(findConflicts(r,date,[earlier]).length,1);
  assert.throws(()=>validateCandidates('x',{category:'Invoices',facts:[]}));
});
