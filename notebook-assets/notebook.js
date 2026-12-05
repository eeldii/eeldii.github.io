'use strict';

const root = document.documentElement;
const themeButton = document.querySelector('.theme');

function syncTheme() {
  const dark = root.dataset.theme === 'dark';
  themeButton.setAttribute('aria-pressed', String(dark));
  drawLoanChart(loanSeries);
}

themeButton.addEventListener('click', () => {
  root.dataset.theme = themeButton.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  syncTheme();
});

const filters = document.querySelector('.filters');
const projects = document.querySelectorAll('#main-projects > li');
const indicatorList = document.querySelector('.finance-page #main-projects');
let updateProjectLine;
if (indicatorList) {
  let hoveredCard;
  let focusedCard;
  const cardFor = target => target?.closest?.('#main-projects > li');
  const featuredCard = indicatorList.querySelector('.pinned-project');
  updateProjectLine = () => {
    const card = [hoveredCard, focusedCard, featuredCard, ...projects].find(item => item && !item.hidden);
    if (!card) return;
    indicatorList.style.setProperty('--project-line-x', card.offsetLeft + 'px');
    indicatorList.style.setProperty('--project-line-y', card.offsetTop + 'px');
    indicatorList.style.setProperty('--project-line-width', String(card.offsetWidth));
  };
  indicatorList.classList.add('has-project-indicator');
  updateProjectLine();
  indicatorList.addEventListener('pointerover', event => {
    const card = cardFor(event.target);
    if (event.pointerType === 'touch' || !card || card === hoveredCard) return;
    hoveredCard = card;
    updateProjectLine();
  });
  indicatorList.addEventListener('pointerleave', () => {
    hoveredCard = undefined;
    updateProjectLine();
  });
  const updateFocus = target => {
    focusedCard = cardFor(target);
    updateProjectLine();
  };
  indicatorList.addEventListener('focusin', event => updateFocus(event.target));
  indicatorList.addEventListener('focusout', event => updateFocus(event.relatedTarget));
  new ResizeObserver(updateProjectLine).observe(indicatorList);
}
if (filters) {
  const filterButtons = filters.querySelectorAll('button');
  filters.hidden = false;
  filterButtons.forEach(button => {
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      filterButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      projects.forEach(project => {
        project.hidden = button.dataset.filter !== 'all' && project.dataset.kind !== button.dataset.filter;
      });
      updateProjectLine?.();
    });
  });
}

const loanTerms = {
  // Day zero precedes the January 2000 payment. Month 324 ends in December 2026.
  startDate: '1999-12-31',
  months: 324,
  debt: 20000,
  cash: 10000 + 20000,
  annualLoanRate: .035,
  monthlyBudget: 80,
  scheduledPayment: 80,
  taxMode: 'none',
};
const slider = document.querySelector('#annual-return');
const breakEvenButton = document.querySelector('#break-even');
// With equal monthly budgets and no taxes or fees, break-even occurs
// when the investment growth rate equals the loan rate per month.
const breakEvenPercent = Number((100 * Math.expm1(12 * Math.log1p(loanTerms.annualLoanRate / 12))).toFixed(2));
const chart = document.querySelector('#loan-chart');
const returnValue = document.querySelector('#return-value');
const repayTotal = document.querySelector('#repay-total');
const investTotal = document.querySelector('#invest-total');
const outcome = document.querySelector('#loan-outcome');
const calculator = document.querySelector('.calculator');
const euros = new Intl.NumberFormat('en-IE', {
  style: 'currency', currency: 'EUR', maximumFractionDigits: 0,
});
const percent = new Intl.NumberFormat('en-IE', {
  style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 2,
});

function drawLoanChart(series) {
  const {width, height} = chart.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  chart.width = Math.round(width * scale);
  chart.height = Math.round(height * scale);
  const ctx = chart.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  const palette = getComputedStyle(chart);

  const left = 48;
  const right = width - 18;
  const top = 12;
  const bottom = height - 26;
  const peak = Math.max(...series.flatMap(({values}) => values));
  const magnitude = 10 ** Math.floor(Math.log10(peak / 4));
  const step = Math.ceil(peak / (4 * magnitude)) * magnitude;
  const x = month => left + month / loanTerms.months * (right - left);
  const y = value => bottom - value / (step * 4) * (bottom - top);

  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = palette.getPropertyValue('--panel-text').trim();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  ctx.strokeStyle = palette.getPropertyValue('--chart-grid').trim();
  for (let value = 0; value <= step * 4; value += step) {
    ctx.beginPath();
    ctx.moveTo(left, y(value));
    ctx.lineTo(right, y(value));
    ctx.stroke();
    ctx.fillText(value ? '€' + value / 1000 + 'k' : '€0', left - 8, y(value));
  }

  ctx.textAlign = 'center';
  const years = width < 360 ? [2000, 2013, 2026] : [2000, 2007, 2013, 2020, 2026];
  years.forEach(year => {
    const month = year === 2026 ? loanTerms.months : (year - 2000) * 12;
    ctx.fillText(String(year), x(month), bottom + 15);
  });

  const leader = calculator.dataset.leader;
  series.forEach(({values, strategy, dash}) => {
    const color = palette.getPropertyValue('--chart-' + strategy).trim();
    const isLeader = strategy === leader;
    ctx.strokeStyle = color;
    ctx.lineWidth = isLeader ? 3.5 : 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(x(0), y(values[0]));
    values.slice(1).forEach((value, index) => ctx.lineTo(x(index + 1), y(value)));
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(right, y(values.at(-1)), isLeader ? 4 : 3, 0, 2 * Math.PI);
    ctx.fill();
  });
}

let loanSeries;
function updateLoanComparison() {
  const rate = Number(slider.value);
  const comparison = simulateComparison({...loanTerms, annualInvestmentReturn: rate / 100});
  const {repayNow, investFirst} = comparison.strategies;
  loanSeries = [
    {values: repayNow.records.map(record => record.netWorthAfterSale), strategy: 'repay', dash: [5, 5]},
    {values: investFirst.records.map(record => record.netWorthAfterSale), strategy: 'invest', dash: []},
  ];
  returnValue.value = percent.format(rate / 100);
  slider.setAttribute('aria-valuetext', returnValue.value);
  repayTotal.textContent = euros.format(repayNow.final.netWorthAfterSale);
  investTotal.textContent = euros.format(investFirst.final.netWorthAfterSale);
  const difference = Math.round(comparison.endingNetWorthDifference);
  const isBreakEven = rate === breakEvenPercent || difference === 0;
  const leadingStrategy = isBreakEven ? 'even' : difference > 0 ? 'repay' : 'invest';
  calculator.dataset.leader = leadingStrategy;
  if (leadingStrategy === 'repay') loanSeries.reverse();
  drawLoanChart(loanSeries);
  outcome.textContent = isBreakEven
    ? 'Break-even. Both strategies end at about the same net worth.'
    : (difference > 0 ? 'Repaying immediately' : 'Investing the loan') + ' ends ' + euros.format(Math.abs(difference)) + ' ahead.';
  chart.setAttribute('aria-label', 'Projected net worth from 2000 to 2026. Invest the loan ends at '
    + investTotal.textContent + '. Repay immediately ends at ' + repayTotal.textContent + '.');
}

document.querySelector('.loan-comparison').hidden = false;
slider.addEventListener('input', updateLoanComparison);
breakEvenButton.addEventListener('click', () => {
  if (Number(slider.value) === breakEvenPercent) return;
  slider.value = String(breakEvenPercent);
  updateLoanComparison();
});
updateLoanComparison();
syncTheme();
new ResizeObserver(() => drawLoanChart(loanSeries)).observe(chart);
