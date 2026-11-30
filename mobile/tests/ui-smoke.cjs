async (page) => {
  // Playwright CLI fixture run only. These are NOT live Google or Llama results.
  const counts = {};
  const checks = [];
  let lastRecommendation;
  let lastScenario;
  let capacity = true;
  let partial = false;
  let recommendFails = false;
  let deleteFails = false;
  let room = null;
  const people = [1, 2, 3].map(i => ({ id: `user-${i}`, label: `Kişi ${i}`, delta_weight: 1 }));
  const candidates = [1, 2, 3].map(i => ({ id: `p${i}`, place_id: `test-place-${i}`, name: `Test Kafe ${i}`, address: 'Kurgusal test adresi', rating: 4 + i / 10, review_count: i * 10, price_level: i === 1 ? null : i, provider: 'google', attributions: [] }));
  const scenario = { id: 'test-scenario', city: 'Ankara', category: 'cafe', session_only: true, users: people };
  const fulfill = (route, data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data), headers: { 'Access-Control-Allow-Origin': 'http://localhost:8081' } });
  const check = (ok, name) => { if (!ok) throw new Error(name); checks.push(name); };
  await page.route('http://127.0.0.1:8013/**', async route => {
    const req = route.request(); const path = new URL(req.url()).pathname;
    counts[path] = (counts[path] || 0) + 1;
    const body = req.postDataJSON();
    if (path === '/mobile/session') return fulfill(route, { access_token: 'ui-test-only', token_type: 'Bearer', expires_in: 7200 });
    if (path === '/runtime-config') return fulfill(route, { capabilities: { conditions_v1: true, plan_context_v1: true, group_invites_v1: true, venue_types_v1: true, travel_modes_v1: true, place_search_v1: true, rooms_v1: true }, production: true, max_participants: 8, max_candidates: 3, max_k: 3, session_ttl_seconds: 7200, google_available: capacity, google_unavailable_reason: 'Test kotası kapalı.', google_search_capacity: { resolved_coordinates: { 3: { available: capacity, reason: capacity ? '' : 'Test kotası kapalı.' } } } });
    if (path === '/health') return fulfill(route, { status: 'ok', ai_ready: true, ai_provider: 'ollama', ai_model: 'llama3:8b', ai_status: 'ready' });
    if (path === '/locations/parse') return fulfill(route, body.items.map(p => ({ ...p, lat: p.value.includes('hatalı') ? null : 39.92, lng: 32.85, error: p.value.includes('hatalı') ? 'Test: konum çözülemedi.' : null })));
    if (path === '/preferences/interpret') {
      check(!body.participants.some(p => 'value' in p || 'lat' in p), 'LLM request excludes location fields');
      return fulfill(route, { criterion_weights: { rating: 20, cost: 60, proximity: 20 }, participant_proximity_weights: { 'user-1': 2, 'user-2': 1, 'user-3': 1 }, min_rating: null, max_duration_minutes: null, source: 'ollama', model: 'llama3:8b', explanation: 'UI fixture', warnings: [] });
    }
    if (path === '/scenarios') { lastScenario = body; return fulfill(route, scenario); }
    if (path === '/candidates/search') return fulfill(route, candidates);
    if (path === '/routes/matrix') return fulfill(route, partial ? [] : people.flatMap(p => candidates.map(c => ({ user_id: p.id, candidate_id: c.id, duration_seconds: 600, distance_meters: 1500, provider: 'google' }))));
    if (path === '/recommendations') {
      lastRecommendation = body;
      if (recommendFails) return fulfill(route, { detail: 'Test: geçici sunucu hatası.' }, 503);
      return fulfill(route, { scenario, valid_alternatives: 3, criterion_weights: body.criterion_weights, recommendations: body.min_rating > 4.3 ? [] : candidates.map((candidate, i) => ({ rank: i + 1, candidate, score: 0.8 - i / 10, t_avg_minutes: 12, t_max_minutes: 18, directions_url: 'https://www.google.com/maps/dir/?api=1&destination=39.92,32.85&origin=private', cost_source: i ? 'google_price_level' : 'unknown', constraint_status: { complete_route_matrix: true }, per_user: people.map(p => ({ user_id: p.id, label: p.label, raw_duration_minutes: 12, distance_km: 1.5 })), score_breakdown: { rating_component: 0.2, cost_component: 0.3, proximity_component: 0.3, rating_norm: 0.8, cost_norm: 0.6, proximity_norm: 0.9, proximity_contributions: people.map(p => ({ user_id: p.id, label: p.label, weight: 1 / 3, distance_km: 1.2 })) } })) });
    }
    if (path === '/locations/search') {
      check(body.query === 'Mogan Gölü', 'Place search sends only the typed text');
      return fulfill(route, [{ name: 'Mogan Gölü', address: 'Gölbaşı/Ankara', lat: 39.773, lng: 32.79 }]);
    }
    if (path === '/groups/mine' && req.method() === 'GET') return fulfill(route, room);
    if (path === '/groups/mine' && req.method() === 'DELETE') { room = null; return route.fulfill({ status: 204 }); }
    if (path === '/groups' && req.method() === 'POST') {
      check(body.room === true && body.name === 'Cuma ekibi', 'Room is created with its name');
      room = { room: true, name: body.name, saved: false, join: 'J'.repeat(43), capacity: 8, choices: [], expires_in: 7000, seats: people.map((p, i) => ({ name: p.label, ready: true, travel_mode: i === 0 ? 'transit' : null })) };
      return fulfill(route, room);
    }
    if (path === '/groups/save') { room = { ...room, saved: true, name: body.name, owner_key: 'K'.repeat(43) }; return fulfill(route, room); }
    if (path === '/groups/locations') return fulfill(route, people.map((p, i) => ({ lat: 39.9 + i / 100, lng: 32.8, label: p.label, travel_mode: i === 0 ? 'transit' : null })));
    if (path === '/mobile/feedback') {
      check(Object.keys(body).sort().join(',') === 'criterion_weights,reason', 'AI report excludes prompt and personal data');
      return fulfill(route, { id: 'test-feedback' }, 201);
    }
    if (path === '/scenarios/test-scenario' && req.method() === 'DELETE') return deleteFails ? fulfill(route, { detail: 'Test: silme tamamlanamadı.' }, 503) : route.fulfill({ status: 204 });
    throw new Error(`Unexpected test endpoint: ${path}`);
  });
  await page.reload();
  await page.getByRole('button', { name: 'Kabul et ve devam et' }).waitFor();
  check(!counts['/mobile/session'] && !counts['/runtime-config'], 'No network request before the data-processing approval');
  check(await page.getByRole('button', { name: 'Kabul et ve devam et' }).isDisabled(), 'Approval button is disabled until the notice is confirmed');
  await page.getByRole('checkbox', { name: /^Yukarıdaki bildirimin tamamını/ }).click();
  await page.getByRole('button', { name: 'Kabul et ve devam et' }).click();
  // First launch: the how-to guide opens once; it can be skipped and reopened from the header.
  await page.getByText('NASIL KULLANILIR? · 1/4', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'İleri', exact: true }).click();
  check(await page.getByText('Kimler geliyor?', { exact: true }).last().isVisible(), 'Guide moves to the next step');
  await page.getByRole('button', { name: 'Rehberi kapat', exact: true }).click();
  await page.getByText(/^NASIL KULLANILIR\?/).waitFor({ state: 'detached' });
  checks.push('Guide can be closed');
  await page.getByRole('button', { name: 'Nasıl kullanılır?', exact: true }).click();
  await page.getByRole('button', { name: 'Atla', exact: true }).click();
  check(await page.evaluate(() => localStorage.getItem('ortak-guide')) === '1', 'Guide is remembered as seen, nothing else is stored');
  await page.getByRole('button', { name: 'Bağlantıyı yenile' }).waitFor();
  await page.getByRole('button', { name: 'Koyu temaya geç' }).click();
  check(await page.getByRole('button', { name: 'Açık temaya geç' }).isVisible(), 'Header theme control switches to dark');
  await page.getByRole('tab', { name: 'Gizlilik', exact: true }).click();
  await page.getByRole('radio', { name: 'Sistem', exact: true }).click();
  check(await page.getByRole('radio', { name: 'Sistem', exact: true }).isChecked(), 'System appearance can be restored');
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).click();
  await page.getByRole('radio', { name: 'Oda kur', exact: true }).click();
  await page.getByRole('textbox', { name: 'Oda adı', exact: true }).fill('Cuma ekibi');
  await page.getByRole('button', { name: 'Oda kur', exact: true }).click();
  await page.getByRole('button', { name: 'Oda bağlantısını paylaş', exact: true }).waitFor();
  check(await page.getByText('Katılanlar (3/8), konum ekleyen: 3', { exact: true }).isVisible(), 'Host sees who joined the room');
  // Members joined with their own names and places; the host only sets weights.
  await page.getByLabel('Kişi 1 ağırlığı: 1×', { exact: true }).waitFor();
  check(await page.getByRole('textbox', { name: '1. kişinin konumu', exact: true }).count() === 0, 'Host does not type member names or places in a room');
  await page.getByRole('button', { name: 'Kişi 1 ağırlığı: artır', exact: true }).click();
  check(await page.getByLabel('Kişi 1 ağırlığı: 1.5×', { exact: true }).count() === 1, 'Host sets a member weight');
  check(counts['/groups/locations'] === 1, 'Ready room members are synced once without an import step');
  await page.getByRole('button', { name: 'Oda ayarları', exact: true }).click();
  await page.getByRole('textbox', { name: 'Sık buluşuyorsanız odayı kaydedin', exact: true }).fill('Cuma ekibi');
  await page.getByRole('button', { name: 'Odayı kaydet', exact: true }).click();
  await page.getByText(/Oda kaydedildi/).waitFor();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ortak-rooms') || '[]'));
  check(stored.length === 1 && stored[0].name === 'Cuma ekibi' && stored[0].join === 'J'.repeat(43), 'Saved room kept on device with its link');
  await page.getByRole('button', { name: 'Bu buluşmayı bitir', exact: true }).click();
  await page.getByRole('heading', { name: 'Kayıtlı odalarım' }).waitFor();
  check(await page.getByRole('button', { name: 'Cuma ekibi odasını aç', exact: true }).isVisible(), 'Saved room can be reopened later');
  await page.getByRole('radio', { name: 'Ben gireyim', exact: true }).click();
  await page.getByRole('button', { name: 'Kafe', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Paintball ve macera sporları', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Bowling', exact: true }).click();
  check(await page.getByText('Mekân veya etkinlik türü (3/5)', { exact: true }).isVisible(), 'Several venue types can be selected');
  check(await page.getByRole('radio', { name: 'Toplu taşıma', exact: true }).count() === 1, 'Per-person travel and weight stay folded away by default');
  await page.getByRole('button', { name: 'Kişi 1 için ulaşım ve öncelik', exact: true }).click();
  await page.getByRole('radio', { name: 'Toplu taşıma', exact: true }).nth(1).click();
  await page.getByRole('textbox', { name: '1. kişinin konumu', exact: true }).fill('hatalı link');
  await page.getByRole('textbox', { name: '2. kişinin konumu', exact: true }).fill('39.93,32.86');
  await page.getByRole('textbox', { name: '3. kişinin konumu', exact: true }).fill('Mogan Gölü');
  await page.getByRole('button', { name: 'Yer adıyla ara', exact: true }).nth(2).click();
  await page.getByRole('button', { name: 'Mogan Gölü, Gölbaşı/Ankara', exact: true }).click();
  check(await page.getByRole('textbox', { name: '3. kişinin konumu', exact: true }).inputValue() === '39.773,32.79', 'Picked place fills coordinates');
  check(await page.getByText('Seçilen: Mogan Gölü, Gölbaşı/Ankara', { exact: true }).isVisible(), 'Picked place name is shown');
  check(await page.getByRole('checkbox', { name: /^Bu kişilerin/ }).count() === 0, 'No extra location consent after the first-launch notice');
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  await page.getByRole('button', { name: 'Buluşma yeri bul', exact: true }).click();
  await page.getByText('Hatalı kişi konumlarını düzeltin.', { exact: true }).waitFor();
  check(!counts['/scenarios'], 'Invalid location never creates scenario');
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).click();
  await page.getByText('Test: konum çözülemedi.', { exact: true }).waitFor();
  checks.push('The person with the bad location is marked');
  await page.getByRole('textbox', { name: '1. kişinin konumu', exact: true }).fill('https://www.google.com/maps?q=39.92,32.85');
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  check(await page.getByRole('tab', { name: 'Tercihler', exact: true }).getAttribute('aria-selected') === 'true', 'Selected tab state is accessible');
  check(await page.getByRole('radio', { name: 'Dengeli', exact: true }).isChecked(), 'Selected criterion profile state is accessible');
  check(await page.getByRole('textbox', { name: 'Buluşma tercihiniz' }).count() === 0, 'Free-text preferences are optional and folded away');
  await page.getByRole('button', { name: 'Kendi cümlenizle anlatın', exact: true }).click();
  await page.getByRole('textbox', { name: 'Buluşma tercihiniz' }).fill('Fiyat önemli; Kişi 1 iki kat önemli.');
  check(await page.getByRole('checkbox', { name: /^Tercih metnimin/ }).count() === 0, 'No extra AI consent after the first-launch notice');
  await page.getByRole('button', { name: 'Tercih önerisi oluştur' }).click();
  await page.getByRole('heading', { name: 'Öneriyi incele' }).waitFor();
  check(await page.getByText('Puan %34, Fiyat %33, Yakınlık %33', { exact: true }).count() === 1, 'AI preview does not mutate criteria');
  await page.getByRole('button', { name: 'Yapay zekâ önerisini bildir', exact: true }).click();
  await page.getByRole('button', { name: 'Tercihimi yanlış anladı', exact: true }).click();
  await page.getByText(/Bildiriminiz alındı/).waitFor();
  check(counts['/mobile/feedback'] === 1, 'AI report submitted without leaving app');
  await page.getByRole('button', { name: 'Tercih önerisi oluştur' }).click();
  await page.getByRole('heading', { name: 'Öneriyi incele' }).waitFor();
  await page.getByRole('button', { name: 'Bu tercihleri uygula' }).click();
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).click();
  check(await page.getByLabel('Kişi 1 ağırlığı: 2×', { exact: true }).count() === 1, 'AI confirmation applies 2/1/1 delta');
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  partial = true;
  await page.getByRole('button', { name: 'Buluşma yeri bul', exact: true }).click();
  await page.getByText(/Bazı rotalar tamamlanamadı/).waitFor();
  check(!counts['/recommendations'], 'Partial matrix never rendered as recommendations');
  partial = false;
  await page.getByRole('button', { name: 'Eksik adımları tamamla', exact: true }).click();
  await page.getByRole('heading', { name: 'Test Kafe 1', exact: true }).waitFor();
  check(counts['/scenarios'] === 1 && counts['/candidates/search'] === 1 && counts['/locations/parse'] === 2, 'Resume reuses scenario, places and validated coordinates');
  check(lastScenario.participant_locations[0].value === '39.92,32.85', 'Scenario uses resolved coordinates not original URL');
  check(JSON.stringify(lastScenario.categories) === '["cafe","paintball","bowling"]', 'Scenario carries every selected venue type');
  check(lastScenario.participant_locations[0].travel_mode === 'transit' && lastScenario.participant_locations[1].travel_mode === null && lastScenario.travel_mode === 'driving', 'Scenario carries each person\'s transport mode');
  check(lastRecommendation.participant_proximity_weights['user-1'] === 2, 'Recommendation receives person delta');
  check(await page.getByText('Fiyat bilinmiyor; nötr kabul edildi.', { exact: true }).count() > 0, 'Unknown price clearly neutral');
  await page.getByRole('button', { name: 'Neden bu mekân?', exact: true }).first().click();
  await page.getByText('Mekân puanı yüksek, fiyatı makul ve herkese yakın. Yol süreleri birbirine yakın.', { exact: true }).first().waitFor();
  check(await page.getByText('%80 güçlü', { exact: true }).count() > 0, 'Why-this-place shows plain percentages, not raw components');
  const routeCalls = counts['/routes/matrix'];
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  const recalculated = page.waitForResponse(r => r.url().endsWith('/recommendations'));
  await page.getByRole('radio', { name: 'Puan', exact: true }).click();
  await recalculated;
  check(lastRecommendation.criterion_weights.rating === 0.6 && counts['/routes/matrix'] === routeCalls, 'Profile change reranks without route calls');
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).click();
  const balanced = page.waitForResponse(r => r.url().endsWith('/recommendations'));
  await page.getByRole('button', { name: 'Kişi 1 ağırlığı: azalt', exact: true }).click();
  await page.getByRole('button', { name: 'Kişi 1 ağırlığı: azalt', exact: true }).click();
  await balanced;
  await page.waitForTimeout(600);
  check(Object.values(lastRecommendation.participant_proximity_weights).every(n => n === 1), 'Balanced people restores equal weights');
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  await page.getByRole('switch', { name: 'Ayrıntılı ayarlar', exact: true }).click();
  await page.getByRole('switch', { name: 'En düşük mekân puanı', exact: true }).click();
  await page.getByRole('button', { name: 'Minimum puan: artır', exact: true }).click();
  await page.getByRole('tab', { name: 'Öneriler', exact: true }).click();
  await page.getByText(/Bu filtrelere uygun mekân bulunamadı/).waitFor();
  checks.push('Empty filter results are explicit');
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  await page.getByRole('switch', { name: 'En düşük mekân puanı', exact: true }).click();
  await page.getByRole('tab', { name: 'Öneriler', exact: true }).click();
  await page.getByRole('heading', { name: 'Test Kafe 1', exact: true }).waitFor();

  for (const [width, height] of [[390, 844], [844, 390], [1024, 1366], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      await page.getByRole('heading', { name: 'Test Kafe 1', exact: true }).scrollIntoViewIfNeeded();
      const overflow = await page.evaluate(() => {
        const v = innerWidth;
        return [...document.querySelectorAll('input,button,[role="button"],[role="tab"],[role="heading"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > v + 1); }).length;
      });
      check(overflow === 0, `${width}x${height} ${theme} layout no horizontal overflow`);
      await page.screenshot({ path: `output/playwright/mobile-${width}-${theme}.png` });
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  recommendFails = true;
  await page.getByRole('radio', { name: 'Fiyat', exact: true }).click();
  await page.getByText('Test: geçici sunucu hatası.', { exact: true }).waitFor();
  const failedCalls = counts['/recommendations'];
  await page.waitForTimeout(1200);
  check(counts['/recommendations'] === failedCalls, 'Failed recalculation does not loop or auto-retry');
  recommendFails = false;
  await page.getByRole('tab', { name: 'Gizlilik', exact: true }).click();
  deleteFails = true;
  await page.getByRole('button', { name: 'Buluşma verilerimi sil' }).click();
  await page.getByRole('button', { name: 'Verileri sil', exact: true }).click();
  await page.getByText('Test: silme tamamlanamadı.', { exact: true }).waitFor();
  check(await page.getByText('Buluşma verileri temizlendi.').count() === 0, 'Failed deletion is not presented as success');
  deleteFails = false;
  await page.getByRole('button', { name: 'Buluşma verilerimi sil' }).click();
  await page.getByRole('button', { name: 'Verileri sil', exact: true }).click();
  await page.getByText('Buluşma verileri temizlendi.').waitFor();
  check(counts['/scenarios/test-scenario'] === 2, 'Delete reaches server before clearing state');
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).click();
  check(await page.getByRole('textbox', { name: '1. kişinin konumu', exact: true }).inputValue() === '', 'Device location form cleared');
  capacity = false;
  await page.getByRole('button', { name: 'Bağlantıyı yenile', exact: true }).click();
  await page.getByRole('tab', { name: 'Tercihler', exact: true }).click();
  await page.getByText('Test kotası kapalı.', { exact: true }).waitFor();
  check(await page.getByRole('button', { name: 'Buluşma yeri bul', exact: true }).isDisabled(), 'Quota disables new search');
  await page.context().setOffline(true);
  await page.getByText('İnternet bağlantısı yok. Yeni aramalar gönderilmiyor.').waitFor();
  check(await page.getByRole('button', { name: 'Bağlantıyı yenile', exact: true }).isDisabled(), 'Offline state blocks new calls');
  await page.context().setOffline(false);
  await page.getByRole('tab', { name: 'Buluşma', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Şehir', exact: true }).waitFor();
  checks.push('Keyboard can navigate tabs');
  await page.unroute('http://127.0.0.1:8013/**');
  await page.reload();
  return { mode: 'mocked UI only, no Google or Llama generation', passed: checks.length, checks, endpointCounts: counts };
}
