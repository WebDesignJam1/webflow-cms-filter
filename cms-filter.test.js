// Run: npm install && npm test
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const script = fs.readFileSync(path.join(__dirname, 'cms-filter.js'), 'utf8');

const html = `
  <form><input id="search" wdj-search></form>
  <button id="all" wdj-filter="type" wdj-value="">All</button>
  <button id="design" wdj-filter="type">Design</button>
  <label id="red" wdj-filter="color" wdj-value="Red"><input type="checkbox"></label>
  <label id="blue" wdj-filter="color" wdj-value="Blue"><input type="checkbox"></label>
  <select id="sort" wdj-sort><option value=""></option><option value="price:asc"></option><option value="price:desc"></option></select>
  <span id="count" wdj-count></span>
  <div wdj-list wdj-page-size="2">
    <div id="a">Alpha <i wdj-field="type">Design</i><i wdj-field="color">Red</i><i wdj-field="price">$1,200</i></div>
    <div id="b">Beta <i wdj-field="type">Development</i><i wdj-field="color">Blue</i><i wdj-field="price">$90</i></div>
    <div id="c">Gamma <i wdj-field="type">Design</i><i wdj-field="color">Blue</i><i wdj-field="color">Green</i><i wdj-field="price">$300</i></div>
  </div>
  <div id="empty" wdj-empty>Nothing found</div>
  <button id="reset" wdj-reset>Reset</button>
  <button id="more" wdj-more>Load more</button>`;

function page(query = '') {
  const { window } = new JSDOM(html, { url: `https://example.com/work${query}`, runScripts: 'outside-only' });
  window.eval(script);
  if (window.document.readyState === 'loading') {
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  }
  const $ = (id) => window.document.getElementById(id);
  return {
    window,
    $,
    shown: () =>
      Array.from(window.document.querySelector('[wdj-list]').children)
        .filter((item) => item.style.display !== 'none')
        .map((item) => item.id)
        .join(''),
    check: (id) => $(id).querySelector('input').click(),
    change: (id, value, type) => {
      $(id).value = value;
      $(id).dispatchEvent(new window.Event(type, { bubbles: true }));
    },
  };
}

test('shows one page of items, then loads more', () => {
  const p = page();
  assert.equal(p.shown(), 'ab');
  assert.equal(p.$('count').textContent, '3');
  p.$('more').click();
  assert.equal(p.shown(), 'abc');
  assert.equal(p.$('more').style.display, 'none');
});

test('filters by a button and clears with "All"', () => {
  const p = page();
  p.$('design').click();
  assert.equal(p.shown(), 'ac');
  assert.ok(p.$('design').classList.contains('is-active'));
  p.$('all').click();
  assert.equal(p.$('count').textContent, '3');
});

test('checkboxes of one field are OR, different fields are AND', () => {
  const p = page();
  p.check('red');
  assert.equal(p.shown(), 'a');
  p.check('blue');
  assert.equal(p.$('count').textContent, '3');
  p.check('red');
  p.$('design').click();
  assert.equal(p.shown(), 'c');
});

test('searches and shows the empty state', () => {
  const p = page();
  p.change('search', 'gam', 'input');
  assert.equal(p.shown(), 'c');
  p.change('search', 'nothing', 'input');
  assert.equal(p.$('empty').style.display, 'block');
});

test('sorts prices as numbers', () => {
  const p = page();
  p.$('more').click();
  p.change('sort', 'price:asc', 'change');
  p.$('more').click();
  assert.equal(p.shown(), 'bca');
  p.$('reset').click();
  p.$('more').click();
  assert.equal(p.shown(), 'abc');
});

test('reads filters from the URL and keeps UTM tags', () => {
  const p = page('?utm_source=ads&color=Blue&color=Red&type=Design');
  assert.equal(p.shown(), 'ac');
  assert.ok(p.$('blue').querySelector('input').checked);
  p.$('reset').click();
  assert.equal(p.window.location.search, '?utm_source=ads');
});

/** Item names in the order of a sort by one field. */
function order(values, sort) {
  const items = Object.entries(values).map(([id, value]) => `<div id="${id}"><i wdj-field="x">${value}</i></div>`);
  const { window } = new JSDOM(`<div wdj-list>${items.join('')}</div>`, {
    url: `https://example.com/?sort=x:${sort}`,
    runScripts: 'outside-only',
  });
  window.eval(script);
  if (window.document.readyState === 'loading') {
    window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
  }
  return Array.from(window.document.querySelector('[wdj-list]').children, (item) => item.id).join('');
}

test('sorts dates written in words or with slashes', () => {
  assert.equal(order({ a: 'May 12, 2024', b: 'June 3, 2023', c: 'January 30, 2025' }, 'desc'), 'cab');
  assert.equal(order({ a: 'May 12, 2024', b: 'June 3, 2023', c: 'January 30, 2025' }, 'asc'), 'bac');
  assert.equal(order({ a: '12 May 2024', b: '30 Jun 2023', c: '1 Jan 2025' }, 'asc'), 'bac');
  assert.equal(order({ a: 'May 2024', b: 'June 2023', c: 'January 2024' }, 'asc'), 'bca');
  assert.equal(order({ a: '5/12/2024', b: '11/3/2023', c: '1/30/2025' }, 'asc'), 'bac');
  assert.equal(order({ a: '2024-05-12', b: '2023-06-03', c: '2025-01-30' }, 'asc'), 'bac');
});

test('sorts numbers with units, minus signs and a decimal comma', () => {
  assert.equal(order({ a: '$ 1,200.50 USD', b: '$90', c: '$1,000,000' }, 'asc'), 'bac');
  assert.equal(order({ a: '1.200,50 €', b: '90,00 €', c: '300 €' }, 'asc'), 'bca');
  assert.equal(order({ a: '5 °C', b: '-10 °C', c: '-2.5 °C' }, 'asc'), 'bca');
  assert.equal(order({ a: 'Room A-12', b: 'Room A-2', c: 'Room A-7' }, 'asc'), 'bca');
});
