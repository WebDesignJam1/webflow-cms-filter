# Webflow CMS filter

Search, filters, sorting and "load more" for a Webflow Collection List. Everything is set with custom attributes in the Designer, so the client can restyle the page without touching code.

- No dependencies, 1 file
- Filters are saved in the URL, so a filtered page can be shared or linked from an ad
- UTM tags and other URL parameters stay in place
- Works with buttons, checkboxes, radios and selects
- Several lists on one page

## Install

Add the file to Page settings → Custom code → Before `</body>` tag:

```html
<script src="https://cdn.jsdelivr.net/gh/WebDesignJam1/webflow-cms-filter@main/cms-filter.js" defer></script>
```

For a live site, host your own copy or pin the link to a commit instead of `@main`.

## Attributes

Select an element, open Settings → Custom attributes and add:

| Element | Attribute | Value |
| --- | --- | --- |
| Collection List | `wdj-list` | empty, or a name when the page has several lists |
| Collection List | `wdj-page-size` | items per page, optional |
| Text inside an item | `wdj-field` | field name, for example `category` |
| Button, checkbox, radio or select | `wdj-filter` | the same field name |
| The same button or checkbox | `wdj-value` | value to filter by; leave it empty for "All". Without the attribute the button text is used |
| Search input | `wdj-search` | empty |
| Select | `wdj-sort` | empty; option values look like `price:asc` or `date:desc` |
| Text | `wdj-count` | empty; shows the number of results |
| Any block | `wdj-empty` | empty; shown when nothing is found |
| Button | `wdj-reset` | empty |
| Button | `wdj-more` | empty |

Set `wdj-list` on the Collection List itself, not on the Collection List Wrapper.

With several lists, give each one a name and add `wdj-for` with that name to its controls.

The active button gets the `is-active` class.

## Logic

Several values of one field work as OR (Red or Blue). Different fields work as AND (Red or Blue, and Design).

## Sorting

Numbers can have a currency or a unit: `$1,200`, `1.200,50 €`, `-5 °C`. Dates work as `May 12, 2024`, `12 May 2024`, `5/12/2024` (month first) and `2024-05-12`. Month names need to be in English. Everything else sorts as text.

## Limit

Webflow renders up to 100 items in one Collection List. The script filters the items that are on the page.

## Tests

```bash
npm install
npm test
```

## License

MIT
