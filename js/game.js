(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { Round, scenes, notes, duration } = IrisScore;
  const audio = new Soundtrack();
  const view = new Visions();
  const store = {
    read(key, fallback) {
      try { return JSON.parse(localStorage.getItem('iris.' + key)) ?? fallback; }
      catch { return fallback; }
    },
    write(key, value) {
      try { localStorage.setItem('iris.' + key, JSON.stringify(value)); }
      catch { /* Storage is optional, e.g. in a private tab. */ }
    }
  };
  const pad = score => String(score).padStart(6, '0');
  let mode = 'menu';
  let round;
  let best = store.read('best', 0);
  let volume = store.read('volume', 56);
  let muted = store.read('muted', false);
  let lastVolume = volume || 56;
  let finalAt = 0;
  let currentHint = '';
  let frame = 0;
  let toastTimer, copyTimer;
  let finalFrame = false;
  const progress = $('track').firstElementChild;
  const hasFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

  function show(el, visible) {
    if (visible) el.removeAttribute('hidden');
    else el.setAttribute('hidden','');
  }
  function useMode(next) {
    mode = document.body.dataset.mode = next;
    const menu = next === 'menu', paused = next === 'paused', result = next === 'result';
    show($('home'), menu);
    show(document.querySelector('.brand'), menu);
    show($('settings'), menu || paused || result);
    show($('fullscreen'), hasFull && (menu || paused || result));
    show($('stop'), next === 'playing');
    show($('hud'), next === 'playing' || next === 'ending');
    show($('veil'), paused || result);
    show($('paused'), paused);
    show($('result'), result);
    $('best').textContent = pad(best);
    $('toast').hidden = true;
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    finalFrame = false;
    drawOnce();
  }
  function setSound() {
    const off = muted || volume === 0;
    audio.setVolume(off ? 0 : volume / 100);
    $('volume').value = off ? 0 : volume;
    $('level').textContent = (off ? 0 : volume) + '%';
    $('sound').title = (off ? '开启声音' : '静音') + ' (M)';
    $('sound').setAttribute('aria-label', off ? '开启声音' : '静音');
    show($('wave'), !off);
    show($('sound').querySelector('svg'), off);
    store.write('volume', volume);
    store.write('muted', muted);
  }
  function toggleSound() {
    if (muted || volume === 0) {
      muted = false;
      volume = volume || lastVolume;
    } else muted = true;
    setSound();
    if (mode === 'playing') audio.unlock();
  }
  function gentle(value) {
    view.soft = value;
    $('gentle').setAttribute('aria-checked', String(value));
    document.body.classList.toggle('soft', value);
    finalFrame = false;
    drawOnce();
  }
  function refreshFullscreen() {
    const full = document.fullscreenElement || document.webkitFullscreenElement;
    $('fullscreen').querySelector('use').setAttribute('href', full ? '#shrink' : '#expand');
    $('fullscreen').title = (full ? '退出全屏' : '全屏') + ' (F)';
    $('fullscreen').setAttribute('aria-label', full ? '退出全屏' : '全屏');
  }
  async function toggleFullscreen() {
    if (!hasFull) return;
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const root = document.documentElement;
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      }
    } catch {
      $('toast').textContent = '当前浏览器不支持全屏';
      $('toast').hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => $('toast').hidden = true, 2100);
    }
  }

  function start() {
    round = new Round();
    currentHint = '';
    view.reset();
    if (!view.field.started) view.field.init();
    audio.start();
    useMode('playing');
    updateHud();
  }
  function pause() {
    if (mode !== 'playing') return;
    audio.pause();
    useMode('paused');
  }
  function resume() {
    if (mode !== 'paused') return;
    audio.resume();
    useMode('playing');
  }
  function back() {
    audio.stop();
    useMode('menu');
  }
  function updateHud() {
    $('points').textContent = pad(round.score);
    $('count').textContent = round.combo;
    $('stageName').textContent = ['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'][round.note?.scene ?? 4] + ' · ' + round.scene.name;
    for (const [i, el] of Array.from($('lives').children).entries()) {
      el.classList.toggle('spent', i >= round.life);
    }
    $('lives').setAttribute('aria-label','剩余 ' + round.life + ' 颗晶体');
    let hint = '';
    if (round.next < 3 || (!round.score && round.next < 5)) {
      hint = '彩环与白环重合时，点击屏幕';
      if (round.last?.type === 'miss') hint = round.last.diff < 0 ? '再等一等，让两环重合' : '两环重合时，点击任意位置';
    } else if (round.note?.scene === 2 && round.note.index < 2) hint = '光环向外扩张，依然在白环处点击';
    else if (round.note?.scene === 3 && round.note.index < 2) hint = '节奏变了，跟紧光环';
    else if (round.note?.scene === 4 && [4, 8].includes(round.note.index)) hint = '方向反转';
    if (hint !== currentHint || round.next === 0) {
      currentHint = hint;
      $('hint').textContent = hint;
    }
    $('streak').hidden = hint !== '' || round.combo < 2;
  }
  function hit(event, t) {
    if (!event || mode !== 'playing') return;
    audio.hit(event);
    view.strike(event, t);
    updateHud();
    if (round.end) {
      finalAt = t;
      useMode('ending');
    }
  }
  function tap() {
    if (mode !== 'playing') return;
    const t = audio.time;
    hit(round.tap(t), t);
  }
  function finish() {
    const clear = round.end === 'clear';
    audio.stop();
    audio.end(clear);
    const record = round.score > best;
    if (record) {
      best = round.score;
      store.write('best', best);
    }
    const rate = (round.good + round.perfect) / round.next;
    $('resultTitle').textContent = clear ? (rate === 1 ? '全连击通关' : '穿越瞳渊') : '瞳孔闭合';
    $('finalScore').textContent = pad(round.score);
    const sceneName = scenes[round.last.note.scene].name;
    $('evaluation').textContent = (record ? '新纪录　·　' : '') + (clear ? '五幕完成' : sceneName) + '　' + round.next + ' / ' + notes.length;
    $('perfect').textContent = round.perfect;
    $('accuracy').textContent = Math.round(rate * 100) + '%';
    $('maxCombo').textContent = round.maxCombo;
    $('copy').querySelector('span').textContent = '复制战绩';
    $('shareText').hidden = true;
    clearTimeout(copyTimer);
    useMode('result');
  }
  async function copy() {
    const text = '我在《IRIS VOID · 瞳渊》拿到了 ' + round.score + ' 分，最高 ' + round.maxCombo + ' 连击。你能超越我吗？\nhttps://topoftree.github.io/iris-void/';
    try {
      await navigator.clipboard.writeText(text);
      const label = $('copy').querySelector('span');
      label.textContent = '已复制';
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => label.textContent = '复制战绩', 2400);
    } catch {
      $('shareText').value = text;
      $('shareText').hidden = false;
      $('shareText').select();
    }
  }
  function drawOnce() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function draw(ms) {
    frame = 0;
    if (mode === 'menu') {
      view.home(ms / 1000);
      if (!view.soft && !document.hidden) drawOnce();
      return;
    }
    if ((mode === 'paused' || mode === 'result') && finalFrame) return;
    const t = Math.max(0, audio.time);
    if (mode === 'playing') hit(round.advance(t), t);
    if (mode === 'ending' && t - finalAt > .68) finish();
    progress.style.transform = 'scaleX(' + Math.min(1, t / duration) + ')';
    view.play(t, round);
    finalFrame = true;
    if (mode === 'playing' || mode === 'ending') drawOnce();
  }

  $('start').onclick = start;
  $('sound').onclick = toggleSound;
  $('fullscreen').onclick = toggleFullscreen;
  $('stop').onclick = pause;
  $('resume').onclick = resume;
  $('copy').onclick = copy;
  $('settings').onclick = () => $('options').showModal();
  $('guide').onclick = () => $('manual').showModal();
  $('volume').oninput = e => {
    volume = Number(e.target.value);
    if (volume > 0) lastVolume = volume;
    muted = false;
    setSound();
  };
  $('gentle').onclick = () => {
    gentle(!view.soft);
    store.write('soft', view.soft);
  };
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelectorAll('button.close, button.done').forEach(b => b.onclick = () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
  });
  document.querySelectorAll('.replay').forEach(b => b.onclick = start);
  document.querySelectorAll('.back').forEach(b => b.onclick = back);
  $('rings').addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) {
      e.preventDefault();
      tap();
    }
  });
  window.addEventListener('pointermove', e => {
    if (mode === 'menu' && e.pointerType === 'mouse') {
      view.cursor = [e.clientX / view.w - .5, e.clientY / view.h - .5];
    }
  });
  window.addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || $('manual').open || $('options').open) return;
    if (e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space' && (mode === 'playing' || e.target.tagName !== 'BUTTON')) {
      e.preventDefault();
      if (mode === 'playing') tap();
      else if (mode === 'paused') resume();
      else if (mode === 'menu' || mode === 'result') start();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'playing') pause();
      else if (mode === 'paused') resume();
    } else if (e.code === 'KeyM') toggleSound();
    else if (e.code === 'KeyF') toggleFullscreen();
  });
  document.addEventListener('fullscreenchange', refreshFullscreen);
  document.addEventListener('webkitfullscreenchange', refreshFullscreen);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else drawOnce();
  });
  window.addEventListener('pagehide', pause);
  window.addEventListener('resize', () => {
    view.resize();
    finalFrame = false;
    drawOnce();
  });

  setSound();
  gentle(store.read('soft', matchMedia('(prefers-reduced-motion: reduce)').matches));
  useMode('menu');
  // Defer shader compilation so the title art and controls can paint first.
  const warmup = () => {
    if (!view.field.started && mode === 'menu') view.field.init();
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(warmup, {timeout:1600});
  else setTimeout(warmup, 650);
})();
