'use strict';

const categories = [
  ['work', 'Работа', '#fcdf0d', '#161614'],
  ['self', 'Личное', '#263bea', '#fff'],
  ['learn', 'Учёба', '#ff7733', '#161614'],
  ['family', 'Семья', '#f5a7e5', '#161614'],
  ['home', 'Дом', '#31dce1', '#161614'],
  ['fun', 'Отдых', '#086745', '#fff'],
  ['move', 'Дорога', '#bd2528', '#fff'],
  ['sport', 'Спорт', '#b2ec52', '#161614']
].map(([id, name, background, color]) => ({ id, name, background, color }));
const categoryById = Object.fromEntries(categories.map(category => [category.id, category]));
const storageKey = '960plus480.v1';
const defaults = { entries: [], wake: '08:00', sleep: '00:00' };
const $ = id => document.getElementById(id);
const format = new Intl.NumberFormat('ru');
const dateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', weekday: 'short' });
const entryForm = $('entry-form');
const settingsForm = $('settings-form');
let state = defaults;
let date = atNoon(new Date());
let tab = 'day';
let period = 'week';
let filter = null;
let editing = null;
let statusTimer;

try {
  state = JSON.parse(localStorage.getItem(storageKey)) ?? defaults;
} catch {
  notice('Не удалось загрузить записи');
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

function notice(message) {
  $('status').textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 3500);
}

function save(nextState) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(nextState));
    state = nextState;
    return true;
  } catch {
    notice('Не удалось сохранить на устройстве');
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
    const sublabel = [entry.activity && category.name, showDate && dateFormat.format(new Date(entry.date + 'T12:00:00')), entry.got && `Получил: ${entry.got}`].filter(Boolean).join(' · ');
    if (sublabel) label.append(node('small', sublabel));
    row.append(swatch, label, node('span', `${format.format(entry.minutes)} мин`, 'number'));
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

  for (const [amount, label] of [[available - used, 'Мин осталось'], [used, 'Мин записано']]) {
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
  caption.append(node('span', `${available} мин день`), node('span', `+${1440 - available} мин сон`));
  const quick = node('div', null, 'quick');
  for (const category of categories) {
    const control = button(category.name, () => openEntry(category.id));
    paint(control, category);
    quick.append(control);
  }

  $('day').replaceChildren(balance, ruler, caption, quick);
  if (entries.length) $('day').append(node('h2', 'Записи'), entriesList(entries));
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
  for (const [id, label] of [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год'], ['all', 'Всё']]) {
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
  display.append(node('small', ' мин'));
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
    tile.append(node('strong', `${Math.round(100 * minutes / total)}%`), node('span', `${category.name} · ${format.format(minutes)} мин`));
    mosaic.append(tile);
  }

  $('summary').replaceChildren(controls, display, mosaic);
  if (filter && groups.some(group => group.category.id === filter)) {
    $('summary').append(entriesList(entries.filter(entry => entry.category === filter), true));
  }
  if (!entries.length) $('summary').append(node('p', 'За этот период записей нет'));
}

function controlsFocus(label) {
  Array.from($('summary').querySelectorAll('.periods button'))
    .find(control => control.textContent === label)?.focus();
}

function render() {
  const current = dayKey(date) === dayKey(new Date());
  $('today').textContent = current ? `Сегодня · ${dateFormat.format(date)}` : dateFormat.format(date);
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
  $('entry-title').textContent = entry ? 'Изменить запись' : 'Новая запись';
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
  notice('Запись сохранена');
});

$('remove').addEventListener('click', () => {
  if (!editing || !confirm('Удалить эту запись?')) return;
  if (!save({ ...state, entries: state.entries.filter(entry => entry.id !== editing.id) })) return;
  $('entry').close();
  render();
  notice('Запись удалена');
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
    settingsForm.elements.sleep.setCustomValidity('Укажите разное время подъёма и отбоя');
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
render();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error);
