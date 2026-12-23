'use strict';

const root = document.documentElement;
const themeButton = document.querySelector('.theme');

function syncTheme() {
  const dark = root.dataset.theme === 'dark';
  themeButton.setAttribute('aria-pressed', String(dark));
}

themeButton.addEventListener('click', () => {
  root.dataset.theme = themeButton.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
  try { localStorage.setItem('visual-theme', root.dataset.theme); } catch {}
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
  updateProjectLine = () => {
    const card = [hoveredCard, focusedCard, ...projects].find(item => item && !item.hidden);
    if (!card) return;
    const bounds = indicatorList.getBoundingClientRect();
    const item = card.getBoundingClientRect();
    indicatorList.style.setProperty('--project-line-x', (item.left - bounds.left) + 'px');
    indicatorList.style.setProperty('--project-line-y', (item.top - bounds.top - indicatorList.clientTop) + 'px');
    indicatorList.style.setProperty('--project-line-width', item.width + 'px');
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
  const cardObserver = new ResizeObserver(updateProjectLine);
  cardObserver.observe(indicatorList);
  projects.forEach(card => cardObserver.observe(card));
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

syncTheme();

const catalogTabs = document.querySelector('.catalog-tabs');
if (catalogTabs) {
  const tabs = Array.from(catalogTabs.querySelectorAll('[role="tab"]'));
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));

  function selectTab(selected, moveFocus = false) {
    tabs.forEach((tab, index) => {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
    if (moveFocus) selected.focus();
  }

  tabs.forEach((tab, index) => {
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].setAttribute('aria-labelledby', tab.id);
    panels[index].tabIndex = 0;
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const adjacent = tabs.find(item => item !== tab);
      const target = {
        ArrowLeft: adjacent,
        ArrowRight: adjacent,
        Home: tabs[0],
        End: tabs[tabs.length - 1],
      }[event.key];
      if (!target) return;
      event.preventDefault();
      selectTab(target, true);
    });
  });
  const initial = panels.findIndex(panel => '#' + panel.id === location.hash);
  selectTab(tabs[Math.max(0, initial)]);
  catalogTabs.hidden = false;
}
