(() => {
  'use strict';

  const study = document.querySelector('.motion-study');
  const controls = study.querySelector('.motion-controls');
  const canvas = study.querySelector('.motion-canvas');
  const context = canvas.getContext('2d');
  const caption = study.querySelector('.motion-caption');
  const live = study.querySelector('.motion-live');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const readouts = Object.fromEntries(
    [...study.querySelectorAll('[data-motion-value]')].map(output => [output.dataset.motionValue, output])
  );

  const stockWeight = .60;
  const bondWeight = .40;
  const scenarios = {
    slowdown: {stocks: -8, bonds: 2.5},
    rates: {stocks: -5, bonds: -4.5},
    recovery: {stocks: 8, bonds: -2},
  };
  const captions = {
    bridge: 'See how the stock and bond contributions add up to the portfolio result.',
    allocation: 'Tile width shows the allocation. The bar inside each tile shows the price move.',
    plane: 'The dot shows both price moves. The dashed diagonal marks portfolio break-even.',
  };
  const formats = new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero',
  });
  const signed = value => formats.format(value).replace('-', '−');
  const tone = value => value > 0 ? 'gain' : value < 0 ? 'loss' : 'flat';
  const total = ({stocks, bonds}) => stockWeight * stocks + bondWeight * bonds;
  const charts = {bridge: drawBridge, allocation: drawAllocation, plane: drawPlane};
  let mode = controls.querySelector('[name="motion-view"]:checked').value;
  let target = scenarios[controls.querySelector('[name="motion-scenario"]:checked').value];
  let shown = {stocks: 0, bonds: 0};
  let viewport;
  let frame = 0;

  function line(x1, y1, x2, y2, color, dash = []) {
    context.strokeStyle = color;
    context.lineWidth = 1;
    context.setLineDash(dash);
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
    context.setLineDash([]);
  }

  function label(value, x, y, options = {}) {
    const {align = 'center', color = viewport.ink, size = 11, strong = false} = options;
    context.font = (strong ? '600 ' : '') + size + 'px ui-monospace, monospace';
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillText(value, x, y);
  }

  function drawBridge(data) {
    const {width, height, grid, rule, secondary} = viewport;
    const left = 37;
    const right = width - 15;
    const top = 16;
    const bottom = height - 33;
    const plotWidth = right - left;
    const y = value => top + (7 - value) / 14 * (bottom - top);

    for (const tick of [-6, -3, 0, 3, 6]) {
      line(left, y(tick), right, y(tick), tick === 0 ? rule : grid, tick === 0 ? [] : [2, 4]);
      label(String(tick), left - 6, y(tick), {align: 'right', color: secondary, size: 10});
    }
    label('pp', 16, 12, {align: 'left', color: secondary, size: 9});

    const stock = data.stocks * stockWeight;
    const bond = data.bonds * bondWeight;
    const portfolio = stock + bond;
    const levels = [
      {name: 'Stocks', start: 0, end: stock, value: stock},
      {name: 'Bonds', start: stock, end: portfolio, value: bond},
      {name: 'Portfolio', start: 0, end: portfolio, value: portfolio},
    ];
    const barWidth = Math.min(plotWidth * .19, 85);
    const centers = levels.map((_, index) => left + plotWidth * (.17 + .33 * index));

    levels.forEach(({name, start, end, value}, index) => {
      const center = centers[index];
      const x = center - barWidth / 2;
      const color = viewport[tone(value)];
      const barTop = Math.min(y(start), y(end));
      const barHeight = Math.max(1, Math.abs(y(start) - y(end)));
      if (index < levels.length - 1) {
        line(center + barWidth / 2, y(end), centers[index + 1] - barWidth / 2, y(end), rule, [3, 3]);
      }
      context.fillStyle = index === 2 ? color : viewport[tone(value) + 'Fill'];
      context.fillRect(x, barTop, barWidth, barHeight);
      context.strokeStyle = color;
      context.strokeRect(x + .5, barTop + .5, barWidth - 1, Math.max(0, barHeight - 1));
      label(signed(value), center, y(end) + (value < 0 ? 11 : -10), {color, strong: true});
      label(name, center, height - 12, {color: secondary, size: width < 340 ? 9 : 11});
    });
  }

  function drawAllocation(data) {
    const {width, height, rule, secondary, surface} = viewport;
    const gap = 7;
    const inset = 11;
    const available = width - 2 * inset - gap;
    const tileHeight = height - 2 * inset;
    const stockWidth = available * stockWeight;
    const tiles = [
      {name: 'Stocks', x: inset, width: stockWidth, value: data.stocks, weight: stockWeight},
      {name: 'Bonds', x: inset + stockWidth + gap, width: available - stockWidth, value: data.bonds, weight: bondWeight},
    ];

    tiles.forEach(tile => {
      const state = tone(tile.value);
      const color = viewport[state];
      const center = tile.x + tile.width / 2;
      context.fillStyle = viewport[state + 'Fill'];
      context.fillRect(tile.x, inset, tile.width, tileHeight);
      context.strokeStyle = color;
      context.strokeRect(tile.x + .5, inset + .5, tile.width - 1, tileHeight - 1);

      const first = inset + tileHeight * .27;
      label(tile.name, center, first, {size: 13, strong: true});
      label(Math.round(tile.weight * 100) + '% weight', center, first + 19, {size: 10, color: secondary});
      label(signed(tile.value) + '%', center, inset + tileHeight * .57, {size: width < 355 ? 19 : 27, color, strong: true});

      const barWidth = tile.width * .76;
      const extent = Math.max(-1, Math.min(1, tile.value / 10)) * barWidth / 2;
      const barY = inset + tileHeight * .78;
      context.fillStyle = surface;
      context.fillRect(center - barWidth / 2, barY, barWidth, 8);
      context.fillStyle = color;
      context.fillRect(center + Math.min(0, extent), barY, Math.abs(extent), 8);
      line(center, barY - 4, center, barY + 12, rule);
    });
  }

  function drawPlane(data, progress) {
    const {width, height, secondary, rule, grid} = viewport;
    const left = 43;
    const right = width - 16;
    const top = 15;
    const bottom = height - 35;
    const x = value => left + (value + 10) / 20 * (right - left);
    const y = value => top + (10 - value) / 20 * (bottom - top);
    const threshold = 10 * bondWeight / stockWeight;

    context.fillStyle = viewport.lossFill;
    context.fillRect(left, top, right - left, bottom - top);
    context.fillStyle = viewport.gainFill;
    context.beginPath();
    context.moveTo(x(-threshold), top);
    context.lineTo(right, top);
    context.lineTo(right, bottom);
    context.lineTo(x(threshold), bottom);
    context.closePath();
    context.fill();

    for (const tick of [-10, -5, 0, 5, 10]) {
      line(x(tick), top, x(tick), bottom, tick === 0 ? rule : grid);
      line(left, y(tick), right, y(tick), tick === 0 ? rule : grid);
      if (tick !== -5 && tick !== 5) {
        label(String(tick), left - 6, y(tick), {align: 'right', color: secondary, size: 9});
        label(String(tick), x(tick), bottom + 10, {color: secondary, size: 9});
      }
    }
    line(x(-threshold), top, x(threshold), bottom, secondary, [4, 4]);
    label('Bonds %', left, 6, {align: 'left', color: secondary, size: 9});
    label('Stocks %', right, height - 7, {align: 'right', color: secondary, size: 9});
    label('Gain', right - 8, top + 12, {align: 'right', color: viewport.gain, size: 10});
    label('Loss', left + 8, bottom - 10, {align: 'left', color: viewport.loss, size: 10});

    const pointX = x(data.stocks);
    const pointY = y(data.bonds);
    const color = viewport[tone(total(data))];
    line(x(0), pointY, pointX, pointY, color, [3, 3]);
    line(pointX, y(0), pointX, pointY, color, [3, 3]);
    context.strokeStyle = color;
    context.lineWidth = 1.3;
    context.beginPath();
    context.arc(pointX, pointY, 8 + 6 * (1 - progress), 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = color;
    context.beginPath();
    context.arc(pointX, pointY, 4.5, 0, Math.PI * 2);
    context.fill();
  }

  function paint(progress = 1) {
    if (!context || !viewport) return;
    const {width, height, scale} = viewport;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, height);
    charts[mode](shown, progress);
  }

  function measure() {
    if (!context) return;
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const styles = getComputedStyle(study);
    const token = name => styles.getPropertyValue(name).trim();
    viewport = {
      width, height, scale, ink: token('--ink'), secondary: token('--secondary'),
      rule: token('--rule'), grid: token('--chart-grid'), surface: token('--motion-surface'),
      gain: token('--stress-gain'), loss: token('--stress-loss'), flat: token('--secondary'),
      gainFill: token('--motion-gain-fill'), lossFill: token('--motion-loss-fill'), flatFill: token('--motion-surface'),
    };
    paint();
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    shown = target;
    paint();
  }

  function play(from) {
    cancelAnimationFrame(frame);
    if (!context || reducedMotion.matches || document.hidden) {
      settle();
      return;
    }
    const start = performance.now();
    const duration = mode === 'plane' ? 650 : 520;
    function tick(now) {
      const progress = Math.min(1, (now - start) / duration);
      const easing = 1 - (1 - progress) ** 3;
      shown = {
        stocks: from.stocks + (target.stocks - from.stocks) * easing,
        bonds: from.bonds + (target.bonds - from.bonds) * easing,
      };
      paint(progress);
      frame = progress < 1 ? requestAnimationFrame(tick) : 0;
    }
    frame = requestAnimationFrame(tick);
  }

  function describe() {
    const {stocks, bonds} = target;
    const portfolio = total(target);
    const changes = {stocks, bonds, total: portfolio};
    for (const [key, output] of Object.entries(readouts)) {
      output.textContent = signed(changes[key]) + '%';
      output.dataset.tone = tone(changes[key]);
    }
    caption.textContent = captions[mode];
    const result = 'Stocks ' + signed(stocks) + '%, bonds ' + signed(bonds)
      + '%, portfolio ' + signed(portfolio) + '%.';
    const chartDescription = mode === 'bridge'
      ? ' Stock contribution ' + signed(stocks * stockWeight) + ' percentage points. Bond contribution '
        + signed(bonds * bondWeight) + ' percentage points.'
      : '';
    canvas.setAttribute('aria-label', captions[mode] + ' ' + result + chartDescription);
    return result;
  }

  controls.hidden = false;
  describe();
  measure();
  play(shown);
  controls.addEventListener('change', ({target: input}) => {
    if (!input.checked) return;
    const changedView = input.name === 'motion-view';
    if (changedView) mode = input.value;
    else target = scenarios[input.value];
    const result = describe();
    live.textContent = changedView ? captions[mode] + ' ' + result : result;
    play(changedView ? {stocks: 0, bonds: 0} : shown);
  });
  new ResizeObserver(measure).observe(canvas);
  new MutationObserver(measure).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  reducedMotion.addEventListener('change', settle);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) settle();
  });
})();
