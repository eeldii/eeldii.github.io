(() => {
  'use strict';

  const markets = [
    {id: '840', country: 'United States', index: 'S&P 500', label: 'S&P 500', symbol: 'SP:SPX',
      feed: 'OANDA:SPX500USD', source: 'OANDA · CFD proxy', point: [-99, 39]},
    {id: '124', country: 'Canada', index: 'S&P/TSX Composite', label: 'TSX', symbol: 'TSX:TSX', point: [-106, 56]},
    {id: '076', country: 'Brazil', index: 'Ibovespa', label: 'Ibovespa', symbol: 'BMFBOVESPA:IBOV', point: [-54, -13]},
    {id: '826', country: 'United Kingdom', index: 'FTSE 100', label: 'FTSE 100', symbol: 'TVC:UKX',
      feed: 'OANDA:UK100GBP', source: 'OANDA · CFD proxy', point: [-2, 54]},
    {id: '250', country: 'France', index: 'CAC 40', label: 'CAC 40', symbol: 'EURONEXT:PX1', point: [2, 46.5]},
    {id: '276', country: 'Germany', index: 'DAX', label: 'DAX', symbol: 'XETR:DAX', point: [10, 51]},
    {id: '246', country: 'Finland', index: 'OMX Helsinki 25', label: 'OMXH25', symbol: 'OMXHEX:OMXH25',
      point: [24.94, 60.17]},
    {id: '356', country: 'India', index: 'Nifty 50', label: 'Nifty 50', symbol: 'NSE:NIFTY',
      feed: 'NASDAQ:INDY', source: 'iShares INDY · ETF proxy', point: [79, 22]},
    {id: '156', country: 'China', index: 'SSE Composite', label: 'SSE', symbol: 'SSE:000001', point: [104, 36]},
    {id: '392', country: 'Japan', index: 'Nikkei 225', label: 'Nikkei 225', symbol: 'TVC:NI225',
      feed: 'OANDA:JP225USD', source: 'OANDA · CFD proxy', point: [138, 36]},
    {id: '036', country: 'Australia', index: 'S&P/ASX 200', label: 'ASX 200', symbol: 'SP:XJO',
      feed: 'OANDA:AU200AUD', source: 'OANDA · CFD proxy', point: [134, -25]},
    {id: '410', country: 'South Korea', index: 'KOSPI', label: 'EWY proxy', symbol: 'KRX:KOSPI',
      feed: 'AMEX:EWY', source: 'iShares MSCI South Korea · ETF proxy', point: [127.8, 36.3]},
  ];

  const canvas = document.querySelector('.market-canvas');

  const pins = document.querySelector('.market-pins');
  const picker = document.querySelector('#market-select');
  const quoteLink = document.querySelector('#market-quote-link');
  const marketSource = document.querySelector('#selected-market-source');
  const tickerSlot = document.querySelector('#selected-market-ticker');
  const focusGlobe = createGlobe(canvas, markets, selectMarket);
  const buttons = new Map();
  let selectedMarket;
  let tickersReady = false;
  let feedUnavailable = false;
  const changeLabel = document.querySelector('#selected-change-label');
  const rotation = document.querySelector('.globe-toggle');
  const rotationLabel = () => {
    const resume = rotation.textContent.startsWith('Resume');
    const label = resume ? 'Resume rotation' : 'Pause rotation';
    if (rotation.textContent !== label) rotation.textContent = label;
  };
  new MutationObserver(rotationLabel).observe(rotation, {childList:true});
  rotationLabel();

  function makeTicker(market) {
    const tag = document.createElement('tv-ticker-tag');
    tag.className = 'market-change';
    tag.setAttribute('symbol', market.feed ?? market.symbol);
    tag.setAttribute('transparent', '');
    tag.preserveText = true;
    tag.textContent = market.label;
    return tag;
  }

  function updateSelectedTicker() {
    if (tickersReady) {
      tickerSlot.replaceChildren(makeTicker(selectedMarket));
    } else {
      tickerSlot.textContent = feedUnavailable ? 'Change unavailable' : 'Loading change…';
    }
  }

  function selectMarket(market, focus = false) {
    selectedMarket = market;
    picker.value = market.id;
    buttons.forEach((button, id) => button.setAttribute('aria-pressed', String(id === market.id)));
    quoteLink.href = 'https://www.tradingview.com/symbols/' + market.symbol.replace(':', '-') + '/';
    quoteLink.setAttribute('aria-label', 'Open ' + market.index + ' chart on TradingView');
    changeLabel.textContent = market.source ? 'Proxy daily change' : 'Daily change';
    marketSource.textContent = market.source ?? 'Index feed';
    updateSelectedTicker();
    focusGlobe(market, focus);
  }

  markets.forEach(market => {
    const marker = document.createElement('div');
    const button = document.createElement('button');
    const text = document.createElement('span');
    marker.className = 'market-marker';
    const name = document.createElement('span');
    name.className = 'country-label';
    name.textContent = market.country;
    if (market.source) {
      const proxy = document.createElement('span');
      proxy.className = 'market-proxy';
      proxy.textContent = market.source.includes('CFD') ? 'CFD proxy' : 'ETF proxy';
      name.append(' ', proxy);
    }
    marker.append(name);
    button.className = 'market-pin';
    button.type = 'button';
    button.setAttribute('aria-label', market.country + ': ' + market.index);
    button.title = market.country + ' · ' + market.index + (market.source ? ' · ' + market.source : '');
    if (market.source) button.setAttribute('aria-description', market.source);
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
      const tag = makeTicker(market);
      tag.inert = true;
      buttons.get(market.id).parentElement.append(tag);
    });
    tickersReady = true;
    updateSelectedTicker();
  }, {once: true});
  const feedTimeout = setTimeout(showUnavailable, 8000);
  function showUnavailable() {
    feedUnavailable = true;
    if (!tickersReady) updateSelectedTicker();
  }
  tickerScript.addEventListener('error', () => {
    clearTimeout(feedTimeout);
    showUnavailable();
  }, {once:true});
  tickerScript.addEventListener('load', () => {
    customElements.whenDefined('tv-ticker-tag').then(() => clearTimeout(feedTimeout));
  }, {once:true});
  document.head.append(tickerScript);

  picker.hidden = false;
  picker.addEventListener('change', () => selectMarket(markets.find(market => market.id === picker.value), true));
  selectMarket(markets[0]);
})();
