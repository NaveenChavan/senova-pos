export const tableOrderPage = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Order at your table</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #f7f5ee; color: #22251d; font: 1rem system-ui, sans-serif; }
    main { max-width: 46rem; padding: 2rem 1rem; margin: auto; }
    h1 { font-size: clamp(2rem, 7vw, 3.25rem); margin: 0; letter-spacing: -.05em; }
    h2 { margin: 1.8rem 0 .6rem; }
    p { margin: .35rem 0; }
    .muted { color: #53594c; }
    article { display: flex; justify-content: space-between; align-items: center; gap: 1rem;
      border-top: 1px solid #d7d8cd; padding: .85rem 0; }
    article p { overflow-wrap: anywhere; }
    label { display: grid; gap: .2rem; font-size: .85rem; }
    input { width: 4.5rem; padding: .55rem; min-height: 2.75rem; border: 1px solid #73796a;
      border-radius: .45rem; font: 1rem system-ui, sans-serif; }
    footer { position: sticky; bottom: 0; padding: 1rem 0; margin-top: 1rem;
      border-top: 1px solid #d7d8cd; background: #f7f5ee; }
    button { width: 100%; min-height: 3rem; background: #244638; color: white; border: 0;
      border-radius: .55rem; padding: .65rem; margin-top: .5rem; font: inherit; font-weight: 700; }
    button:disabled { opacity: .55; }
    #feedback { scroll-margin: 1rem; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>Order at your table</h1>
      <p id="table" class="muted"></p>
    </header>
    <p id="loading" role="status">Loading the menu…</p>
    <form hidden>
      <div id="menu"></div>
      <footer>
        <p id="summary"></p>
        <p class="muted">Pay with staff. Your check includes applicable taxes and charges.
          Ask staff about other menu items, modifications, or allergies.</p>
        <p id="feedback" role="status" tabindex="-1"></p>
        <button type="submit" disabled>Place order</button>
      </footer>
    </form>
  </main>
  <script>
    'use strict';
    const base = location.pathname.endsWith('/') ? location.pathname.slice(0, -1) : location.pathname;
    const form = document.querySelector('form');
    const menu = document.querySelector('#menu');
    const button = form.querySelector('button');
    const summary = document.querySelector('#summary');
    const feedback = document.querySelector('#feedback');
    const loading = document.querySelector('#loading');
    const selections = [];
    let currency;
    let lastRequest;

    function element(tag, value) {
      const node = document.createElement(tag);
      node.textContent = value;
      return node;
    }

    function updateSummary() {
      const count = selections.reduce((sum, row) => sum + Number(row.input.value), 0);
      const subtotal = selections.reduce((sum, row) => sum + Number(row.input.value) * row.item.price, 0);
      summary.textContent = count ? 'Menu subtotal · ' + currency.format(subtotal) : 'Choose items from the menu.';
      button.disabled = !count || count > 20 || !form.checkValidity();
    }

    async function fetchJson(url, options) {
      const response = await fetch(url, options);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Please try again in a moment.');
      return body;
    }

    async function load() {
      try {
        const data = await fetchJson(base + '/menu');
        currency = new Intl.NumberFormat(undefined, { style: 'currency', currency: data.currency });
        document.querySelector('#table').textContent = 'Table ' + data.table;
        if (!data.menu.length) {
          loading.textContent = 'There are no items available online. Please order with staff.';
          return;
        }
        let category;
        for (const item of data.menu) {
          if (category !== item.category) {
            category = item.category;
            menu.append(element('h2', category || 'Menu'));
          }
          const title = item.variant_name ? item.name + ' · ' + item.variant_name : item.name;
          const row = document.createElement('article');
          const details = document.createElement('div');
          details.append(element('strong', title));
          if (item.description) details.append(element('p', item.description));
          details.append(element('p', currency.format(item.price)));
          const label = element('label', 'Quantity');
          const input = document.createElement('input');
          Object.assign(input, { type: 'number', min: 0, max: 20, step: 1, value: 0 });
          input.setAttribute('aria-label', 'Quantity for ' + title);
          input.addEventListener('input', updateSummary);
          label.append(input);
          row.append(details, label);
          menu.append(row);
          const { product_id, variant_id } = item;
          selections.push({ input, item, product_id, variant_id });
        }
        updateSummary();
        loading.hidden = true;
        form.hidden = false;
      } catch (error) {
        loading.textContent = error.message + ' Please ask a staff member.';
      }
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      const items = selections.filter(({ input }) => Number(input.value) > 0)
        .map(({ product_id, variant_id, input }) => ({ product_id, variant_id, quantity: Number(input.value) }));
      const body = JSON.stringify({ items });
      if (lastRequest?.body !== body) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
        lastRequest = { id, body };
      }
      button.disabled = true;
      feedback.textContent = 'Sending your order…';
      for (const { input } of selections) input.disabled = true;
      try {
        const receipt = await fetchJson(base + '/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': lastRequest.id },
          body,
        });
        lastRequest = undefined;
        for (const { input } of selections) input.value = 0;
        feedback.textContent = 'Order ' + receipt.order_number + ' sent to the kitchen.';
      } catch (error) {
        feedback.textContent = error.message;
      } finally {
        for (const { input } of selections) input.disabled = false;
        updateSummary();
        feedback.focus();
      }
    });

    load();
  </script>
</body>
</html>`;
