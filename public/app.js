import { format, parse, startOfDay } from './datetime.js';

const ZONE_SHORTCUTS = {
  America: {
    PST: 'Los_Angeles', MST: 'Denver', CST: 'Chicago', EST: 'New_York', AST: 'Halifax', NST: 'St_Johns',
  },
  Europe: { WET: 'London', CET: 'Paris', EET: 'Helsinki', BST: 'Dublin', MSK: 'Moscow' },
  Asia: {
    IST: 'Kolkata', CST: 'Shanghai', JST: 'Tokyo', KST: 'Seoul', PKT: 'Karachi', ICT: 'Bangkok',
  },
  Australia: { AWST: 'Perth', ACST: 'Darwin', AEST: 'Sydney', LHST: 'Lord_Howe' },
  Pacific: { NZST: 'Auckland', HST: 'Honolulu', SST: 'Pago_Pago', CHST: 'Guam' },
  Africa: { WAT: 'Lagos', CAT: 'Harare', EAT: 'Nairobi', SAST: 'Johannesburg' },
};

const joinZone = (region, city) => (city ? `${region}/${city}` : region);

// Splits at the first slash only: America/Argentina/Salta is region America, city Argentina/Salta.
function splitZone(zone) {
  const [region, ...city] = zone.split('/');
  return [region, city.join('/')];
}

function groupZones() {
  const regions = new Map([['UTC', new Set()]]);
  for (const zone of Intl.supportedValuesOf('timeZone')) {
    const [region, city] = splitZone(zone);
    if (!regions.has(region)) regions.set(region, new Set());
    if (city) regions.get(region).add(city);
  }
  return regions;
}

// Native selects cannot show a value that has no option, and browsers list some zones only
// under an older alias (Asia/Calcutta, not Asia/Kolkata), so a missing value is added.
function fillSelect(select, values, selected) {
  const all = new Set(values);
  if (selected) all.add(selected);
  select.replaceChildren(...[...all].map((value) => new Option(value, value)));
  select.value = selected;
}

function isValidZone(zone) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function savedZone() {
  try {
    const region = JSON.parse(localStorage.getItem('selectedRegion'));
    const city = JSON.parse(localStorage.getItem('selectedCity'));
    const zone = joinZone(region.value, city?.value);
    return isValidZone(zone) ? zone : null;
  } catch {
    return null;
  }
}

function saveChoice(key, value) {
  if (value) localStorage.setItem(key, JSON.stringify({ value, label: value }));
  else localStorage.removeItem(key);
}

class UnixtimeConverter extends HTMLElement {
  #regions = groupZones();

  connectedCallback() {
    const field = (name) => this.querySelector(`[name="${name}"]`);
    this.region = field('region');
    this.city = field('city');
    this.textFormat = field('text-format');
    this.unixtime = field('unixtime');
    this.textTime = field('text-time');
    this.zoneShortcuts = this.querySelector('[data-zone-shortcuts]');

    this.region.addEventListener('change', () => {
      const [firstCity = ''] = this.#regions.get(this.region.value) ?? [];
      this.setZone(joinZone(this.region.value, firstCity));
    });
    this.city.addEventListener('change', () => {
      this.setZone(joinZone(this.region.value, this.city.value));
    });
    this.textFormat.addEventListener('input', () => this.setTextFormat(this.textFormat.value));
    this.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (button) this.handleButton(button.dataset);
    });

    this.setZone(savedZone() ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
    this.textFormat.value = localStorage.getItem('textFormat') || this.textFormat.value;
    this.setUnixtime(Math.floor(Date.now() / 1000));
    this.convertToText();
  }

  get zone() {
    return joinZone(this.region.value, this.city.value);
  }

  setZone(zone) {
    const [region, city] = splitZone(zone);
    fillSelect(this.region, this.#regions.keys(), region);
    fillSelect(this.city, this.#regions.get(region) ?? [], city);
    this.city.disabled = !city;

    const shortcuts = Object.entries(ZONE_SHORTCUTS[region] ?? {})
      .map(([label, shortcutCity]) => [label, joinZone(region, shortcutCity)]);
    this.zoneShortcuts.replaceChildren(...[['UTC', 'UTC'], ...shortcuts].map(([label, target]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shortcut';
      button.dataset.zone = target;
      button.textContent = label;
      return button;
    }));

    saveChoice('selectedRegion', region);
    saveChoice('selectedCity', city);
  }

  setTextFormat(value) {
    this.textFormat.value = value;
    localStorage.setItem('textFormat', value);
  }

  setUnixtime(unix) {
    this.unixtime.value = Number.isNaN(unix) ? 'Invalid Date' : unix;
  }

  convertToText() {
    this.textTime.value = format(this.unixtime.value, this.textFormat.value, this.zone);
  }

  handleButton({ zone, format: textFormat, action }) {
    const now = Math.floor(Date.now() / 1000);
    if (zone) this.setZone(zone);
    else if (textFormat) this.setTextFormat(textFormat);
    else if (action === 'now') this.setUnixtime(now);
    else if (action === 'midnight') this.setUnixtime(startOfDay(now, this.zone));
    else if (action === 'to-text') this.convertToText();
    else if (action === 'to-unixtime') {
      this.setUnixtime(parse(this.textTime.value, this.textFormat.value, this.zone));
    }
  }
}

customElements.define('unixtime-converter', UnixtimeConverter);
