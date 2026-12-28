# Unixtime

Datetime formatting web utility

A static site with no dependencies and no build step. Netlify serves the `public/` folder as is.

- `public/app.js` defines the `<unixtime-converter>` element that runs the page.
- `public/datetime.js` formats and parses times. The browser's `Intl` API supplies the time zone data.
- `netlify.toml` sets the publish folder and the security headers.

## Run locally

ES modules need a web server. Any static server works, for example:

```
python3 -m http.server -d public
```

## Test

Needs Node 22 or later, and no install.

```
node --test
```

## Attribution

[Clock Three SVG Vector](https://www.svgrepo.com/svg/532122/clock-three)
