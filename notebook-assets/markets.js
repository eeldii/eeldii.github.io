(() => {
  'use strict';

  const markets = [
    {id: '840', country: 'United States', index: 'S&P 500', label: 'S&P 500', symbol: 'SP:SPX',
      feed: 'OANDA:SPX500USD', source: 'OANDA · CFD proxy', point: [-99, 39], pin: [-101, 38]},
    {id: '124', country: 'Canada', index: 'S&P/TSX Composite', label: 'TSX', symbol: 'TSX:TSX', point: [-106, 56], pin: [-106, 64]},
    {id: '076', country: 'Brazil', index: 'Ibovespa', label: 'Ibovespa', symbol: 'BMFBOVESPA:IBOV', point: [-54, -13], pin: [-55, -14]},
    {id: '826', country: 'United Kingdom', index: 'FTSE 100', label: 'FTSE 100', symbol: 'TVC:UKX',
      feed: 'OANDA:UK100GBP', source: 'OANDA · CFD proxy', point: [-2, 54], pin: [-23, 63]},
    {id: '250', country: 'France', index: 'CAC 40', label: 'CAC 40', symbol: 'EURONEXT:PX1', point: [2, 46.5], pin: [-19, 39]},
    {id: '276', country: 'Germany', index: 'DAX', label: 'DAX', symbol: 'XETR:DAX', point: [10, 51], pin: [43, 45]},
    {id: '246', country: 'Finland', index: 'OMX Helsinki 25', label: 'OMXH25', symbol: 'OMXHEX:OMXH25',
      point: [24.94, 60.17], pin: [39, 63]},
    {id: '356', country: 'India', index: 'Nifty 50', label: 'Nifty 50', symbol: 'NSE:NIFTY',
      feed: 'NASDAQ:INDY', source: 'iShares INDY · ETF proxy', point: [79, 22], pin: [72, 0]},
    {id: '156', country: 'China', index: 'SSE Composite', label: 'SSE', symbol: 'SSE:000001', point: [104, 36], pin: [78, 30]},
    {id: '392', country: 'Japan', index: 'Nikkei 225', label: 'Nikkei 225', symbol: 'TVC:NI225',
      feed: 'OANDA:JP225USD', source: 'OANDA · CFD proxy', point: [138, 36], pin: [146, 63]},
    {id: '036', country: 'Australia', index: 'S&P/ASX 200', label: 'ASX 200', symbol: 'SP:XJO',
      feed: 'OANDA:AU200AUD', source: 'OANDA · CFD proxy', point: [134, -25], pin: [135, -32]},
  ];

  const root = document.documentElement;
  const canvas = document.querySelector('.market-canvas');
  const context = canvas.getContext('2d');
  const pins = document.querySelector('.market-pins');
  const picker = document.querySelector('#market-select');
  const details = document.querySelector('.market-detail');
  const summaryIndex = document.querySelector('#market-summary');
  const countryName = document.querySelector('#market-country');
  const indexName = document.querySelector('#market-index');
  const symbolName = document.querySelector('#market-symbol');
  const widget = document.querySelector('#market-widget');
  const status = document.querySelector('#market-status');
  const quoteLink = document.querySelector('#market-quote-link');
  const theme = document.querySelector('.theme');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const countries = context ? marketCountryPaths.map(([id, path]) => ({id, shape: new Path2D(path)})) : [];
  const buttons = new Map();
  let selected;
  let cancelQuoteLoad;

  function position([longitude, latitude]) {
    return [(longitude + 180) / 360, (82 - latitude) / 142];
  }

  function sourceUrl(market) {
    return 'https://www.tradingview.com/symbols/' + market.symbol.replace(':', '-') + '/';
  }

  function connectMarketPointer(network, line) {
    const map = canvas.parentElement;
    const targets = markets.map(({pin}) => position(pin));
    let frame = 0;
    let pointer;

    function hideLine() {
      cancelAnimationFrame(frame);
      frame = 0;
      line.classList.remove('is-visible');
    }

    map.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      pointer = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const {left, top, width, height} = network.getBoundingClientRect();
        const x = pointer.clientX - left;
        const y = pointer.clientY - top;
        if (x < 0 || x > width || y < 0 || y > height || !width || !height) {
          hideLine();
          return;
        }

        let nearest;
        let distance = Infinity;
        for (const target of targets) {
          const [pinX, pinY] = target;
          const candidate = (pinX * width - x) ** 2 + (pinY * height - y) ** 2;
          if (candidate >= distance) continue;
          nearest = target;
          distance = candidate;
        }
        line.setAttribute('x1', x / width * 1000);
        line.setAttribute('y1', y / height * 400);
        line.setAttribute('x2', nearest[0] * 1000);
        line.setAttribute('y2', nearest[1] * 400);
        line.classList.add('is-visible');
      });
    });
    map.addEventListener('pointerleave', hideLine);
    map.addEventListener('pointercancel', hideLine);
  }

  function startMarketNetwork() {
    if (!context || !('IntersectionObserver' in window)) return;
    const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const network = svg('svg');
    if (typeof network.pauseAnimations !== 'function') return;
    network.classList.add('market-network');
    network.setAttribute('viewBox', '0 0 1000 400');
    network.setAttribute('preserveAspectRatio', 'none');
    network.setAttribute('aria-hidden', 'true');
    const pointerLine = svg('line');
    pointerLine.classList.add('market-pointer-line');
    network.append(pointerLine);

    function loopAnimation(tag, seconds, phase) {
      const animation = svg(tag);
      animation.setAttribute('dur', seconds + 's');
      animation.setAttribute('begin', -phase + 's');
      animation.setAttribute('repeatCount', 'indefinite');
      return animation;
    }

    // Each route starts and ends at the same country anchors as the ticker lines.
    const anchors = new Map(markets.map(({id, point}) => [id, position(point)]));
    const routes = [
      {from: '840', to: '826', lift: 60, seconds: 7, phase: 2}, // North Atlantic
      {from: '076', to: '840', lift: 48, seconds: 8, phase: 5}, // Americas
      {from: '076', to: '356', lift: 32, seconds: 11, phase: 0}, // South Atlantic to Asia
      {from: '276', to: '392', lift: 94, seconds: 9, phase: 4}, // Europe to Asia
      {from: '392', to: '036', lift: 75, seconds: 8, phase: 1}, // Asia-Pacific
    ];
    for (const {from, to, lift, seconds, phase} of routes) {
      const [x1, y1] = anchors.get(from);
      const [x2, y2] = anchors.get(to);
      const path = `M ${x1 * 1000} ${y1 * 400} Q ${(x1 + x2) * 500 + lift / 2} ${(y1 + y2) * 200 - lift} ${x2 * 1000} ${y2 * 400}`;
      const route = svg('path');
      route.classList.add('market-route');
      route.setAttribute('d', path);
      const pulse = svg('circle');
      pulse.classList.add('market-route-pulse');
      pulse.setAttribute('r', '3');
      const motion = loopAnimation('animateMotion', seconds, phase);
      motion.setAttribute('path', path);
      pulse.append(motion);
      network.append(route, pulse);
    }

    // Illustrative tanker paths use offshore waypoints in longitude and latitude.
    const tankerRoutes = [
      {start: [-72, 36], curves: [[[-47, 45], [-13, 39]]], seconds: 27, phase: 5, cargo: ['1.3M', '740k']},
      {start: [-36, -22], curves: [[[-23, -29], [-5, -33]]], seconds: 23, phase: 3, cargo: ['910k', '1.8M']},
      {start: [61, 22], curves: [[[67, 5], [78, 4]], [[86, 2], [94, 3]]], seconds: 25, phase: 8, cargo: ['2.0M', '630k']},
      {start: [145, 34], curves: [[[150, 23], [151, 12]], [[154, 2], [165, -12]], [[165, -20], [156, -32]]], seconds: 32, phase: 12, cargo: ['880k', '1.1M']},
      {start: [-179, -28], curves: [[[-149, -34], [-116, -31]]], seconds: 29, phase: 10, cargo: ['1.5M', '560k']},
    ];
    const mapPoint = point => {
      const [x, y] = position(point);
      return `${x * 1000} ${y * 400}`;
    };
    for (const {start, curves, seconds, phase, cargo} of tankerRoutes) {
      const path = `M ${mapPoint(start)}` + curves.map(([control, end]) =>
        ` Q ${mapPoint(control)} ${mapPoint(end)}`).join('');
      cargo.forEach((barrels, index) => {
        const offset = phase + index * seconds / cargo.length;
        const tanker = svg('g');
        tanker.classList.add('market-tanker');
        const dot = svg('circle');
        dot.setAttribute('r', '3.5');
        const label = svg('text');
        label.setAttribute('x', '7');
        label.setAttribute('y', '-5');
        label.textContent = barrels + ' bbl';
        const motion = loopAnimation('animateMotion', seconds, offset);
        motion.setAttribute('path', path);
        const fade = loopAnimation('animate', seconds, offset);
        fade.setAttribute('attributeName', 'opacity');
        fade.setAttribute('values', '0;1;1;0');
        fade.setAttribute('keyTimes', '0;.08;.92;1');
        tanker.append(dot, label, motion, fade);
        network.append(tanker);
      });
    }
    pins.before(network);
    connectMarketPointer(network, pointerLine);

    const note = document.createElement('span');
    note.className = 'market-tanker-note';
    note.textContent = 'Tankers · simulated cargo';
    const toggle = document.createElement('button');
    toggle.className = 'market-motion-toggle';
    toggle.type = 'button';
    canvas.closest('figure').querySelector('figcaption').append(note, toggle);
    let inView = false;
    let paused = false;

    function syncMotion() {
      const canMove = !reducedMotion.matches;
      toggle.hidden = !canMove;
      toggle.textContent = paused ? 'Resume map motion' : 'Pause map motion';
      if (canMove && inView && !paused && !document.hidden) {
        network.unpauseAnimations();
      } else {
        network.pauseAnimations();
      }
    }

    toggle.addEventListener('click', () => {
      paused = !paused;
      syncMotion();
    });
    document.addEventListener('visibilitychange', syncMotion);
    reducedMotion.addEventListener('change', syncMotion);
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      syncMotion();
    }).observe(canvas);
    syncMotion();
  }

  function sendMarketSignal(market) {
    if (!context || reducedMotion.matches || !Element.prototype.animate) return;
    const {width, height} = pins.getBoundingClientRect();
    if (!width || !height) return;
    const [x, y] = position(market.point);
    const [pinX, pinY] = position(market.pin);
    const signal = document.createElement('span');
    signal.className = 'market-signal';
    signal.setAttribute('aria-hidden', 'true');
    signal.style.left = x * 100 + '%';
    signal.style.top = y * 100 + '%';
    pins.prepend(signal);
    const animation = signal.animate([
      {translate: '0 0', opacity: 0},
      {opacity: 1, offset: .16},
      {opacity: 1, offset: .72},
      {translate: `${(pinX - x) * width}px ${(pinY - y) * height}px`, opacity: 0},
    ], {duration: 740, easing: 'cubic-bezier(.2, .55, .35, 1)'});
    animation.onfinish = () => signal.remove();
  }

  function drawMap() {
    if (!context) return;
    const {width, height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    const style = getComputedStyle(canvas);
    const color = name => style.getPropertyValue(name).trim();

    context.strokeStyle = color('--atlas-grid');
    context.lineWidth = 1;
    context.beginPath();
    for (const longitude of [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150]) {
      const [x] = position([longitude, 0]);
      context.moveTo(x * width, 0);
      context.lineTo(x * width, height);
    }
    for (const latitude of [-30, 0, 30, 60]) {
      const [,y] = position([0, latitude]);
      context.moveTo(0, y * height);
      context.lineTo(width, y * height);
    }
    context.stroke();

    context.save();
    context.scale(width / 1000, height / 400);
    context.lineWidth = .8 * 1000 / width;
    context.strokeStyle = color('--atlas-outline');
    context.fillStyle = color('--atlas-land');
    countries.forEach(({shape}) => {
      context.fill(shape, 'evenodd');
      context.stroke(shape);
    });
    const activeCountry = countries.find(({id}) => id === selected?.id);
    if (activeCountry) {
      context.fillStyle = color('--atlas-highlight');
      context.strokeStyle = color('--accent');
      context.fill(activeCountry.shape, 'evenodd');
      context.stroke(activeCountry.shape);
    }
    context.restore();

    const drawConnector = market => {
      const [x, y] = position(market.point);
      const [pinX, pinY] = position(market.pin);
      const isSelected = market === selected;
      const ink = color(isSelected ? '--accent' : '--atlas-connector');
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(x * width, y * height);
      context.lineTo(pinX * width, pinY * height);
      context.strokeStyle = color('--atlas-water');
      context.lineWidth = isSelected ? 5 : 3.5;
      context.stroke();
      context.strokeStyle = ink;
      context.lineWidth = isSelected ? 2.4 : 1.5;
      context.stroke();
      context.beginPath();
      context.arc(x * width, y * height, isSelected ? 3.6 : 2.8, 0, Math.PI * 2);
      context.fillStyle = ink;
      context.fill();
      context.strokeStyle = color('--atlas-water');
      context.lineWidth = 1;
      context.stroke();
    };
    markets.filter(market => market !== selected).forEach(drawConnector);
    if (selected) drawConnector(selected);
  }

  function loadQuote(market) {
    cancelQuoteLoad?.();
    const container = document.createElement('div');
    container.className = 'tradingview-widget-container';
    const holder = document.createElement('div');
    holder.className = 'tradingview-widget-container__widget';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-single-quote.js';
    script.async = true;
    script.textContent = JSON.stringify({
      symbol: market.feed ?? market.symbol, width: '100%', locale: 'en',
      colorTheme: root.dataset.theme === 'dark' ? 'dark' : 'light', isTransparent: false,
    });

    status.textContent = 'Loading quote…';
    status.hidden = false;
    let timer;
    const observer = new MutationObserver(() => {
      const frame = holder.querySelector('iframe') || container.querySelector('iframe');
      if (!frame) return;
      observer.disconnect();
      frame.title = market.index + ' quote from TradingView' + (market.source ? ' · ' + market.source : '');
      frame.addEventListener('load', () => {
        clearTimeout(timer);
        if (container.isConnected) status.hidden = true;
      }, {once: true});
    });
    function showFallback() {
      observer.disconnect();
      clearTimeout(timer);
      if (container.isConnected) status.textContent = 'The embedded quote is unavailable. You can open the quote directly below.';
    }
    cancelQuoteLoad = () => {
      observer.disconnect();
      clearTimeout(timer);
    };

    script.addEventListener('error', showFallback, {once: true});
    container.append(holder);
    widget.replaceChildren(container);
    observer.observe(container, {childList: true, subtree: true});
    container.append(script);
    timer = setTimeout(showFallback, 8000);
  }

  function selectMarket(market, pulse = false) {
    if (market === selected) return;
    selected = market;
    picker.value = market.id;
    buttons.forEach((button, id) => button.setAttribute('aria-pressed', String(id === market.id)));
    countryName.textContent = market.country;
    indexName.textContent = market.index;
    summaryIndex.textContent = market.index;
    symbolName.textContent = market.source ?? market.symbol;
    quoteLink.href = sourceUrl(market);
    drawMap();
    if (details.open) loadQuote(market);
    if (pulse) sendMarketSignal(market);
    const pin = buttons.get(market.id);
    if (pulse && !reducedMotion.matches && pin.animate) {
      pin.animate([
        {boxShadow: '0 0 0 0 var(--accent)'},
        {boxShadow: '0 0 0 7px transparent'},
      ], {duration: 320, easing: 'ease-out'});
    }
  }

  markets.forEach(market => {
    const [x, y] = position(market.pin);
    const marker = document.createElement('div');
    const button = document.createElement('button');
    const text = document.createElement('span');
    marker.className = 'market-marker';
    marker.style.setProperty('--pin-x', x * 100 + '%');
    marker.style.setProperty('--pin-y', y * 100 + '%');
    if (x > .8) marker.dataset.edge = 'east';
    button.className = 'market-pin';
    button.type = 'button';
    button.setAttribute('aria-label', market.country + ': ' + market.index);
    button.title = market.country + ' · ' + market.index;
    text.textContent = market.label;
    button.append(text);
    button.addEventListener('click', () => selectMarket(market, true));
    buttons.set(market.id, button);
    marker.append(button);
    pins.append(marker);
    picker.add(new Option(market.country + ' · ' + market.index, market.id));
  });

  const tickerScript = document.createElement('script');
  tickerScript.type = 'module';
  tickerScript.src = 'https://widgets.tradingview-widget.com/w/en/tv-ticker-tag.js';
  tickerScript.addEventListener('load', async () => {
    await customElements.whenDefined('tv-ticker-tag');
    markets.forEach(market => {
      const tag = document.createElement('tv-ticker-tag');
      tag.className = 'market-change';
      tag.setAttribute('symbol', market.feed ?? market.symbol);
      tag.setAttribute('transparent', '');
      // Keep the public benchmark label instead of the quote feed's ticker.
      tag.preserveText = true;
      tag.textContent = market.label;
      tag.inert = true;
      buttons.get(market.id).parentElement.append(tag);
    });
  }, {once: true});
  document.head.append(tickerScript);

  picker.parentElement.hidden = false;
  picker.addEventListener('change', () => selectMarket(markets.find(market => market.id === picker.value), true));
  if (document.body.classList.contains('markets-page')) {
    theme.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
    theme.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('theme', root.dataset.theme); } catch {}
      theme.setAttribute('aria-pressed', String(root.dataset.theme === 'dark'));
    });
  }
  selectMarket(markets[0]);
  startMarketNetwork();
  details.addEventListener('toggle', () => {
    if (details.open) {
      loadQuote(selected);
    } else {
      cancelQuoteLoad?.();
      widget.replaceChildren();
      status.hidden = true;
    }
  });
  new MutationObserver(() => {
    drawMap();
    if (details.open) loadQuote(selected);
  }).observe(root, {attributes: true, attributeFilter: ['data-theme']});
  new ResizeObserver(drawMap).observe(canvas);
})();
