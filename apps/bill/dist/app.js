import { parseDecimal, calculate } from './calc.mjs';

const $ = id => document.getElementById(id);
const symbols = { RUB: '₽', EUR: '€', USD: '$' };
let mode = 'equal';
let peopleCount = 4;
let lastCalculation = null;
let copyTimer;
const people = Array.from({ length: 50 }, (_, i) => ({ name: '', share: '1' }));
const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const money = amount => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: amount % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(amount / 100);
const withSymbol = amount => `${money(amount)} ${symbols[$('currency').value]}`;
const personName = i => people[i].name.trim() || `Участник ${i + 1}`;
const peopleText = n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'участник' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'участника' : 'участников'}`;

function error(id, message) {
  const output = $(`${id}-error`);
  output.textContent = message;
  output.hidden = !message;
  $(id)?.setAttribute('aria-invalid', message ? 'true' : 'false');
}

function renderShareFields() {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < peopleCount; i++) {
    const row = document.createElement('div');
    row.className = 'share-row';
    const index = document.createElement('span');
    index.className = 'person-index';
    index.textContent = String(i + 1).padStart(2, '0');
    const name = document.createElement('input');
    name.type = 'text'; name.maxLength = 40; name.value = people[i].name;
    name.placeholder = `Участник ${i + 1}`;
    name.setAttribute('aria-label', `Имя участника ${i + 1}`);
    name.addEventListener('input', () => { people[i].name = name.value; render(); });
    const weight = document.createElement('input');
    weight.type = 'text'; weight.inputMode = 'decimal'; weight.maxLength = 6;
    weight.className = 'share-weight'; weight.value = people[i].share;
    weight.setAttribute('aria-label', `Доля участника ${i + 1}`);
    weight.setAttribute('aria-describedby', 'shares-error');
    weight.addEventListener('input', () => { people[i].share = weight.value; render(); });
    row.append(index, name, weight); fragment.append(row);
  }
  $('shares-fields').replaceChildren(fragment);
}

function render() {
  clearTimeout(copyTimer);
  $('copy-label').textContent = 'Скопировать расчёт';
  $('copy-status').textContent = 'Отправьте друзьям в любой мессенджер';
  const bill = parseDecimal($('bill').value);
  const tip = parseDecimal($('tip').value, 100);
  const countInput = $('people').value.trim();
  const count = /^\d+$/.test(countInput) ? Number(countInput) : 0;
  const validCount = Number.isInteger(count) && count >= 1 && count <= 50;
  error('bill', bill === null ? 'Введите сумму от 0 до 100 000 000, не больше двух знаков после запятой.' : '');
  error('tip', tip === null ? 'Введите чаевые от 0 до 100% (до двух знаков после запятой).' : '');
  error('people', validCount ? '' : 'Укажите от 1 до 50 участников.');
  if (validCount && count !== peopleCount) { peopleCount = count; renderShareFields(); }
  $('minus').disabled = validCount && count <= 1;
  $('plus').disabled = validCount && count >= 50;
  document.querySelectorAll('.tip-preset').forEach(button => {
    const active = tip === Number(button.dataset.tip) * 100;
    button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active));
  });
  $('tip').parentElement.classList.toggle('custom-selected', tip !== null && ![0,500,1000,1500].includes(tip));
  const weights = mode === 'equal' ? Array(peopleCount).fill(100) : people.slice(0, peopleCount).map(person => parseDecimal(person.share, 100));
  const invalidShares = weights.some(weight => weight === null || weight < 1);
  $('shares-error').hidden = !invalidShares;
  $('shares-error').textContent = invalidShares ? 'Каждая доля должна быть от 0,01 до 100.' : '';
  document.querySelectorAll('.share-weight').forEach((input, i) => input.setAttribute('aria-invalid', mode === 'shares' && (weights[i] === null || weights[i] < 1) ? 'true' : 'false'));
  $('bill-symbol').textContent = symbols[$('currency').value];
  $('result-symbol').textContent = symbols[$('currency').value];
  $('result-label').textContent = mode === 'equal' ? 'С КАЖДОГО' : 'ВСЕГО К ОПЛАТЕ';
  if (bill === null || tip === null || !validCount || invalidShares) {
    lastCalculation = null;
    $('copy').disabled = true;
    for (const id of ['per-person','base-total','tip-total','grand-total','tip-money','tip-percent']) $(id).textContent = '—';
    $('result-caption').textContent = 'Проверьте заполненные поля';
    $('participants').replaceChildren(); $('participant-count').textContent = '—';
    $('rounding-note').hidden = true;
    return;
  }
  const result = calculate(bill, tip, weights);
  lastCalculation = { ...result, tipPercent: tip / 100, mode, currency: $('currency').value, names: people.slice(0, peopleCount).map((_, i) => personName(i)) };
  $('copy').disabled = false;
  const min = Math.min(...result.amounts);
  const max = Math.max(...result.amounts);
  $('per-person').textContent = mode === 'equal' ? money(max) : money(result.total);
  const valueLength = $('per-person').textContent.length;
  $('per-person').style.fontSize = valueLength > 12 ? '33px' : valueLength > 9 ? '40px' : '';
  $('result-label').textContent = mode === 'equal' ? min === max ? 'С КАЖДОГО' : 'С КАЖДОГО, ДО' : 'ВСЕГО К ОПЛАТЕ';
  $('result-caption').textContent = `${tip > 0 ? 'Включая чаевые' : 'Без чаевых'} · ${peopleText(peopleCount)}`;
  $('base-total').textContent = withSymbol(result.bill);
  $('tip-total').textContent = withSymbol(result.tips);
  $('tip-money').textContent = withSymbol(result.tips);
  $('grand-total').textContent = withSymbol(result.total);
  $('tip-percent').textContent = `${numberFormat.format(tip / 100)}%`;
  $('participant-count').textContent = peopleCount;
  $('rounding-note').hidden = !result.allocatedRemainder;
  $('rounding-note').textContent = $('currency').value === 'RUB' ? 'Копейки распределены между участниками — итог сходится точно.' : 'Суммы округлены до центов и распределены так, чтобы итог сошёлся точно.';
  const fragment = document.createDocumentFragment();
  result.amounts.forEach((amount, i) => {
    const li = document.createElement('li');
    const info = document.createElement('span'); info.className = 'participant-info';
    const avatar = document.createElement('span'); avatar.className = 'participant-avatar'; avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = people[i].name.trim() ? people[i].name.trim()[0].toUpperCase() : String(i + 1).padStart(2, '0');
    const name = document.createElement('span'); name.className = 'participant-name'; name.textContent = personName(i); name.title = personName(i);
    const total = document.createElement('span'); total.className = 'participant-amount'; total.textContent = withSymbol(amount);
    info.append(avatar, name); li.append(info, total); fragment.append(li);
  });
  $('participants').replaceChildren(fragment);
}

function setMode(next) {
  mode = next;
  for (const value of ['equal','shares']) {
    $(`mode-${value}`).classList.toggle('active', mode === value);
    $(`mode-${value}`).setAttribute('aria-pressed', String(mode === value));
  }
  $('shares-editor').hidden = mode !== 'shares';
  render();
}

for (const id of ['bill', 'tip', 'people']) $(id).addEventListener('input', render);
$('bill').addEventListener('blur', () => { const value = parseDecimal($('bill').value); if(value !== null) $('bill').value = money(value); });
$('currency').addEventListener('change', render);
document.querySelectorAll('.tip-preset').forEach(button => button.addEventListener('click', () => { $('tip').value = button.dataset.tip; render(); }));
for (const [id, delta] of [['minus', -1], ['plus', 1]]) $(id).addEventListener('click', () => { $('people').value = Math.min(50, Math.max(1, peopleCount + delta)); render(); });
$('mode-equal').addEventListener('click', () => setMode('equal'));
$('mode-shares').addEventListener('click', () => setMode('shares'));
$('reset').addEventListener('click', () => {
  $('bill').value = ''; $('tip').value = '0'; $('people').value = '2';
  people.forEach(person => { person.name = ''; person.share = '1'; });
  peopleCount = 2; renderShareFields(); setMode('equal');
  error('bill', ''); $('bill').focus();
});

$('copy').addEventListener('click', async () => {
  if (!lastCalculation) return;
  const result = lastCalculation;
  const format = amount => `${money(amount)} ${symbols[result.currency]}`;
  const text = ['Наш общий счёт', '', `Сумма счёта: ${format(result.bill)}`, `Чаевые (${numberFormat.format(result.tipPercent)}%): ${format(result.tips)}`, `Итого: ${format(result.total)}`, '', ...result.amounts.map((amount, i) => `${result.names[i]}: ${format(amount)}`)].join('\n');
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else {
      const textarea = document.createElement('textarea'); textarea.value = text; textarea.style.cssText = 'position:fixed;left:-9999px'; document.body.append(textarea); textarea.select();
      const success = document.execCommand('copy'); textarea.remove(); if (!success) throw new Error('Clipboard unavailable');
    }
    $('copy-label').textContent = 'Готово, скопировано!';
    $('copy-status').textContent = 'Теперь можно отправить расчёт друзьям';
    copyTimer = setTimeout(() => { $('copy-label').textContent = 'Скопировать расчёт'; $('copy-status').textContent = 'Отправьте друзьям в любой мессенджер'; }, 3500);
  } catch {
    $('copy-status').textContent = 'Не удалось скопировать. Разрешите доступ к буферу обмена.';
  }
});

renderShareFields();
render();
