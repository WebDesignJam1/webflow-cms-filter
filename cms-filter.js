/*!
 * Webflow CMS filter: search, filters, sorting and "load more" for a Collection List.
 * Configured with custom attributes in the Webflow Designer. No dependencies.
 * https://github.com/WebDesignJam1/webflow-cms-filter
 * MIT License
 */
(function () {
  'use strict';

  const clean = (text) => (text || '').replace(/\s+/g, ' ').trim();
  const key = (text) => clean(text).toLowerCase();

  const MONTH =
    /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/i;

  /** Dates need a month name or 3 groups of digits, because Date.parse also accepts texts like "Item 5". */
  const toDate = (value) =>
    (MONTH.test(value) && /\d/.test(value)) || /^\d+([-/.])\d+\1\d+/.test(value) ? Date.parse(value) : NaN;

  /** One number with an optional currency or unit: "$1,200", "1.200,50 €", "-5 °C". */
  const toNumber = (value) => {
    const match = value.match(/^(\D*)(\d+(?:[.,' ]\d+)*)\D*$/);
    if (!match || MONTH.test(value)) return NaN;
    const [, before, digits] = match;
    const marks = digits.replace(/\d/g, '');
    const last = marks.slice(-1);
    // The last dot or comma is the decimal point, unless it repeats or is a comma before 3 digits.
    const decimal =
      (last === '.' || last === ',') && marks.indexOf(last) === marks.length - 1 && !/^\d+,\d{3}$/.test(digits);
    const at = decimal ? digits.lastIndexOf(last) : digits.length;
    const number = Number(`${digits.slice(0, at).replace(/\D/g, '')}.${digits.slice(at + 1)}`);
    return /(^|\s)-[^\w\s]?$/.test(before) ? -number : number;
  };

  class CmsFilter {
    constructor(list) {
      this.list = list;
      this.name = list.getAttribute('wdj-list') || '';
      this.pageSize = parseInt(list.getAttribute('wdj-page-size'), 10) || Infinity;
      this.visible = this.pageSize;
      this.search = '';
      this.sort = '';
      this.filters = new Map();

      this.items = Array.from(list.children).map((element, index) => ({
        element,
        index,
        text: key(element.textContent),
        fields: this.readFields(element),
      }));

      this.bind();
      this.readUrl();
      this.syncControls();
      this.render();
    }

    /** Controls belong to a list when wdj-for matches its name. */
    controls(attribute) {
      return Array.from(document.querySelectorAll(`[${attribute}]`)).filter(
        (element) => (element.getAttribute('wdj-for') || '') === this.name
      );
    }

    /** One field can repeat inside an item, for example several tags. */
    readFields(element) {
      const fields = new Map();
      element.querySelectorAll('[wdj-field]').forEach((node) => {
        const name = node.getAttribute('wdj-field');
        const value = clean(node.getAttribute('wdj-value') || node.textContent);
        if (!value) return;
        if (!fields.has(name)) fields.set(name, []);
        fields.get(name).push(value);
      });
      return fields;
    }

    bind() {
      this.controls('wdj-search').forEach((input) => {
        input.addEventListener('input', () => {
          this.search = clean(input.value);
          this.update();
        });
        // Webflow wraps inputs in a form, and Enter would submit it.
        if (input.form) input.form.addEventListener('submit', (event) => this.stop(event), true);
      });

      this.controls('wdj-filter').forEach((control) => {
        const name = control.getAttribute('wdj-filter');
        const input = this.inputOf(control);
        if (input) {
          input.addEventListener('change', () => {
            if (input.type === 'checkbox') this.toggle(name, this.valueOf(control), input.checked);
            else this.set(name, this.valueOf(control));
          });
          return;
        }
        if (!control.matches('a, button')) {
          control.setAttribute('role', 'button');
          control.tabIndex = 0;
          control.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              control.click();
            }
          });
        }
        control.addEventListener('click', (event) => {
          event.preventDefault();
          this.set(name, this.valueOf(control));
        });
      });

      this.controls('wdj-sort').forEach((select) => {
        select.addEventListener('change', () => {
          this.sort = select.value;
          this.update();
        });
      });

      this.controls('wdj-reset').forEach((button) => {
        button.addEventListener('click', (event) => {
          event.preventDefault();
          this.search = '';
          this.sort = '';
          this.filters.clear();
          this.syncControls();
          this.update();
        });
      });

      this.controls('wdj-more').forEach((button) => {
        button.addEventListener('click', (event) => {
          event.preventDefault();
          this.visible += this.pageSize;
          this.render();
        });
      });
    }

    stop(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    /** Webflow puts the attribute on the label around a checkbox or radio. */
    inputOf(control) {
      return control.matches('input, select') ? control : control.querySelector('input, select');
    }

    /** An empty wdj-value means "All". */
    valueOf(control) {
      const input = this.inputOf(control);
      if (input && input.matches('select')) return clean(input.value);
      if (control.hasAttribute('wdj-value')) return clean(control.getAttribute('wdj-value'));
      return clean(control.textContent);
    }

    set(name, value) {
      if (value) this.filters.set(name, [value]);
      else this.filters.delete(name);
      this.syncControls();
      this.update();
    }

    toggle(name, value, on) {
      const values = (this.filters.get(name) || []).filter((item) => key(item) !== key(value));
      if (on) values.push(value);
      if (values.length) this.filters.set(name, values);
      else this.filters.delete(name);
      this.syncControls();
      this.update();
    }

    update() {
      this.visible = this.pageSize;
      this.writeUrl();
      this.render();
    }

    /** Values of one field are OR, different fields are AND. */
    matches(item) {
      if (this.search && !key(this.search).split(' ').every((word) => item.text.includes(word))) return false;
      for (const [name, wanted] of this.filters) {
        const own = (item.fields.get(name) || []).map(key);
        if (!wanted.some((value) => own.includes(key(value)))) return false;
      }
      return true;
    }

    sorted(items) {
      if (!this.sort) return items.slice().sort((a, b) => a.index - b.index);
      const [name, direction] = this.sort.split(':');
      const sign = direction === 'desc' ? -1 : 1;
      const read = (item) => (item.fields.get(name) || [''])[0];
      return items.slice().sort((a, b) => sign * this.compare(read(a), read(b)) || a.index - b.index);
    }

    compare(a, b) {
      const [x, y] = [toNumber(a), toNumber(b)];
      if (!Number.isNaN(x) && !Number.isNaN(y)) return x - y;
      const [d, e] = [toDate(a), toDate(b)];
      if (!Number.isNaN(d) && !Number.isNaN(e)) return d - e;
      return a.localeCompare(b, undefined, { numeric: true });
    }

    render() {
      const found = this.sorted(this.items.filter((item) => this.matches(item)));
      const shown = new Set(found.slice(0, this.visible));

      this.sorted(this.items).forEach((item) => {
        item.element.style.display = shown.has(item) ? '' : 'none';
        this.list.appendChild(item.element);
      });

      this.controls('wdj-count').forEach((node) => {
        node.setAttribute('aria-live', 'polite');
        node.textContent = String(found.length);
      });
      this.controls('wdj-empty').forEach((node) => {
        node.style.display = found.length ? 'none' : 'block';
      });
      this.controls('wdj-more').forEach((node) => {
        node.style.display = found.length > this.visible ? '' : 'none';
      });

      this.list.dispatchEvent(
        new CustomEvent('wdj:filtered', { bubbles: true, detail: { found: found.length, shown: shown.size } })
      );
    }

    syncControls() {
      this.controls('wdj-search').forEach((input) => {
        input.value = this.search;
      });
      this.controls('wdj-sort').forEach((select) => {
        select.value = this.sort;
      });
      this.controls('wdj-filter').forEach((control) => {
        const values = this.filters.get(control.getAttribute('wdj-filter')) || [];
        const input = this.inputOf(control);
        if (input && input.matches('select')) {
          input.value = values[0] || '';
          return;
        }
        const own = this.valueOf(control);
        const active = own ? values.some((value) => key(value) === key(own)) : values.length === 0;
        control.classList.toggle('is-active', active);
        if (input) {
          input.checked = active;
          // Webflow draws custom checkboxes and radios with its own element.
          const custom = control.querySelector('.w-checkbox-input, .w-radio-input');
          if (custom && custom !== input) custom.classList.toggle('w--redirected-checked', active);
        } else {
          control.setAttribute('aria-pressed', String(active));
        }
      });
    }

    param(name) {
      return this.name ? `${this.name}-${name}` : name;
    }

    fieldNames() {
      return new Set(this.controls('wdj-filter').map((control) => control.getAttribute('wdj-filter')));
    }

    readUrl() {
      const params = new URLSearchParams(window.location.search);
      this.search = clean(params.get(this.param('q')) || '');
      this.sort = params.get(this.param('sort')) || '';
      this.fieldNames().forEach((name) => {
        const values = params.getAll(this.param(name)).map(clean).filter(Boolean);
        if (values.length) this.filters.set(name, values);
      });
    }

    /** Other parameters, such as UTM tags, stay in place. */
    writeUrl() {
      const url = new URL(window.location.href);
      const put = (name, values) => {
        url.searchParams.delete(this.param(name));
        values.filter(Boolean).forEach((value) => url.searchParams.append(this.param(name), value));
      };
      put('q', [this.search]);
      put('sort', [this.sort]);
      this.fieldNames().forEach((name) => put(name, this.filters.get(name) || []));
      window.history.replaceState(window.history.state, '', url);
    }
  }

  const start = () => {
    document.querySelectorAll('[wdj-list]').forEach((list) => {
      if (!list.wdjFilter) list.wdjFilter = new CmsFilter(list);
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
