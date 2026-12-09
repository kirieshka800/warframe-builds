from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:56432'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 def login(name):
  tab=b.new_context().new_page()
  tab.on('dialog',lambda d:d.accept())
  tab.route('https://**/*',lambda route:route.abort())
  tab.on('pageerror',lambda err:print(err,flush=True))
  tab.goto(base+'/auth/profile')
  tab.locator('[name=displayName]').fill(name)
  tab.get_by_role('button',name='Создать профиль',exact=True).click()
  return tab
 page=login('Version owner')
 page.goto(base+'/Builds/Create')
 page.locator('[name="Input.Title"]').fill('History fixture')
 page.locator('[name="Input.WarframeId"]').select_option(label='Rhino')
 page.get_by_role('button',name='Создать и перейти к модам →').click()
 page.wait_for_url('**/Builds/Details/*')
 id=page.url.rsplit('/',1)[1]
 history=base+'/Builds/History/'+id
 stale=page.context.new_page()
 stale.on('dialog',lambda d:d.accept())
 stale.route("https://**/*",lambda route:route.abort())
 stale.goto(page.url)
 stale.on('pageerror',lambda err: print(err,flush=True))
 stale.reload()
 def plan(tab, second=False):
  if not tab.locator('.editor-auto').get_attribute('open') == '': tab.locator('.editor-auto summary').click()
  if second: tab.locator('[name=goal]').select_option('strength')
  tab.get_by_role('button',name='Заполнить черновик').click()
  expect(tab.locator('[data-draft-status]')).to_contain_text('Подбор в черновике')
 def save(tab):
  with tab.expect_response(lambda resp: '/Builds/Draft/' in resp.url) as r:
   tab.locator('[data-save-draft]').click()
  return r.value.status
 plan(stale)
 plan(page)
 peek=page.context.new_page()
 peek.goto(history)
 expect(peek.locator('form[action*="Restore"]')).to_have_count(1)
 assert save(page)==200
 assert save(stale)==409
 plan(page,True)
 assert save(page)==200
 page.get_by_role('link',name='История',exact=True).click()
 expect(page.locator('form[action*="Restore"]')).to_have_count(3)
 expect(page.locator('.lineage-changes li').first).to_be_visible()
 page.locator('.lineage-archive summary').click()
 page.locator('form[action*="Restore"]').filter(has=page.locator('input[name=number][value="2"]')).get_by_role('button',name='Восстановить').click()
 expect(page.locator('form[action*="Restore"]')).to_have_count(4)
 page.goto(history+'?from=2&to=4')
 expect(page.get_by_text('Конфигурации совпадают.')).to_be_visible()
 page.locator('[data-node="'+id+':2"]').click()
 page.locator('#fork-label').fill('Against robots')
 page.locator('[data-fork-form] button').click()
 expect(page.locator('[data-selected-label]')).to_contain_text('Against robots')
 branch_id=page.url.rsplit('/',1)[1]
 assert branch_id!=id
 expect(page.locator('[data-node="'+branch_id+':1"]')).to_be_visible()
 page.goto(history+'?baseline='+id+':2&target='+branch_id+':1')
 expect(page.locator('.lineage-changes li')).to_have_count(1)
 stranger=login('Stranger')
 assert stranger.goto(history).status==404
 token=stranger.locator('input[name=__RequestVerificationToken]').first.get_attribute('value')
 assert stranger.request.post(base+'/Builds/Restore/'+id,form={'number':2,'__RequestVerificationToken':token}).status==404
 assert stranger.request.post(base+'/Builds/CreateBranch/'+id,form={'number':2,'label':'Unauthorized','__RequestVerificationToken':token}).status==404
 print('PASS editor saves, stale save, diff, restore, branch snapshot and owner-only access')
