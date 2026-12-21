'use strict';

const categories = [
  ['work', 'Work', '#fcdf0d', '#161614'],
  ['self', 'Personal', '#263bea', '#fff'],
  ['learn', 'Learning', '#ff7733', '#161614'],
  ['family', 'Family', '#f5a7e5', '#161614'],
  ['home', 'Home', '#31dce1', '#161614'],
  ['fun', 'Leisure', '#086745', '#fff'],
  ['move', 'Travel', '#bd2528', '#fff'],
  ['sport', 'Fitness', '#b2ec52', '#161614']
].map(([id, name, background, color]) => ({ id, name, background, color }));
const categoryById = Object.fromEntries(categories.map(category => [category.id, category]));
const storageKey = '960plus480.v1';
const demoKey = '960plus480.demo.v1';
const modeKey = '960plus480.mode';
const defaults = { entries: [], wake: '08:00', sleep: '00:00' };
const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('en-GB');
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', weekday: 'short' });
const entryForm = $('entry-form');
const settingsForm = $('settings-form');
let personal = defaults;
let demo = null;
let demoMode = false;
let state = defaults;
let date = atNoon(new Date());
let tab = 'day';
let period = 'week';
let filter = null;
let editing = null;
let statusTimer;

try {
  personal = JSON.parse(localStorage.getItem(storageKey)) ?? defaults;
  demo = JSON.parse(localStorage.getItem(demoKey));
  const mode = localStorage.getItem(modeKey);
  demoMode = mode === 'demo' || (mode === null && personal.entries.length === 0);
} catch {
  notice('Could not load entries');
}

function atNoon(value) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 12);
}

function dayKey(value) {
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${value.getFullYear()}-${month}-${day}`;
}

function moveDate(value, amount) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate() + amount, 12);
}

function sampleDiary(anchor) {
  const weekday = [
    ['move', 'Train into town', 40],
    ['work', 'Sketching new ideas', 125, 'Focus', 'Three directions to explore'],
    ['work', 'Studio work', 155],
    ['learn', 'Reading about colour', 45],
    ['family', 'Dinner together', 80, '', 'Time to catch up'],
    ['sport', 'Evening walk', 55, 'Energy', 'A clear head'],
    ['fun', 'Film', 95]
  ];
  const weekend = [
    ['home', 'Weekly groceries', 55],
    ['family', 'Lunch together', 100],
    ['sport', 'Walk in the park', 75],
    ['self', 'Coffee and a notebook', 45],
    ['learn', 'Reading', 65],
    ['fun', 'Music and a film', 120]
  ];
  const entries = [];

  for (let offset = -34; offset <= 0; offset++) {
    const day = moveDate(anchor, offset);
    const key = dayKey(day);
    const weekendDay = offset !== 0 && [0, 6].includes(day.getDay());
    const template = weekendDay ? weekend : weekday;
    template.forEach(([category, activity, minutes, spent = '', got = ''], index) => {
      const variation = ((index * 3 - offset * 2) % 7 - 3) * 5;
      entries.push({ id: `sample-${key}-${index}`, date: key, category, activity, minutes: minutes + variation, spent, got });
    });
  }

  return { ...defaults, entries };
}

function useDiary() {
  if (demoMode && !demo) demo = sampleDiary(date);
  state = demoMode ? demo : personal;
  $('demo').textContent = demoMode ? 'Exit demo' : 'Try demo';
}

function notice(message) {
  $('status').textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 3500);
}

function save(nextState) {
  try {
    localStorage.setItem(demoMode ? demoKey : storageKey, JSON.stringify(nextState));
    if (demoMode) demo = nextState;
    else personal = nextState;
    state = nextState;
    return true;
  } catch {
    notice('Could not save to this device');
    return false;
  }
}

function node(tag, content, className) {
  const element = document.createElement(tag);
  if (content != null) element.textContent = content;
  if (className) element.className = className;
  return element;
}

function button(content, action) {
  const element = node('button', content);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

function paint(element, category) {
  element.style.background = category.background;
  element.style.color = category.color;
}

function minutesAt(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function budget() {
  return (minutesAt(state.sleep) - minutesAt(state.wake) + 1440) % 1440;
}

function sum(entries) {
  return entries.reduce((total, entry) => total + entry.minutes, 0);
}

function entriesList(entries, showDate = false) {
  const list = node('ul', null, 'entries');
  for (const entry of [...entries].reverse()) {
    const category = categoryById[entry.category];
    const row = button(null, () => openEntry(entry.category, entry));
    const swatch = node('span', null, 'swatch');
    paint(swatch, category);
    const label = node('span', entry.activity || category.name);
    const sublabel = [entry.activity && category.name, showDate && dateFormat.format(new Date(entry.date + 'T12:00:00')), entry.got && `Gained: ${entry.got}`].filter(Boolean).join(' · ');
    if (sublabel) label.append(node('small', sublabel));
    row.append(swatch, label, node('span', `${format.format(entry.minutes)} min`, 'number'));
    const item = node('li');
    item.append(row);
    list.append(item);
  }
  return list;
}

function renderDay() {
  const entries = state.entries.filter(entry => entry.date === dayKey(date));
  const used = sum(entries);
  const available = budget();
  const balance = node('div', null, 'balance');

  for (const [amount, label] of [[available - used, 'Min left'], [used, 'Min logged']]) {
    const counter = node('div');
    counter.append(node('strong', format.format(amount)), node('small', label));
    balance.append(counter);
  }

  const ruler = node('div', null, 'ruler');
  ruler.setAttribute('aria-hidden', 'true');
  for (const category of categories) {
    const amount = sum(entries.filter(entry => entry.category === category.id));
    if (!amount) continue;
    const segment = node('i');
    paint(segment, category);
    segment.style.flexBasis = `${100 * amount / Math.max(available, used)}%`;
    ruler.append(segment);
  }

  const caption = node('div', null, 'ruler-caption');
  caption.append(node('span', `${available} min awake`), node('span', `+${1440 - available} min sleep`));
  const quick = node('div', null, 'quick');
  for (const category of categories) {
    const control = button(category.name, () => openEntry(category.id));
    paint(control, category);
    quick.append(control);
  }

  $('day').replaceChildren(balance, ruler, caption, quick);
  if (entries.length) $('day').append(node('h2', 'Entries'), entriesList(entries));
}

function periodEntries() {
  if (period === 'all') return state.entries;
  const year = date.getFullYear();
  const month = date.getMonth();
  let start = date;
  let end = moveDate(date, 1);

  if (period === 'week') {
    start = moveDate(date, -((date.getDay() + 6) % 7));
    end = moveDate(start, 7);
  }
  if (period === 'month') {
    start = new Date(year, month, 1, 12);
    end = new Date(year, month + 1, 1, 12);
  }
  if (period === 'year') {
    start = new Date(year, 0, 1, 12);
    end = new Date(year + 1, 0, 1, 12);
  }
  return state.entries.filter(entry => entry.date >= dayKey(start) && entry.date < dayKey(end));
}

function renderSummary() {
  const controls = node('div', null, 'periods');
  for (const [id, label] of [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['all', 'All']]) {
    const control = button(label, () => {
      period = id;
      filter = null;
      renderSummary();
      controlsFocus(label);
    });
    control.setAttribute('aria-pressed', String(period === id));
    controls.append(control);
  }

  const entries = periodEntries();
  const total = sum(entries);
  const display = node('div', format.format(total), 'total');
  display.append(node('small', ' min'));
  const mosaic = node('div', null, 'mosaic');
  const groups = categories.map(category => ({
    category,
    minutes: sum(entries.filter(entry => entry.category === category.id))
  })).filter(group => group.minutes).sort((a, b) => b.minutes - a.minutes);

  for (const { category, minutes } of groups) {
    const tile = button(null, () => {
      filter = filter === category.id ? null : category.id;
      renderSummary();
      $('summary').querySelector(`[data-category="${category.id}"]`).focus();
    });
    tile.dataset.category = category.id;
    tile.setAttribute('aria-pressed', String(filter === category.id));
    paint(tile, category);
    tile.style.setProperty('--weight', String(minutes));
    tile.append(node('strong', `${Math.round(100 * minutes / total)}%`), node('span', `${category.name} · ${format.format(minutes)} min`));
    mosaic.append(tile);
  }

  $('summary').replaceChildren(controls, display, mosaic);
  if (filter && groups.some(group => group.category.id === filter)) {
    $('summary').append(entriesList(entries.filter(entry => entry.category === filter), true));
  }
  if (!entries.length) $('summary').append(node('p', 'No entries for this period'));
}

function controlsFocus(label) {
  Array.from($('summary').querySelectorAll('.periods button'))
    .find(control => control.textContent === label)?.focus();
}

function render() {
  const current = dayKey(date) === dayKey(new Date());
  $('today').textContent = current ? `Today · ${dateFormat.format(date)}` : dateFormat.format(date);
  $('next').disabled = current;
  $('day').hidden = tab !== 'day';
  $('summary').hidden = tab !== 'summary';
  $('tab-day').setAttribute('aria-pressed', String(tab === 'day'));
  $('tab-summary').setAttribute('aria-pressed', String(tab === 'summary'));
  if (tab === 'day') renderDay();
  else renderSummary();
}

function openEntry(category = categories[0].id, entry = null) {
  editing = entry;
  entryForm.reset();
  $('entry-title').textContent = entry ? 'Edit entry' : 'New entry';
  entryForm.elements.category.value = category;
  for (const name of ['minutes', 'activity', 'spent', 'got']) {
    entryForm.elements[name].value = entry?.[name] ?? '';
  }
  $('value').open = Boolean(entry?.spent || entry?.got);
  $('remove').hidden = !entry;
  $('entry').showModal();
}

for (const category of categories) {
  entryForm.elements.category.add(new Option(category.name, category.id));
}

entryForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(entryForm);
  const text = name => String(fields.get(name)).trim();
  const entry = {
    id: editing?.id ?? crypto.randomUUID(),
    date: editing?.date ?? dayKey(date),
    minutes: Number(fields.get('minutes')),
    category: text('category'),
    activity: text('activity'),
    spent: text('spent'),
    got: text('got')
  };
  const entries = editing ? state.entries.map(item => item.id === entry.id ? entry : item) : [...state.entries, entry];
  if (!save({ ...state, entries })) return;
  $('entry').close();
  render();
  notice('Entry saved');
});

$('remove').addEventListener('click', () => {
  if (!editing || !confirm('Delete this entry?')) return;
  if (!save({ ...state, entries: state.entries.filter(entry => entry.id !== editing.id) })) return;
  $('entry').close();
  render();
  notice('Entry deleted');
});

$('settings').addEventListener('click', () => {
  settingsForm.elements.wake.value = state.wake;
  settingsForm.elements.sleep.value = state.sleep;
  $('preferences').showModal();
});

settingsForm.addEventListener('input', () => settingsForm.elements.sleep.setCustomValidity(''));
settingsForm.addEventListener('submit', event => {
  event.preventDefault();
  const { wake, sleep } = Object.fromEntries(new FormData(settingsForm));
  if (wake === sleep) {
    settingsForm.elements.sleep.setCustomValidity('Choose different wake-up and bedtime hours');
    settingsForm.reportValidity();
    return;
  }
  if (!save({ ...state, wake, sleep })) return;
  $('preferences').close();
  render();
});

for (const control of document.querySelectorAll('[data-close]')) {
  control.addEventListener('click', () => control.closest('dialog').close());
}

$('previous').addEventListener('click', () => { date = moveDate(date, -1); render(); });
$('next').addEventListener('click', () => { date = moveDate(date, 1); render(); });
$('today').addEventListener('click', () => { date = atNoon(new Date()); render(); });
$('tab-day').addEventListener('click', () => { tab = 'day'; render(); });
$('tab-summary').addEventListener('click', () => { tab = 'summary'; render(); });
$('add').addEventListener('click', () => openEntry());
$('demo').addEventListener('click', () => {
  const nextMode = !demoMode;
  try {
    localStorage.setItem(modeKey, nextMode ? 'demo' : 'personal');
  } catch {
    notice('Could not save your view preference');
    return;
  }
  demoMode = nextMode;
  date = atNoon(new Date());
  filter = null;
  useDiary();
  render();
});
useDiary();
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
