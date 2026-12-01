# Empty versus unavailable figure states

These three first-party HTML pages form a fixed, offline gauge-reading mock. A working filter can return no matching rows; a failed read cannot establish how many rows would match. Neither state is a measurement. The unfiltered page has one real zero **within this synthetic example**, so a test that merely forbids the digit zero everywhere is wrong.

| Page | Meaning | Reader's next action |
| --- | --- | --- |
| `empty.html` | Read succeeded; the Evening filter matched no readings. | **Clear the Evening filter** opens the unfiltered readings. |
| `unavailable.html` | Local gauge data could not be read; the match count is unknown. | **Show how to restore local data** reveals instructions without claiming recovery. |
| `all.html` | Read succeeded; Morning has a measured value of 0 mm. | **Filter to Evening** returns to the empty result. |

Save each HTML block under its heading's filename in the same disposable local folder. Copy just the code, ending with one LF; the fixed UTF-8 bytes of each page are pinned independently in the repository checks. No requests, credentials, or external assets are needed. Treat the pages as seeded snapshots, not a real data-loading system.

## empty.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: no matches</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}a{color:#15458b}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="empty">
<figcaption>Evening filter · rainfall (mm)</figcaption>
<p role="status">No readings match the Evening filter.</p>
<a id="next" href="all.html">Clear the Evening filter</a>
</figure>
</main>
</html>
```

## unavailable.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: local data unavailable</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="unavailable">
<figcaption>Evening filter · rainfall (mm)</figcaption>
<p role="alert">Local gauge data could not be read.</p>
<details><summary id="next">Show how to restore local data</summary>
<p id="help">Restore the saved gauge readings file, then reopen the figure.</p>
</details>
</figure>
</main>
</html>
```

## all.html

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Gauge readings: all readings</title>
<style>body{font:18px/1.5 system-ui,sans-serif;color:#222;background:#fff}figure{margin:0}a{color:#15458b}</style>
<main>
<h1>Gauge readings</h1>
<figure data-state="observed">
<figcaption>All readings · rainfall (mm)</figcaption>
<p data-observation="morning">Morning: 0 mm</p>
<a id="next" href="empty.html">Filter to Evening</a>
</figure>
</main>
</html>
```

## Review procedure

1. At a narrow viewport (320 CSS pixels wide), read the caption, state message, and next action. Check that text wraps without clipping or horizontal scrolling. The two Evening views must remain distinguishable without relying on color or an icon.
2. Check that neither Evening view includes an observation, plotted mark, or substitute value. Confirm that only the unfiltered view shows the measured zero. A checked absence of matching rows and a failed source read are not interchangeable.
3. From each Evening view, Tab to the next action and press Enter. Clearing the filter must expose the unfiltered observation. Opening the recovery instructions must keep the unavailable state visible and must not create an observation. Repeat on the exact new bytes after any edit.

A rendered layout and keyboard check for these pages do not test a real data provider, assistive-technology announcements, or general accessibility conformance. Mark those checks as not tested.
