// Optional signed-out UI checks. Start the local app before running this file.
// Install Playwright in your test environment, outside the production bundle.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://127.0.0.1:4173/';
const key = 'cen4010-matter-review-v1';
const documentText = 'FICTIONAL MEDICAL BILL\nMatter: PI-1042\nPatient: Jordan Ellis\nProvider: Fictional Clinic\nTreatment date: 2026-10-23\nAmount: $70.00';
const rows = [1280, 390, 320];

(async () => {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? {channel:process.env.CHROME_CHANNEL} : {});
  try {
    for (const width of rows) {
      const ctx = await browser.newContext({viewport:{width,height:840}});
      try {
        const p = await ctx.newPage();
        p.setDefaultTimeout(12000);
        const errors = [];
        p.on('pageerror', err => errors.push(err.message));
        ctx.on('request', req => {
          assert.equal(new URL(req.url()).origin, new URL(url).origin);
          assert.equal(req.method(), 'GET');
        });
        const l = s => p.locator(s);
        const state = () => p.evaluate(k=>JSON.parse(localStorage.getItem(k)), key);
        const fits = async () => assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth), 'horizontal overflow');
        async function chooseMode(mode) {
          await l('#settings-toggle summary').click();
          await l('#engine').selectOption(mode);
          await l('#settings-toggle summary').click();
        }
        async function choice(kind, value) {
          const area = l('[data-choice="'+kind+'"]');
          await area.locator('[data-choice-add]').click();
          await l('#'+kind+'-entry').fill(value);
          await area.locator('[data-choice-save]').click();
          assert.equal(await l('#'+kind).inputValue(),value);
        }
        async function drop(name, text) {
          await l('#drop-home').evaluate((area, data)=>{
            const dt = new DataTransfer();
            dt.items.add(new File([data.text],data.name,{type:'text/plain'}));
            area.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));
          },{name,text});
        }

        await p.goto(url);
        await l('#sample').waitFor();
        await fits();
        assert.ok(await l('#workspace-back').isHidden());
        await chooseMode('rules');
        await l('#bill-sort').selectOption('new');
        assert.match(await l('#bill-rows li').first().innerText(),/Follow-up bill/);
        await l('#bill-query').fill('zzzz-no-bill');
        assert.equal(await l('#bill-rows li:visible').count(),0);
        await l('#bill-reset').click();
        await l('#bill-calendar-toggle').click();
        await l('#bill-days [data-day="2026-10-12"]').click();
        await fits();
        await l('#bill-agenda button').filter({hasText:'Therapy bill'}).click();
        await l('#workspace-back').click();
        assert.ok(await l('#bill-calendar').isVisible());
        assert.equal(await l('#bill-days [aria-pressed="true"]').getAttribute('data-day'),'2026-10-12');
        await l('#workspace-back').click();
        assert.equal(await l('#bill-days [aria-pressed="true"]').count(),0);
        await l('#workspace-back').click();
        assert.equal(await l('#bill-list-toggle').getAttribute('aria-pressed'),'true');
        await l('#sample').click();
        await l('.field-row[open] .mr-date-trigger').click();
        await l('.mr-calendar [data-day="2026-10-13"]').click();
        assert.equal(await l('.field-row[open] .field-value').inputValue(),'2026-10-13');
        await p.getByRole('button',{name:'Approve date & compare',exact:true}).click();
        assert.equal(await l('.date-note strong').innerText(),'6 days apart');
        await l('[data-view="saved"]').click();
        await l('#workspace-back').click();
        assert.ok(await l('.earlier-source').isVisible());
        await p.getByRole('button',{name:'Flag for follow-up Treatment date'}).click();
        await l('.queue-due .mr-date-trigger').click();
        await l('.mr-calendar [aria-current="date"]').click();
        const due = await l('.queue-due input').inputValue();
        assert.match(due,/^\d{4}-\d\d-\d\d$/);
        await l('.queue-notes textarea').fill('Checked both fictional bills.');
        await p.getByRole('button',{name:'Mark completed',exact:true}).click();
        assert.equal((await state()).current.tasks[0].due,due);
        await l('.identity').click();
        await drop('bad.pdf','Example');
        await l('#home-file-error').waitFor();
        assert.equal((await state()).reviews.length,2);
        await drop('Fictional statement.txt',documentText);
        await l('#document').waitFor();
        assert.equal(await l('#document').inputValue(),documentText);
        if (!await l('#category').isVisible()) await l('#intake-details summary').click();
        await choice('category','Therapy invoice');
        await choice('origin','Fictional Billing Office');
        await l('[data-view="saved"]').click();
        await l('#workspace-back').click();
        assert.equal(await l('#category').inputValue(),'Therapy invoice');
        assert.equal(await l('#origin').inputValue(),'Fictional Billing Office');
        assert.equal(await l('#document').inputValue(),documentText);
        await l('#analyze').click();
        await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.current?.filename==='Fictional statement.txt',key);
        assert.equal((await state()).current.category,'Therapy invoice');
        await l('[data-view="saved"]').click();
        await l('#search').fill('Fictional Billing Office');
        assert.equal(await l('.document-row').count(),1);
        await l('#saved-filter').selectOption('flagged');
        assert.equal(await l('.document-row').count(),0);
        await l('#saved-filter').selectOption('pending');
        assert.equal(await l('.document-row').count(),1);
        await l('.document-action').click();
        await l('#workspace-back').click();
        assert.equal(await l('#search').inputValue(),'Fictional Billing Office');
        await l('.identity').click();
        await l('#bill-query').fill('Fictional statement');
        assert.equal(await l('#bill-rows li').count(),1);
        await l('#bill-calendar-toggle').click();
        await l('#bill-days [data-day="2026-10-23"]').waitFor();
        await l('#matter').selectOption('PI-1086');
        assert.ok(await l('#bill-empty').isVisible());
        assert.ok(await l('#workspace-back').isHidden());
        await fits();
        await l('#start-document').click();
        if (!await l('#origin').isVisible()) await l('#intake-details summary').click();
        await l('#origin').selectOption('Fictional Billing Office');
        assert.equal(await l('#origin').inputValue(),'Fictional Billing Office');
        assert.deepEqual(errors,[]);
        console.log(width+'px passed: calendar, correction, follow-up, upload, metadata, search and Back');
      } finally { await ctx.close(); }
    }
  } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
