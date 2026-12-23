// Functional browser regression for shelf tags: category tabs, per-book
// assignment, status override, persistence across a reload, and tag
// rename/delete. The real Host and Client run in isolated Chrome; the DSH shell
// is a test double, matching the other browser suites.
// Run: node tests/shelf-tags.mjs (needs Chrome and React UMD fixtures).
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
import { prepareBrowserEnvironment, browserLaunchArgs, navigateTestPage } from './helpers/browser-env.mjs'
import { TAG_LIMITS } from '../tags.js'
import { zipSync, strToU8 } from '../assets/fflate.mjs'

const pluginDir = fileURLToPath(new URL('../', import.meta.url))
const temporary = await mkdtemp(join(tmpdir(), 'bookshelf-tags-browser-'))
process.env.DSH_HOME = join(temporary, 'home')
import { applyTestHost as apply } from './helpers/host-context.mjs'
let route, chrome, socket, server

apply({
  effect: fn => fn(),
  webServer: { register(value) { route = value; return () => {} } },
  logger: { info() {}, warn() {}, error() {} },
})


function epubBytes(title, author) {
  const container = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`
  const opf = `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">urn:uuid:11111111-1111-4111-8111-111111111111</dc:identifier><dc:title>${title}</dc:title><dc:creator>${author}</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ch1" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch1"/></spine></package>`
  const chapter = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>One</title></head><body><h1>One</h1><p>Hello shelf.</p></body></html>`
  const nav = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Nav</title></head><body><nav epub:type="toc"><ol><li><a href="chapter.xhtml">One</a></li></ol></nav></body></html>`
  return zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(container),
    'OEBPS/content.opf': strToU8(opf),
    'OEBPS/chapter.xhtml': strToU8(chapter),
    'OEBPS/nav.xhtml': strToU8(nav),
  })
}

const page = `<!doctype html><html><head><meta charset="utf-8"><style>html,body,#root{height:100%;margin:0}</style></head><body><div id="root"></div>
<script src="/react.js"></script><script src="/react-dom.js"></script>
<script>window.__ModuleLoader__={load(d){window.definition=d}};</script><script src="/client.js"></script>
<script>
window.errors=[];window.addEventListener('error',e=>errors.push(e.message));window.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
const originalError=console.error;console.error=(...args)=>{errors.push(args.map(String).join(' '));originalError(...args)};
const t=(key,p)=>key+(p?'('+Object.entries(p).map(([k,v])=>k+'='+v).join(',')+')':'');
const regs=[];
const plugin=definition.factory(id=>{if(id==='react')return React;throw Error(id)});
plugin.apply({effect:fn=>fn(),locale:{register(){return()=>{}},bind(){return t}},slots:{inject(k,fn){fn()},register(o,C){regs.push({o,C});return()=>{}}}});
const Panel=regs.find(r=>r.o.name==='main').C;
const root=ReactDOM.createRoot(document.getElementById('root'));
window.mount=()=>ReactDOM.flushSync(()=>root.render(React.createElement(Panel,{t})));
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.until=async(fn)=>{const start=Date.now();while(Date.now()-start<12000){if(fn())return;await wait(40)}throw Error('Timed out: '+fn)};
window.check=(condition,message)=>{if(!condition)throw Error(message)};
window.setValue=(el,value)=>{const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;setter.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}))};
window.tab=(test)=>[...document.querySelectorAll('.bs-tab')].find(node=>node.textContent.startsWith(test));
mount();
</script></body></html>`

try {
  // One imported book with no progress starts in the derived "unread" status.
  const { fixtures, chromePath } = await prepareBrowserEnvironment(temporary)
  server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://test').pathname
      const files = {
        '/react.js': join(fixtures, 'node_modules/react/umd/react.development.js'),
        '/react-dom.js': join(fixtures, 'node_modules/react-dom/umd/react-dom.development.js'),
        '/client.js': join(pluginDir, 'client.js'),
      }
      if (path === '/test.html') { res.setHeader('content-type', 'text/html'); res.end(page); return }
      if (files[path]) { res.setHeader('content-type', 'text/javascript'); res.end(await readFile(files[path])); return }
      await route.handler(req, res)
    } catch (error) { res.writeHead(500); res.end(String(error)) }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`

  const imported = await fetch(`${origin}/bookshelf/api/books?name=alpha.epub&title=Alpha&format=epub`, {
    method: 'POST',
    body: epubBytes('Alpha', 'Ada'),
  })
  assert.equal(imported.status, 201)

  chrome = spawn(chromePath, [
    ...browserLaunchArgs(), '--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    `--user-data-dir=${join(temporary, 'chrome')}`, '--remote-debugging-port=0',
    '--window-size=1400,1000', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const browserUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Chrome startup timeout')), 10000)
    let log = ''
    chrome.once('error', error => { clearTimeout(timer); reject(error) })
    chrome.stderr.on('data', chunk => {
      log += chunk
      const match = log.match(/DevTools listening on (ws:\/\/[^\s]+)/)
      if (match) { clearTimeout(timer); resolve(match[1]) }
    })
  })
  const debugOrigin = 'http://' + new URL(browserUrl).host
  const targets = await (await fetch(`${debugOrigin}/json`)).json()
  const target = targets.find(entry => entry.url === 'about:blank')
  assert.ok(target, 'test target')
  socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  await navigateTestPage(socket, `${origin}/test.html`)
  let sequence = 0
  async function evaluate(expression) {
    const id = ++sequence
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.removeEventListener('message', listener); reject(Error('CDP evaluation timeout')) }, 45000)
      const listener = event => {
        const message = JSON.parse(event.data)
        if (message.id !== id) return
        clearTimeout(timer); socket.removeEventListener('message', listener)
        const result = message.result
        if (message.error || result?.exceptionDetails) reject(Error(JSON.stringify(message.error || result.exceptionDetails)))
        else resolve(result?.result?.value)
      }
      socket.addEventListener('message', listener)
      socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    })
  }
  const waitForMount = async () => {
    const startup = Date.now()
    while (true) {
      try { if (await evaluate('Boolean(window.mount && document.querySelector(".bs-shelf"))')) return } catch (error) {
        if (!error.message.includes('Execution context was destroyed')) throw error
      }
      assert.ok(Date.now() - startup < 10000, 'test page initialized')
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }
  await waitForMount()

  // Dismiss the first-run guide before testing actual click targets.
  await evaluate(`(async()=>{
    await until(()=>document.querySelector('.bs-guide-dialog .bs-button-primary'))
    document.querySelector('.bs-guide-dialog .bs-button-primary').click()
    await until(()=>!document.querySelector('.bs-guide-dialog'))
  })()`)
  // The shelf opens on "all" with one book in the derived unread category.
  assert.deepEqual(
    await evaluate(`(async()=>{
      await until(()=>document.querySelectorAll('.bs-tab').length===4 && document.querySelectorAll('.bs-book-title').length===1);
      return [...document.querySelectorAll('.bs-tab')].map(node=>({text:node.textContent,pressed:node.getAttribute('aria-pressed')}));
    })()`),
    [
      { text: 'categoryAll1', pressed: 'true' },
      { text: 'statusUnread1', pressed: 'false' },
      { text: 'statusReading0', pressed: 'false' },
      { text: 'statusFinished0', pressed: 'false' },
    ],
  )

  // A tag created from the manager dialog becomes a category tab.
  await evaluate(`(async()=>{
    document.querySelector('[aria-label="manageTags"]').click();
    await until(()=>document.querySelector('.bs-tag-dialog .bs-tag-new input'));
    setValue(document.querySelector('.bs-tag-dialog .bs-tag-new input'),'心理学');
    [...document.querySelectorAll('.bs-tag-dialog .bs-tag-new button')].find(node=>node.textContent==='createTag').click();
    await until(()=>[...document.querySelectorAll('.bs-tag-name')].some(node=>node.textContent==='心理学'));
    document.querySelector('.bs-tag-dialog [aria-label="dismiss"]').click();
    await until(()=>!document.querySelector('.bs-tag-dialog'));
    await until(()=>document.querySelectorAll('.bs-tab').length===5);
    return tab('心理学').textContent;
  })()`)

  // Per-book dialog assigns the tag and overrides the reading status.
  assert.equal(await evaluate(`(async()=>{
    document.querySelector('.bs-more').click();
    await until(()=>document.querySelector('.bs-cover-menu'));
    [...document.querySelectorAll('.bs-cover-menu button')].find(node=>node.textContent==='bookTags').click();
    await until(()=>document.querySelector('.bs-tag-dialog .bs-tag-choice'));
    [...document.querySelectorAll('.bs-tag-choice')].find(node=>node.textContent==='statusFinished').click();
    await until(()=>[...document.querySelectorAll('.bs-tag-choice')].find(node=>node.textContent==='statusFinished').getAttribute('aria-pressed')==='true');
    [...document.querySelectorAll('.bs-tag-choice')].find(node=>node.textContent==='心理学').click();
    await until(()=>[...document.querySelectorAll('.bs-tag-choice')].find(node=>node.textContent==='心理学').getAttribute('aria-pressed')==='true');
    document.querySelector('.bs-tag-dialog button[type="submit"]').click();
    await until(()=>!document.querySelector('.bs-tag-dialog'));
    await until(()=>document.querySelector('.bs-book-sub') && document.querySelector('.bs-book-sub').textContent.includes('statusFinished'));
    check(!document.querySelector('.bs-card-progress'),'finished books must not show a progress bar');
    await until(()=>tab('statusFinished') && tab('statusFinished').textContent==='statusFinished1' && tab('心理学').textContent==='心理学1');
    return true;
  })()`), true, 'the card shows the manual status and both tabs count the book')

  // Category tabs filter the grid; an empty category explains itself instead of
  // claiming the search found nothing.
  assert.equal(await evaluate(`(async()=>{
    tab('statusFinished').click();
    await until(()=>document.querySelectorAll('.bs-book-title').length===1);
    check(document.querySelector('.bs-tab[aria-pressed="true"]').textContent==='statusFinished1','finished tab selected');
    tab('statusUnread').click();
    await until(()=>document.querySelector('.bs-empty-title') && document.querySelector('.bs-empty-title').textContent==='emptyCategoryTitle');
    [...document.querySelectorAll('.bs-center button')].find(node=>node.textContent==='showAllBooks').click();
    await until(()=>document.querySelectorAll('.bs-book-title').length===1);
    check(tab('categoryAll').getAttribute('aria-pressed')==='true','all tab restored');
    return true;
  })()`), true, 'category tabs filter the grid and the empty category has its own state')

  // Reload: durable state survives; the shelf view returns to "all".
  await navigateTestPage(socket, `${origin}/test.html`)
  await waitForMount()
  assert.equal(await evaluate(`(async()=>{
    await until(()=>document.querySelectorAll('.bs-tab').length===5 && document.querySelectorAll('.bs-book-title').length===1);
    check(tab('statusFinished').textContent==='statusFinished1','manual status persisted');
    check(tab('心理学').textContent==='心理学1','tag assignment persisted');
    check(tab('categoryAll').getAttribute('aria-pressed')==='true','view resets to all after reload');
    check(document.querySelector('.bs-book-sub').textContent.includes('statusFinished'),'finished label after reload');
    check(!document.querySelector('.bs-card-progress'),'no progress bar for finished books after reload');
    return true;
  })()`), true, 'status, assignment and definitions survive a page reload')

  // Renaming a tag updates the tab without touching the assignment.
  assert.equal(await evaluate(`(async()=>{
    document.querySelector('[aria-label="manageTags"]').click();
    await until(()=>document.querySelector('[aria-label="renameTag"]'));
    document.querySelector('[aria-label="renameTag"]').click();
    await until(()=>document.querySelector('.bs-tag-manage-row input'));
    const row=document.querySelector('.bs-tag-manage-row');
    setValue(row.querySelector('input'),'认知科学');
    row.querySelector('.bs-button').click();
    await until(()=>document.querySelector('.bs-tag-name')?.textContent==='认知科学');
    document.querySelector('.bs-tag-dialog [aria-label="dismiss"]').click();
    await until(()=>tab('认知科学') && tab('认知科学').textContent==='认知科学1');
    return true;
  })()`), true, 'renaming a tag keeps its books and updates the tab')

  // Deleting a tag strips the assignment and removes the tab.
  assert.equal(await evaluate(`(async()=>{
    document.querySelector('[aria-label="manageTags"]').click();
    await until(()=>document.querySelector('.bs-tag-manage-row'));
    document.querySelector('.bs-tag-manage-row [aria-label="deleteTag"]').click();
    await until(()=>[...document.querySelectorAll('.bs-tag-manage-row .bs-button')].some(node=>node.textContent==='confirmDeleteTag'));
    [...document.querySelectorAll('.bs-tag-manage-row .bs-button')].find(node=>node.textContent==='confirmDeleteTag').click();
    await until(()=>!document.querySelector('.bs-tag-manage-row'));
    document.querySelector('.bs-tag-dialog [aria-label="dismiss"]').click();
    await until(()=>!document.querySelector('.bs-tag-dialog'));
    await until(()=>document.querySelectorAll('.bs-tab').length===4);
    return true;
  })()`), true, 'deleting the tag removes its tab')

  const listed = await (await fetch(`${origin}/bookshelf/api/books`)).json()
  assert.equal(listed.tags.length, 0, 'no tag definitions remain')
  assert.equal(listed.books.length, 1)
  assert.deepEqual(listed.books[0].tags, [], 'the assignment was stripped')
  assert.equal(listed.books[0].status, 'finished', 'the manual status is independent of tags')
  assert.equal(listed.books[0].statusManual, true)
  assert.deepEqual(await evaluate('window.errors'), [])
  console.log('shelf tags: categories, assignment, status override, rename and delete')
  // Exercise both Host limits using actual tags in the temporary library.
  const ids = []
  for (let i = 1; i <= TAG_LIMITS.maxTags; i++) {
    const name = i === 1 ? '超长标签'.repeat(8) : i === 2 ? 'A'.repeat(32) : '书单 Travel ' + i
    const response = await fetch(`${origin}/bookshelf/api/tags`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
    })
    assert.ok(response.ok)
    ids.push((await response.json()).tag.id)
  }
  await navigateTestPage(socket, `${origin}/test.html`)
  await waitForMount()
  await evaluate(`(async()=>{
    window.one=selector=>document.querySelector(selector);
    window.all=selector=>Array.from(document.querySelectorAll(selector));
    window.fits=node=>node.scrollWidth<=node.clientWidth+1;
    window.reachable=(list,button)=>{
      check(list.scrollHeight>list.clientHeight,'long list scrolls');
      button.scrollIntoView({block:'nearest'});
      const r=button.getBoundingClientRect();
      check(button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)), 'last item reachable');
    };
    await until(()=>one('.bs-tag-filter'));
    for (const width of [1120,360]) {
      Object.assign(one('#root').style,{width:width+'px',height:'550px'});
      check(one('.bs-tabs').offsetHeight<=50 && fits(one('.bs-tabs')),'single filter row at '+width);
      check(one('.bs-scroll').clientHeight>275,'books still visible');
    }
    one('.bs-tag-filter').click();
    await until(()=>all('.bs-tag-filter-list button').length===100);
    reachable(one('.bs-tag-filter-list'),all('.bs-tag-filter-list button').at(-1));
    setValue(one('.bs-tag-filter-panel input'),'ＴＲＡＶＥＬ 100');
    await until(()=>all('.bs-tag-filter-list button').length===1);
    one('.bs-tag-filter-list button').click();
    await until(()=>one('.bs-empty-title')?.textContent==='emptyCategoryTitle');
    check(one('.bs-tag-filter').title==='书单 Travel 100','selected filter name');
    tab('categoryAll').click();
    await until(()=>one('.bs-more'));
    one('[aria-label="manageTags"]').click();
    await until(()=>all('.bs-tag-manage-row').length===100);
    const dialog=one('.bs-tag-window'), list=one('.bs-tag-manage-list');
    check(!one('.bs-tag-new') && dialog.textContent.includes('tagLibraryFull'),'library limit');
    check(fits(dialog) && fits(list) && all('.bs-tag-name').every(fits),'long names wrap');
    check(all('.bs-tag-name')[0].offsetHeight>all('.bs-tag-name')[2].offsetHeight,'full-length name spans lines');
    const last=all('.bs-tag-manage-row').at(-1);
    reachable(list,last.querySelector('[aria-label="deleteTag"]'));
    last.querySelector('[aria-label="deleteTag"]').click();
    await until(()=>one('.bs-tag-confirm'));
    check(fits(one('.bs-tag-confirm')),'inline delete confirmation fits');
    one('.bs-tag-confirm button').click();
    await until(()=>!one('.bs-tag-confirm'));
    const search=dialog.querySelector('input'), y=search.getBoundingClientRect().top;
    setValue(search,'Not present');
    await until(()=>list.textContent==='noTagMatches');
    check(y===search.getBoundingClientRect().top,'search stays put with no matches');
    setValue(search,'travel 100');
    await until(()=>all('.bs-tag-manage-row').length===1);
    one('[aria-label="renameTag"]').click();
    await until(()=>one('.bs-tag-manage-row input'));
    setValue(one('.bs-tag-manage-row input'),'Last 书单');
    one('.bs-tag-manage-row .bs-button-primary').click();
    await until(()=>all('.bs-tag-name').some(node=>node.textContent==='Last 书单'));
    one('.bs-tag-window [aria-label="dismiss"]').click();
    await until(()=>!one('.bs-tag-window'));
    one('.bs-more').scrollIntoView({block:'center'});
    one('.bs-more').click();
    await until(()=>one('.bs-cover-menu'));
    all('.bs-cover-menu button').find(node=>node.textContent==='bookTags').click();
    await until(()=>all('.bs-tag-options button').length===100);
    const choices=all('.bs-tag-options button'), options=one('.bs-tag-options');
    check(fits(options) && fits(one('.bs-tag-window')) && choices.every(fits),'narrow book tag picker fits');
    reachable(options,choices.at(-1));
    choices.at(-1).click();
    for(const button of choices.slice(0,29)) {
      button.click();
      await until(()=>button.getAttribute('aria-pressed')==='true');
    }
    check(choices[29].disabled && !choices[0].disabled,'only additional tags disabled at 30');
    choices[0].click();
    await until(()=>!choices[29].disabled);
    choices[29].click();
    await until(()=>choices[0].disabled);
    one('.bs-tag-tools button').click();
    await until(()=>all('.bs-tag-options button').length===30);
    const save=one('.bs-tag-window button[type=submit]'), r=save.getBoundingClientRect();
    check(r.bottom<=550 && save.contains(document.elementFromPoint(r.left+10,r.top+10)),'save reachable');
    save.click();
    await until(()=>!one('.bs-tag-window'));
    one('.bs-tag-filter').click();
    await until(()=>one('.bs-tag-filter-panel input'));
    setValue(one('.bs-tag-filter-panel input'),'last');
    await until(()=>all('.bs-tag-filter-list button').length===1);
    one('.bs-tag-filter-list button').click();
    await until(()=>one('.bs-tag-filter').title==='Last 书单' && one('.bs-book-title'));
  })()`)
  const filled = await (await fetch(`${origin}/bookshelf/api/books`)).json()
  assert.equal(filled.tags.length, TAG_LIMITS.maxTags)
  assert.equal(filled.books[0].tags.length, TAG_LIMITS.maxPerBook)
  assert.deepEqual(new Set(filled.books[0].tags), new Set([ids.at(-1), ...ids.slice(1, 30)]))
  assert.deepEqual(await evaluate('window.errors'), [])
  console.log('shelf tags: full library, narrow layouts, search, selection limits and persistence')
} finally {
  try { socket?.close() } catch {}
  if (chrome && chrome.exitCode === null) {
    const exited = new Promise(resolve => chrome.once('exit', resolve))
    chrome.kill('SIGKILL')
    await Promise.race([exited, new Promise(resolve => setTimeout(resolve, 2000))])
  }
  if (server) await new Promise(resolve => server.close(resolve))
  await rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
}
