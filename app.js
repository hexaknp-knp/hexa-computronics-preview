// ==========================================
// SHIPPING SETTINGS (Yahan se kabhi bhi change karein)
// ==========================================
const SHIPPING_CONFIG = {
  FREE_SHIPPING_THRESHOLD: 5000, // ₹5,000 ya usse upar ki shopping par FREE shipping (band karna ho toh 0 karein)
  DEFAULT_PRODUCT_SHIPPING: 150,  // Agar kisi product me admin se shipping 0 chhodi ho (aur Free tick na ho)
  ZONE_UP_EXTRA: 0,              // UP / Kanpur (PIN 20-28) extra distance charge
  ZONE_NATIONAL_EXTRA: 40,       // Rest of India extra distance charge
  ZONE_REMOTE_EXTRA: 80          // J&K, North-East, Islands (PIN 18,19,74,78,79) extra charge
};

const CACHE_KEY = 'hexa_products_cache_v1';
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const PRODUCTS_PER_PAGE = 8;     // Ek baar mein 8 products dikhenge ("Load More" se agle 8 khulenge)

let products = [
  {id:1,name:'Lenovo IdeaPad Slim 3',cat:'Laptops',price:42999,shipping:0,freeShipping:true,spec:'Core i5 · 16GB RAM · 512GB SSD',tag:'Popular',img:'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=700&q=80'},
  {id:2,name:'HP ProBook Business Laptop',cat:'Laptops',price:58999,shipping:0,freeShipping:true,spec:'Core i5 · 16GB RAM · 512GB SSD',tag:'Business pick',img:'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=700&q=80'},
  {id:3,name:'Custom Gaming Desktop',cat:'Desktops & Gaming',price:74999,shipping:250,freeShipping:false,spec:'Ryzen 5 · 16GB RAM · Gaming build',tag:'Performance',img:'https://images.unsplash.com/photo-1587831990711-23ca6441447b?auto=format&fit=crop&w=700&q=80'},
  {id:4,name:'24-inch Full HD Monitor',cat:'Monitors',price:8999,shipping:150,freeShipping:false,spec:'IPS · 100Hz · HDMI',tag:'Everyday essential',img:'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=700&q=80'},
  {id:5,name:'Dual Band Wi-Fi Router',cat:'Networking',price:2499,shipping:80,freeShipping:false,spec:'Dual band · Gigabit ports',tag:'Connectivity',img:'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=700&q=80'},
  {id:6,name:'4-Channel CCTV Kit',cat:'CCTV & Security',price:12499,shipping:180,freeShipping:false,spec:'4 cameras · DVR bundle',tag:'Security',img:'cctv-security.svg'},
  {id:7,name:'Refurbished Business Laptop',cat:'Refurbished',price:18999,shipping:0,freeShipping:true,spec:'Core i5 · 8GB RAM · SSD',tag:'Value choice',img:'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=700&q=80'},
  {id:8,name:'Wireless Keyboard & Mouse',cat:'Accessories',price:499,shipping:60,freeShipping:false,spec:'Wireless combo · USB receiver',tag:'Essential',img:'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=700&q=80'},
  {id:9,name:'Office Desktop Computer',cat:'Desktops & Gaming',price:28999,shipping:200,freeShipping:false,spec:'Core i3 · 8GB RAM · 512GB SSD',tag:'Office ready',img:'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=700&q=80'},
  {id:10,name:'Gigabit Network Switch',cat:'Networking',price:1899,shipping:80,freeShipping:false,spec:'8-port · Gigabit Ethernet',tag:'Network essential',img:'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=700&q=80'},
  {id:11,name:'USB-C Multiport Hub',cat:'Accessories',price:1799,shipping:60,freeShipping:false,spec:'HDMI · USB 3.0 · PD',tag:'On the go',img:'https://images.unsplash.com/photo-1625842268584-8f3296236761?auto=format&fit=crop&w=700&q=80'},
  {id:12,name:'Refurbished Desktop PC',cat:'Refurbished',price:13999,shipping:200,freeShipping:false,spec:'Core i5 · 8GB RAM · SSD',tag:'Value choice',img:'https://images.unsplash.com/photo-1587202372775-e229f172b9d7?auto=format&fit=crop&w=700&q=80'}
];

let activeCategory = 'All', cart = {}, visibleCount = PRODUCTS_PER_PAGE;
const $ = s => document.querySelector(s);
const money = n => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

// Reusable Singleton Supabase Client
let _sbClient = null;
function getSupabase() {
  if (_sbClient) return _sbClient;
  const key = window.HEXA_SUPABASE_ANON_KEY;
  if (!window.supabase || !window.HEXA_SUPABASE_URL || !key || key.includes('PASTE_')) return null;
  _sbClient = window.supabase.createClient(window.HEXA_SUPABASE_URL, key);
  return _sbClient;
}

// Debounce helper for smooth search
function debounce(fn, delay = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// Update Category Filter Buttons with Live Product Count
function updateCategoryCounts() {
  const filterButtons = document.querySelectorAll('#filterRow .filter');
  if (!filterButtons.length) return;
  filterButtons.forEach(btn => {
    if (!btn.dataset.label) {
      btn.dataset.label = btn.textContent.trim();
    }
    const cat = btn.dataset.filter;
    const count = cat === 'All'
      ? products.length
      : products.filter(p => p.cat === cat).length;
    btn.textContent = `${btn.dataset.label} (${count})`;
  });
}

// SMART SHIPPING CALCULATOR (Weight/Item + Distance PIN + Free Threshold)
function calculateCartTotals() {
  const rows = Object.entries(cart).filter(([id]) => products.some(p => String(p.id) === String(id)));
  if (!rows.length) {
    return { rows, count: 0, subtotal: 0, baseShipping: 0, zoneCharge: 0, totalShipping: 0, grandTotal: 0, isFree: false, freeReason: '', zoneLabel: '', remainingForFree: SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD };
  }

  let count = 0, subtotal = 0, baseShipping = 0, allFreeItems = true;
  rows.forEach(([id, q]) => {
    const p = products.find(x => String(x.id) === String(id));
    if (!p) return;
    count += q;
    subtotal += Number(p.price || 0) * q;
    if (p.freeShipping) {
      baseShipping += 0;
    } else {
      allFreeItems = false;
      const itemShip = Number(p.shipping) > 0 ? Number(p.shipping) : SHIPPING_CONFIG.DEFAULT_PRODUCT_SHIPPING;
      baseShipping += itemShip * q;
    }
  });

  const pinEl = $('#cPin');
  const pinRaw = (pinEl ? pinEl.value : '').replace(/\D/g, '');
  let zoneCharge = 0;
  let zoneLabel = 'Standard rate (enter 6-digit PIN for distance rate)';
  if (pinRaw.length === 6) {
    const p2 = Number(pinRaw.slice(0, 2));
    if (p2 >= 20 && p2 <= 28) {
      zoneCharge = SHIPPING_CONFIG.ZONE_UP_EXTRA;
      zoneLabel = 'UP / Local Delivery Zone';
    } else if ([18, 19, 74, 78, 79].includes(p2)) {
      zoneCharge = SHIPPING_CONFIG.ZONE_REMOTE_EXTRA;
      zoneLabel = 'Remote / NE / J&K Zone (+₹' + SHIPPING_CONFIG.ZONE_REMOTE_EXTRA + ')';
    } else {
      zoneCharge = SHIPPING_CONFIG.ZONE_NATIONAL_EXTRA;
      zoneLabel = 'All-India Delivery Zone (+₹' + SHIPPING_CONFIG.ZONE_NATIONAL_EXTRA + ')';
    }
  }

  let isFree = false;
  let freeReason = '';
  if (allFreeItems) {
    isFree = true;
    freeReason = 'Free Shipping on selected item(s)';
  } else if (SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD > 0 && subtotal >= SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD) {
    isFree = true;
    freeReason = 'FREE Delivery unlocked (Order ' + money(SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD) + '+)';
  }

  const totalShipping = isFree ? 0 : (baseShipping + zoneCharge);
  const grandTotal = Math.round(subtotal + totalShipping);
  const remainingForFree = SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD > 0
    ? Math.max(0, SHIPPING_CONFIG.FREE_SHIPPING_THRESHOLD - subtotal)
    : 0;

  return { rows, count, subtotal, baseShipping, zoneCharge, totalShipping, grandTotal, isFree, freeReason, zoneLabel, remainingForFree };
}

function renderProducts() {
  updateCategoryCounts();
  if (window.refreshWaWidget) window.refreshWaWidget();

  const query = ($('#productSearch')?.value || '').trim().toLowerCase();
  let list = products.filter(p =>
    (activeCategory === 'All' || p.cat === activeCategory) &&
    (`${p.name} ${p.cat} ${p.spec}`).toLowerCase().includes(query)
  );
  const sort = $('#sortProducts')?.value || 'featured';
  if (sort === 'low') list.sort((a, b) => a.price - b.price);
  if (sort === 'high') list.sort((a, b) => b.price - a.price);

  const visibleList = list.slice(0, visibleCount);
  const grid = $('#productGrid');
  if (!grid) return;

  grid.innerHTML = visibleList.map(p => {
    const shipBadge = p.freeShipping
      ? '<span style="display:inline-block;margin-top:4px;font-size:11px;font-weight:700;color:#15803d;background:#dcfce7;padding:2px 8px;border-radius:999px;">Free Shipping</span>'
      : '';
    return `<article class="product-card" onclick="openProductModal('${p.id}')" style="cursor:pointer;">
      <div class="product-image">
        <img loading="lazy" decoding="async" src="${p.img}" alt="${p.name}" onerror="this.onerror=null;this.src='technology-placeholder.svg';this.alt='Technology product placeholder'">
        <span class="product-tag">${p.tag}</span>
      </div>
      <div class="product-info">
        <span class="product-category">${p.cat}</span>
        <h3>${p.name}</h3>
        <p class="product-spec">${p.spec}</p>
        ${shipBadge}
        <div class="product-bottom">
          <b class="product-price">${money(p.price)}</b>
          <button class="add-button text-btn" aria-label="View details">View Details</button>
        </div>
      </div>
    </article>`;
  }).join('') || '<p class="no-results">No matching products. Try another search or category.</p>';

  // Dynamic "Load More Products" button right below #productGrid
  let loadMoreWrap = document.getElementById('loadMoreWrap');
  if (!loadMoreWrap) {
    loadMoreWrap = document.createElement('div');
    loadMoreWrap.id = 'loadMoreWrap';
    loadMoreWrap.style.cssText = 'text-align:center; margin: 26px 0 8px;';
    grid.insertAdjacentElement('afterend', loadMoreWrap);
  }

  if (list.length > visibleCount) {
    const remaining = list.length - visibleCount;
    const nextBatch = Math.min(PRODUCTS_PER_PAGE, remaining);
    loadMoreWrap.innerHTML = `
      <button type="button" id="loadMoreBtn" class="button primary" style="padding: 12px 26px; font-size: 14px; border-radius: 999px; box-shadow: 0 6px 18px rgba(15, 23, 42, 0.16); cursor: pointer;">
        Load More Products (+${nextBatch}) <span style="opacity:0.85; font-weight:500; margin-left:4px;">· Showing ${visibleList.length} of ${list.length}</span> ↓
      </button>
    `;
    document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
      visibleCount += PRODUCTS_PER_PAGE;
      renderProducts();
    });
  } else if (list.length > PRODUCTS_PER_PAGE) {
    loadMoreWrap.innerHTML = `<small style="color:#64748b; font-weight:600;">Showing all ${list.length} products</small>`;
  } else {
    loadMoreWrap.innerHTML = '';
  }
}

function setCategory(cat) {
  activeCategory = cat;
  visibleCount = PRODUCTS_PER_PAGE;
  document.querySelectorAll('.filter').forEach(b => b.classList.toggle('active', b.dataset.filter === cat));
  renderProducts();
}
window.setCategory = setCategory;

function addToCart(id) { cart[id] = (cart[id] || 0) + 1; renderCart(); showToast('Added to your bag'); }
function changeQty(id, delta) { cart[id] = (cart[id] || 0) + delta; if (cart[id] <= 0) delete cart[id]; renderCart(); }
window.changeQty = changeQty;

function renderCart() {
  const calc = calculateCartTotals();
  $('#cartCount').textContent = calc.count;
  $('#drawerCount').textContent = `(${calc.count})`;
  $('#cartSubtotal').textContent = money(calc.grandTotal);

  if (!calc.rows.length) {
    $('#cartItems').innerHTML = '<p class="empty-cart">Your bag is waiting for something great.</p>';
    return;
  }

  const itemsHtml = calc.rows.map(([id, q]) => {
    const p = products.find(x => String(x.id) === String(id));
    const shipTag = p.freeShipping
      ? '<span style="color:#15803d;font-weight:600;"> · Free Ship</span>'
      : `<span style="color:#64748b;"> · Ship ${money(Number(p.shipping) > 0 ? p.shipping : SHIPPING_CONFIG.DEFAULT_PRODUCT_SHIPPING)}/unit</span>`;
    return `<div class="cart-line"><div><b>${p.name}</b><small>${money(p.price)} each${shipTag}</small><div class="qty-controls"><button onclick="changeQty('${id}',-1)">−</button><span>${q}</span><button onclick="changeQty('${id}',1)">+</button></div></div><b>${money(p.price * q)}</b></div>`;
  }).join('');

  const freeBanner = calc.isFree
    ? `<div style="margin-top:12px;padding:9px 12px;border-radius:8px;background:#ecfdf5;border:1px solid #86efac;color:#166534;font-size:12.5px;font-weight:600;">✓ ${calc.freeReason}</div>`
    : (calc.remainingForFree > 0
        ? `<div style="margin-top:12px;padding:9px 12px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;font-size:12.5px;font-weight:600;">Add <b>${money(calc.remainingForFree)}</b> more for FREE Shipping!</div>`
        : '');

  const summaryHtml = `
    ${freeBanner}
    <div style="margin-top:10px;padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;line-height:1.7;">
      <div style="display:flex;justify-content:space-between;"><span>Items Subtotal</span><b>${money(calc.subtotal)}</b></div>
      <div style="display:flex;justify-content:space-between;">
        <span>Shipping</span>
        <b style="color:${calc.isFree ? '#15803d' : '#0f172a'};">${calc.isFree ? 'FREE' : money(calc.totalShipping)}</b>
      </div>
      ${!calc.isFree ? `<div style="font-size:11.5px;color:#64748b;">${calc.zoneLabel}</div>` : ''}
    </div>`;

  $('#cartItems').innerHTML = itemsHtml + summaryHtml;
}

function openCart() { $('#cartDrawer').classList.add('open'); $('#overlay').classList.add('show'); document.body.style.overflow = 'hidden'; }
function closeCart() { $('#cartDrawer').classList.remove('open'); $('#overlay').classList.remove('show'); document.body.style.overflow = ''; }
function showToast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(window.toastTimer); window.toastTimer = setTimeout(() => t.classList.remove('show'), 2300); }

$('#filterRow')?.addEventListener('click', e => { const b = e.target.closest('[data-filter]'); if (b) setCategory(b.dataset.filter); });
document.querySelectorAll('.category-card').forEach(a => a.addEventListener('click', () => setCategory(a.dataset.category)));
$('#productSearch')?.addEventListener('input', debounce(() => {
  visibleCount = PRODUCTS_PER_PAGE;
  renderProducts();
}, 150));
$('#sortProducts')?.addEventListener('change', () => {
  visibleCount = PRODUCTS_PER_PAGE;
  renderProducts();
});
$('#searchJump')?.addEventListener('click', () => { $('#shop').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#productSearch').focus(), 450); });
$('#cartOpen')?.addEventListener('click', openCart);
$('#cartClose')?.addEventListener('click', closeCart);
$('#overlay')?.addEventListener('click', closeCart);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeCart();
    if (!$('#productModal')?.hidden) closeProductModal();
    const waBox = document.getElementById('waWidgetBox');
    if (waBox && !waBox.hidden) waBox.hidden = true;
  }
});
$('#cPin')?.addEventListener('input', renderCart);

// RAZORPAY CHECKOUT
$('#demoCheckout')?.addEventListener('click', async () => {
  if (!Object.keys(cart).length) return showToast('Your bag is empty');

  const checkoutForm = $('#checkoutForm');
  if (checkoutForm.style.display === 'none') {
    checkoutForm.style.display = 'flex';
    $('#demoCheckout').innerHTML = 'Proceed to Pay <span>↗</span>';
    return;
  }

  const cName = $('#cName').value.trim();
  const cPhone = $('#cPhone').value.trim();
  const cEmail = $('#cEmail').value.trim();
  const cAddress = $('#cAddress').value.trim();
  const cPin = $('#cPin').value.trim();

  if (!cName || !cPhone || !cEmail || !cAddress || !cPin) {
    return showToast('Please fill all delivery details');
  }

  const btn = $('#demoCheckout');
  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = 'Opening Razorpay...';

  try {
    const calc = calculateCartTotals();
    const totalAmount = calc.grandTotal;
    const cleanPhone = cPhone.replace(/\D/g, '');

    const options = {
      key: window.RAZORPAY_KEY_ID,
      amount: totalAmount * 100,
      currency: "INR",
      name: 'Hexa Computronics',
      description: 'IT Hardware & Solutions',
      prefill: { name: cName, email: cEmail, contact: cleanPhone },
      handler: async function (res) {
        showToast('Saving your order...');
        try {
          const sb = getSupabase();
          if (sb) {
            await sb.from('orders').insert([{
              razorpay_payment_id: res.razorpay_payment_id,
              customer_name: cName,
              customer_phone: cleanPhone,
              customer_email: cEmail,
              delivery_address: cAddress,
              pincode: cPin,
              amount: totalAmount,
              status: 'paid',
              items: cart
            }]);
          }

          let itemsText = Object.entries(cart).map(([id, q]) => {
            let p = products.find(x => String(x.id) === String(id));
            return `${p.name} (Qty: ${q}) = ₹${p.price * q}`;
          }).join('\n');

          await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
              access_key: '86a543d1-069e-4187-b2e1-f43488b49ca7',
              subject: `🎉 New Online Order from ${cName} (₹${totalAmount})`,
              from_name: 'Hexa Computronics Orders',
              email: cEmail,
              message: `New Order Received!\n\nCustomer Details:\nName: ${cName}\nPhone: ${cleanPhone}\nEmail: ${cEmail}\nAddress: ${cAddress} - ${cPin}\nPayment ID: ${res.razorpay_payment_id}\n\nItems Ordered:\n${itemsText}\n\nSubtotal: ₹${calc.subtotal}\nShipping: ${calc.isFree ? 'FREE' : '₹' + calc.totalShipping + ' (' + calc.zoneLabel + ')'}\nTotal Paid: ₹${totalAmount}`
            })
          });

          try {
            await fetch(`${window.HEXA_SUPABASE_URL}/functions/v1/send-receipt`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${window.HEXA_SUPABASE_ANON_KEY}` },
              body: JSON.stringify({ email: cEmail, name: cName, amount: totalAmount, orderId: res.razorpay_payment_id, items: itemsText })
            });
          } catch (e) {}

          let successImages = Object.keys(cart).map(id => {
            let p = products.find(x => String(x.id) === String(id));
            const imgUrl = p.img || 'cctv-security.svg';
            return `<img src="${imgUrl}" alt="${p.name}" loading="lazy">`;
          }).join('');
          $('#successItems').innerHTML = successImages;

          $('#successOverlay').querySelector('h2').innerText = "Thank you for your order!";
          $('#successOverlay').querySelector('p').innerText = "Your payment was successful and the receipt has been sent to your email. We will begin processing your order shortly.";
          $('#successOverlay').classList.add('show');

        } catch (e) { console.error('Order save error:', e); }

        cart = {}; renderCart();
        $('#checkoutForm').style.display = 'none';
        $('#cName').value = ''; $('#cPhone').value = ''; $('#cEmail').value = ''; $('#cAddress').value = ''; $('#cPin').value = '';
        $('#demoCheckout').innerHTML = 'Pay Online';
        closeCart();
      },
      theme: { color: '#0f172a' }
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (res) { showToast('Payment failed: ' + res.error.description); });
    rzp.open();

  } catch (err) {
    console.error(err); showToast('Checkout error: ' + err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = originalText;
  }
});

// COD (CASH ON DELIVERY) CHECKOUT LOGIC
$('#codCheckout')?.addEventListener('click', async () => {
  if (!Object.keys(cart).length) return showToast('Your bag is empty');

  const checkoutForm = $('#checkoutForm');
  if (checkoutForm.style.display === 'none') {
    checkoutForm.style.display = 'flex';
    $('#codCheckout').innerHTML = 'Confirm COD Order <span>✓</span>';

    const codTerms = $('#codTermsText');
    if (codTerms) {
      codTerms.innerText = "All India COD Available! A fully adjustable advance of ₹500 is required to process the order. Details will be shared post-confirmation.";
      codTerms.style.display = 'block';
    }
    return;
  }

  const cName = $('#cName').value.trim();
  const cPhone = $('#cPhone').value.trim();
  const cEmail = $('#cEmail').value.trim();
  const cAddress = $('#cAddress').value.trim();
  const cPin = $('#cPin').value.trim();

  if (!cName || !cPhone || !cEmail || !cAddress || !cPin) {
    return showToast('Please fill all delivery details');
  }

  const btn = $('#codCheckout');
  btn.disabled = true;
  btn.innerHTML = 'Processing...';
  $('#demoCheckout').disabled = true;

  try {
    const calc = calculateCartTotals();
    const totalAmount = calc.grandTotal;
    const cleanPhone = cPhone.replace(/\D/g, '');
    const codOrderId = 'COD_' + Date.now();

    showToast('Saving your COD request...');

    const sb = getSupabase();
    if (sb) {
      await sb.from('orders').insert([{
        razorpay_payment_id: codOrderId,
        customer_name: cName,
        customer_phone: cleanPhone,
        customer_email: cEmail,
        delivery_address: cAddress,
        pincode: cPin,
        amount: totalAmount,
        status: 'cod_pending',
        items: cart
      }]);
    }

    let itemsText = Object.entries(cart).map(([id, q]) => {
      let p = products.find(x => String(x.id) === String(id));
      return `${p.name} (Qty: ${q}) = ₹${p.price * q}`;
    }).join('\n');

    await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        access_key: '86a543d1-069e-4187-b2e1-f43488b49ca7',
        subject: `📦 Action Required: Collect ₹500 Advance for COD Order (${cName})`,
        from_name: 'Hexa Computronics Orders',
        email: cEmail,
        message: `New COD Request Received!\n\nCustomer Details:\nName: ${cName}\nPhone: ${cleanPhone}\nEmail: ${cEmail}\nAddress: ${cAddress} - ${cPin}\nOrder ID: ${codOrderId}\n\nItems Ordered:\n${itemsText}\n\nSubtotal: ₹${calc.subtotal}\nShipping: ${calc.isFree ? 'FREE' : '₹' + calc.totalShipping + ' (' + calc.zoneLabel + ')'}\nTotal Bill: ₹${totalAmount}\n\n📌 ACTION REQUIRED: Please contact the customer on WhatsApp to collect the ₹500 advance payment to confirm and process this order.`
      })
    });

    let successImages = Object.keys(cart).map(id => {
      let p = products.find(x => String(x.id) === String(id));
      const imgUrl = p.img || 'cctv-security.svg';
      return `<img src="${imgUrl}" alt="${p.name}" loading="lazy">`;
    }).join('');

    $('#successItems').innerHTML = successImages;
    $('#successOverlay').querySelector('h2').innerText = "Order Request Received!";
    $('#successOverlay').querySelector('p').innerText = "Your COD order is pending confirmation. Our team will contact you on WhatsApp shortly for the ₹500 advance payment to dispatch your item.";
    $('#successOverlay').classList.add('show');

    cart = {}; renderCart();
    $('#checkoutForm').style.display = 'none';
    $('#cName').value = ''; $('#cPhone').value = ''; $('#cEmail').value = ''; $('#cAddress').value = ''; $('#cPin').value = '';
    if ($('#codTermsText')) $('#codTermsText').style.display = 'none';
    closeCart();

  } catch (err) {
    console.error(err); showToast('Order error: ' + err.message);
  } finally {
    btn.disabled = false; btn.innerHTML = 'COD (Cash)';
    $('#demoCheckout').disabled = false;
  }
});

window.closeSuccess = function () {
  $('#successOverlay').classList.remove('show');
};

$('#menuToggle')?.addEventListener('click', () => {
  const open = $('#mainNav').classList.toggle('open');
  $('#menuToggle').setAttribute('aria-expanded', String(open));
  $('#menuToggle').setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});
function closeMobileMenu() {
  $('#mainNav')?.classList.remove('open');
  $('#menuToggle')?.setAttribute('aria-expanded', 'false');
  $('#menuToggle')?.setAttribute('aria-label', 'Open menu');
}
document.querySelectorAll('#mainNav a').forEach(a => a.addEventListener('click', closeMobileMenu));
window.addEventListener('resize', () => { if (window.innerWidth > 760) closeMobileMenu(); });

$('#enquiryForm')?.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.currentTarget;
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const phone = String(data.get('phone') || '').trim();
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) { $('#formMessage').textContent = 'Please enter a valid phone number (10–13 digits).'; return; }
  const requirement = String(data.get('requirement') || 'Product enquiry');
  const message = String(data.get('message') || '').trim();
  const text = `Hello Hexa Computronics, I would like to make an enquiry.\n\nName: ${name}\nPhone: ${phone}\nRequirement: ${requirement}\nDetails: ${message || 'Not provided'}\n\nPlease contact me.`;
  const url = 'https://wa.me/918400702268?text=' + encodeURIComponent(text);
  $('#formMessage').textContent = 'Opening WhatsApp with your enquiry. Review the message and press Send to submit it.';
  const opened = window.open(url, '_blank', 'noopener,noreferrer');
  if (!opened) window.location.href = url;
});

function showEnquiryStatus(message, type = 'info') {
  const status = document.getElementById('formMessage');
  if (!status) return;
  const palettes = {
    success: { bg: '#e8f7ed', border: '#1f9d55', color: '#14532d' },
    error: { bg: '#fff0f0', border: '#dc2626', color: '#991b1b' },
    info: { bg: '#eef6ff', border: '#2563eb', color: '#1e40af' }
  };
  const p = palettes[type] || palettes.info;
  status.textContent = message;
  status.style.display = 'block';
  status.style.width = '100%';
  status.style.boxSizing = 'border-box';
  status.style.margin = '14px 0 0';
  status.style.padding = '14px 16px';
  status.style.border = '1px solid ' + p.border;
  status.style.borderLeft = '5px solid ' + p.border;
  status.style.borderRadius = '10px';
  status.style.background = p.bg;
  status.style.color = p.color;
  status.style.fontSize = '16px';
  status.style.fontWeight = '600';
  status.style.lineHeight = '1.55';
  status.style.textAlign = 'left';
  status.style.whiteSpace = 'normal';
  status.style.boxShadow = '0 3px 12px rgba(0,0,0,.06)';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
}

async function sendEmailEnquiry(event) {
  if (event) { event.preventDefault(); event.stopPropagation(); }
  const form = document.getElementById('enquiryForm');
  const button = document.getElementById('emailEnquiry');
  const status = document.getElementById('formMessage');
  if (!form || !button || !status) { alert('Enquiry form is unavailable. Please refresh the page.'); return; }
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim();
  const phone = String(data.get('phone') || '').trim();
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) { status.textContent = 'Please enter a valid phone number (10–13 digits).'; return; }
  const requirement = String(data.get('requirement') || 'Product enquiry');
  const message = String(data.get('message') || '').trim() || 'Not provided';
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Sending...';
  showEnquiryStatus('Sending your enquiry securely...', 'info');
  try {
    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        access_key: '86a543d1-069e-4187-b2e1-f43488b49ca7',
        subject: `Website enquiry: ${requirement}`,
        from_name: 'Hexa Computronics Website',
        name, phone, requirement, message
      })
    });
    const result = await response.json();
    if (!response.ok || result.success !== true) {
      throw new Error(result.message || 'The email service could not accept this enquiry.');
    }
    showEnquiryStatus('✓ Enquiry sent successfully! Thank you for contacting Hexa Computronics. Our team will contact you soon.', 'success');
    form.reset();
  } catch (error) {
    showEnquiryStatus('✕ Email could not be sent. Please try again or contact us on WhatsApp. ' + (error.message || ''), 'error');
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}
window.sendEmailEnquiry = sendEmailEnquiry;
document.getElementById('emailEnquiry')?.addEventListener('click', sendEmailEnquiry);
if ($('#year')) $('#year').textContent = new Date().getFullYear();

// OPTIMIZED LIVE ADMIN PANEL DATABASE FETCH (With Session Cache + Full Modal Data)
async function loadSupabaseProducts() {
  // 1. Instant render from sessionStorage cache if fresh
  try {
    const cachedRaw = sessionStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && Array.isArray(cached.items) && (Date.now() - cached.ts < CACHE_TTL)) {
        products = cached.items;
        renderProducts();
        renderCart();
      }
    }
  } catch (e) {}

  // 2. Fetch fresh data from Supabase (only required columns)
  try {
    const sb = getSupabase();
    if (!sb) return;
    const { data, error } = await sb
      .from('products')
      .select('id,name,category,selling_price,regular_price,shipping_charge,free_shipping,features,model,brand,images,description,video_url')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    if (error) throw error;
    if (data && data.length) {
      products = data.map(p => ({
        id: p.id,
        name: p.name,
        cat: p.category || 'Other',
        price: Number(p.selling_price || 0),
        regularPrice: Number(p.regular_price || 0),
        shipping: Number(p.shipping_charge || 0),
        freeShipping: Boolean(p.free_shipping),
        spec: (p.features || []).join(' · ') || p.model || p.brand || '',
        tag: p.brand || 'Available',
        img: (p.images || [])[0] || 'technology-placeholder.svg',
        images: (p.images && p.images.length) ? p.images : ['technology-placeholder.svg'],
        description: p.description || '',
        features: p.features || [],
        videoUrl: p.video_url || null
      }));
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), items: products }));
      } catch (e) {}
      renderProducts();
      renderCart();
    } else {
      products = [];
      renderProducts();
      renderCart();
    }
  } catch (err) {
    console.warn('Live catalogue could not load; showing preview catalogue.', err);
  }
}

loadSupabaseProducts();
renderProducts();
renderCart();

// HELPER: BUILD PRE-FILLED WHATSAPP URL FOR ANY PRODUCT
function buildProductWhatsAppUrl(item) {
  const shipLabel = item.freeShipping
    ? 'Free Shipping'
    : `+ ${money(Number(item.shipping) > 0 ? item.shipping : SHIPPING_CONFIG.DEFAULT_PRODUCT_SHIPPING)} Shipping`;
  const specText = item.spec ? `\n*Specs:* ${item.spec}` : '';
  const text = `Hello Hexa Computronics, I want to enquire about this product:\n\n*Product:* ${item.name}\n*Category:* ${item.cat}\n*Price:* ${money(item.price)} (${shipLabel})${specText}\n\nPlease share availability and best offer.`;
  return 'https://wa.me/918400702268?text=' + encodeURIComponent(text);
}

// CAROUSEL & MODAL SCRIPT (Zero Extra DB Calls — Opens Instantly)
let currentImageIndex = 0;
let productImages = [];

function getEmbedUrl(url) {
  if (!url) return null;
  const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([^&\n?\#]+)/);
  if (ytMatch && ytMatch[1]) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?([0-9]+)/);
  if (vimeoMatch && vimeoMatch[1]) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  return url;
}

window.openProductModal = function (id) {
  const item = products.find(p => String(p.id) === String(id));
  if (!item) return;

  currentImageIndex = 0;
  productImages = (item.images && item.images.length) ? item.images : [item.img];
  const videoUrl = item.videoUrl || null;
  const fullDesc = item.description || item.spec || '';
  const features = item.features || [];
  const regPrice = item.regularPrice > item.price ? item.regularPrice : null;
  const isFreeShip = Boolean(item.freeShipping);
  const shipCharge = Number(item.shipping || 0);

  $('#modalCat').textContent = item.cat;
  $('#modalTitle').textContent = item.name;

  let priceHtml = money(item.price);
  if (regPrice) priceHtml += `<del>${money(regPrice)}</del>`;
  const shipNote = isFreeShip
    ? `<span style="display:inline-block;margin-left:10px;font-size:12px;font-weight:700;color:#15803d;background:#dcfce7;padding:3px 9px;border-radius:999px;vertical-align:middle;">Free Shipping</span>`
    : `<span style="display:inline-block;margin-left:10px;font-size:12px;font-weight:600;color:#475569;vertical-align:middle;">+ ${money(shipCharge > 0 ? shipCharge : SHIPPING_CONFIG.DEFAULT_PRODUCT_SHIPPING)} shipping</span>`;
  $('#modalPrice').innerHTML = priceHtml + shipNote;

  $('#modalDesc').textContent = fullDesc;
  $('#modalFeatures').innerHTML = features.length ? features.map(f => `<li>${f}</li>`).join('') : '';

  $('#modalAddToCart').onclick = () => {
    addToCart(item.id);
    closeProductModal();
  };

  const modalWaBtn = $('#modalWhatsAppBtn');
  if (modalWaBtn) {
    modalWaBtn.href = buildProductWhatsAppUrl(item);
  }

  const thumbsContainer = $('#modalThumbnails');
  let thumbsHtml = productImages.map((img, idx) =>
    `<img src="${img}" decoding="async" class="thumb-img ${idx === 0 ? 'active' : ''}" onclick="setCarouselIndex(${idx})">`
  ).join('');

  if (videoUrl) {
    $('#modalVideoPlayer').src = getEmbedUrl(videoUrl);
    thumbsHtml += `<div class="video-btn-thumb" onclick="showVideo()" title="Play Video">▶</div>`;
  } else {
    $('#modalVideoPlayer').src = '';
  }

  thumbsContainer.innerHTML = thumbsHtml;
  setCarouselIndex(0);

  $('#productModal').hidden = false;
  document.body.style.overflow = 'hidden';
};

window.closeProductModal = function () {
  $('#productModal').hidden = true;
  document.body.style.overflow = '';
  $('#modalVideoPlayer').src = '';
};

window.setCarouselIndex = function (index) {
  if (index < 0) index = productImages.length - 1;
  if (index >= productImages.length) index = 0;
  currentImageIndex = index;

  $('#modalVideoWrap').hidden = true;
  $('.carousel-main').style.display = 'flex';

  $('#modalMainImage').src = productImages[currentImageIndex];

  document.querySelectorAll('.thumb-img').forEach((el, idx) => {
    el.classList.toggle('active', idx === currentImageIndex);
  });
  const vidThumb = $('.video-btn-thumb');
  if (vidThumb) vidThumb.classList.remove('active');
};

window.showVideo = function () {
  $('.carousel-main').style.display = 'none';
  $('#modalVideoWrap').hidden = false;

  document.querySelectorAll('.thumb-img').forEach(el => el.classList.remove('active'));
  $('.video-btn-thumb')?.classList.add('active');
};

// ==========================================
// SMART WHATSAPP PRODUCT ASSISTANT LOGIC
// ==========================================
(function() {
  let waSelectedCat = 'All';

  function renderWaWidget() {
    const catsWrap = document.getElementById('waWidgetCats');
    const listWrap = document.getElementById('waWidgetList');
    const searchInput = document.getElementById('waWidgetSearch');
    if (!catsWrap || !listWrap) return;

    const uniqueCats = ['All', ...new Set(products.map(p => p.cat).filter(Boolean))];
    if (!uniqueCats.includes(waSelectedCat)) waSelectedCat = 'All';

    catsWrap.innerHTML = uniqueCats.map(cat => {
      const cnt = cat === 'All' ? products.length : products.filter(p => p.cat === cat).length;
      return `<button type="button" class="wa-cat-chip ${waSelectedCat === cat ? 'active' : ''}" data-wa-cat="${cat}">${cat} (${cnt})</button>`;
    }).join('');

    const q = (searchInput?.value || '').trim().toLowerCase();
    const filtered = products.filter(p =>
      (waSelectedCat === 'All' || p.cat === waSelectedCat) &&
      (`${p.name} ${p.cat} ${p.spec}`).toLowerCase().includes(q)
    );

    if (!filtered.length) {
      listWrap.innerHTML = '<div style="text-align:center; padding:24px 12px; color:#64748b; font-size:12.5px;">Koi matching product nahi mila. Neeche button se direct WhatsApp par poochein!</div>';
      return;
    }

    listWrap.innerHTML = filtered.map(p => {
      const waUrl = buildProductWhatsAppUrl(p);
      const freeTag = p.freeShipping ? '<span style="color:#15803d; font-size:10px; font-weight:700; margin-left:4px;">· Free Ship</span>' : '';
      return `
        <div class="wa-item-card">
          <img class="wa-item-img" src="${p.img}" alt="${p.name}" loading="lazy" onerror="this.onerror=null;this.src='technology-placeholder.svg';">
          <div class="wa-item-body">
            <div class="wa-item-cat">${p.cat}</div>
            <div class="wa-item-name" title="${p.name}">${p.name}</div>
            <div class="wa-item-spec" title="${p.spec}">${p.spec}</div>
            <div class="wa-item-bottom">
              <span class="wa-item-price">${money(p.price)}${freeTag}</span>
              <div class="wa-item-actions">
                <button type="button" class="wa-btn-detail" data-wa-detail="${p.id}">Details</button>
                <a class="wa-btn-chat" href="${waUrl}" target="_blank" rel="noopener">WhatsApp ↗</a>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  window.refreshWaWidget = renderWaWidget;

  document.addEventListener('DOMContentLoaded', () => {
    const floatBtn = document.getElementById('waFloatBtn');
    const box = document.getElementById('waWidgetBox');
    const closeBtn = document.getElementById('waWidgetClose');
    const catsWrap = document.getElementById('waWidgetCats');
    const listWrap = document.getElementById('waWidgetList');
    const searchInput = document.getElementById('waWidgetSearch');

    floatBtn?.addEventListener('click', () => {
      if (!box) return;
      const willOpen = box.hidden;
      box.hidden = !willOpen;
      if (willOpen) {
        const badge = floatBtn.querySelector('.wa-float-badge');
        if (badge) badge.style.display = 'none';
        renderWaWidget();
      }
    });

    closeBtn?.addEventListener('click', () => {
      if (box) box.hidden = true;
    });

    catsWrap?.addEventListener('click', e => {
      const chip = e.target.closest('[data-wa-cat]');
      if (!chip) return;
      waSelectedCat = chip.dataset.waCat;
      renderWaWidget();
    });

    searchInput?.addEventListener('input', debounce(renderWaWidget, 120));

    listWrap?.addEventListener('click', e => {
      const detailBtn = e.target.closest('[data-wa-detail]');
      if (!detailBtn) return;
      if (box) box.hidden = true;
      window.openProductModal(detailBtn.dataset.waDetail);
    });

    renderWaWidget();
  });
})();

document.addEventListener('DOMContentLoaded', () => {
  $('#closeModal')?.addEventListener('click', closeProductModal);
  $('#carouselPrev')?.addEventListener('click', () => setCarouselIndex(currentImageIndex - 1));
  $('#carouselNext')?.addEventListener('click', () => setCarouselIndex(currentImageIndex + 1));

  const modal = document.getElementById('productModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeProductModal();
    });
  }
});
