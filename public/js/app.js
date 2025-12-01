(() => {
  let notificationTimeout;

  const notify = (message, isError = false) => {
    const container = document.getElementById('notification-container');
    if (!container) return;
    container.textContent = message;
    container.style.backgroundColor = isError ? '#f44336' : '#2ecc71';
    container.classList.add('show');
    clearTimeout(notificationTimeout);
    notificationTimeout = setTimeout(() => container.classList.remove('show'), 3000);
  };

  const fetchJSON = async (url, options = {}) => {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const isAuthEndpoint = url.includes('/auth/');
    if (res.status === 401 && !isAuthEndpoint) {
      notify('Please login first', true);
      window.location.href = '/account';
      return null;
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const validationMsg = Array.isArray(data.errors) && data.errors.length ? data.errors[0].msg : null;
      throw new Error(data.error || validationMsg || 'Request failed');
    }
    return data;
  };

  const setFormMessage = (msg, isError = true) => {
    const box = document.getElementById('form-message');
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.style.display = 'none';
      return;
    }
    box.textContent = msg;
    box.style.display = 'block';
    box.hidden = false;
    box.classList.toggle('error', isError);
    box.classList.toggle('success', !isError);
  };

  const passwordPattern = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
  const phonePattern = /^[0-9]{7,11}$/;

  const switchForm = (tab) => {
    const login = document.getElementById('loginForm');
    const signup = document.getElementById('signupForm');
    const buttons = document.querySelectorAll('.tab-btn');
    if (!login || !signup) return;
    if (tab === 'signup') {
      login.style.display = 'none';
      signup.style.display = 'block';
    } else {
      signup.style.display = 'none';
      login.style.display = 'block';
    }
    buttons.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    setFormMessage('', false);
    const box = document.getElementById('form-message');
    if (box) {
      box.hidden = true;
      box.style.display = 'none';
    }
  };

  window.toggleSignup = () => switchForm('signup');
  window.toggleLogin = () => switchForm('login');

  const updateCartBadge = (count) => {
    const badge = document.getElementById('item-count-badge');
    if (!badge) return;
    badge.textContent = count;
    badge.style.display = count > 0 ? 'flex' : 'none';
  };

  window.addProductToCart = async (productId, quantity = 1) => {
    try {
      const data = await fetchJSON('/api/cart', {
        method: 'POST',
        body: JSON.stringify({ product_id: Number(productId), quantity: Number(quantity) })
      });
      if (!data) return;
      notify('Added to cart');
      updateCartBadge(data.cart.items.reduce((acc, item) => acc + item.quantity, 0));
    } catch (err) {
      notify(err.message, true);
    }
  };

  window.loadCart = async () => {
    try {
      const data = await fetchJSON('/api/cart');
      if (!data) return;
      renderCart(data.cart);
      updateCartBadge(data.cart.items.reduce((acc, item) => acc + item.quantity, 0));
    } catch (err) {
      notify(err.message, true);
    }
  };

  const renderCart = (cart) => {
    const cartContent = document.getElementById('cart-content');
    const totalDisplay = document.getElementById('cart-total');
    if (!cartContent) return;
    if (!cart.items.length) {
      cartContent.innerHTML = '<p>Your cart is empty.</p>';
      if (totalDisplay) totalDisplay.textContent = '0.00 EGP';
      return;
    }

    const html = cart.items.map(item => `
      <div class="cart-item">
        <img src="/images/${(item.product_name || '').toLowerCase().includes('jacket') ? 'black jacket.jpg' : (item.product_name || '').toLowerCase().includes('polo') ? 'black polo.jpg' : (item.product_name || '').toLowerCase().includes('cargo') ? 'cargo.jpg' : (item.product_name || '').toLowerCase().includes('jean') ? 'jean.jpg' : 'white basic.jpg'}" alt="${item.product_name}" class="cart-item-image">
        <div class="cart-item-details">
          <p class="cart-item-name">${item.product_name}</p>
          <p class="cart-item-price">${Number(item.price).toFixed(2)} EGP</p>
          <div class="cart-controls">
            <button class="cart-btn-sm" data-action="dec" data-id="${item.cart_item_id}">-</button>
            <span class="cart-quantity">${item.quantity}</span>
            <button class="cart-btn-sm" data-action="inc" data-id="${item.cart_item_id}">+</button>
            <button class="cart-btn-remove" data-action="remove" data-id="${item.cart_item_id}">Remove</button>
          </div>
        </div>
        <p class="cart-item-subtotal">${Number(item.subtotal).toFixed(2)} EGP</p>
      </div>
    `).join('');

    cartContent.innerHTML = html;
    if (totalDisplay) {
      totalDisplay.textContent = `${cart.total_price.toFixed(2)} EGP`;
    }

    cartContent.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const id = Number(btn.dataset.id);
        const action = btn.dataset.action;
        const found = cart.items.find(i => i.cart_item_id === id);
        if (!found) return;
        if (action === 'remove') {
          await updateCartItem(id, 0);
        } else if (action === 'dec') {
          await updateCartItem(id, Math.max(0, found.quantity - 1));
        } else if (action === 'inc') {
          await updateCartItem(id, found.quantity + 1);
        }
      });
    });
  };

  const updateCartItem = async (itemId, quantity) => {
    try {
      const data = await fetchJSON(`/api/cart/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantity })
      });
      if (!data) return;
      renderCart(data.cart);
      updateCartBadge(data.cart.items.reduce((acc, item) => acc + item.quantity, 0));
    } catch (err) {
      notify(err.message, true);
    }
  };

  window.checkout = async () => {
    const shippingAdd = document.getElementById('shipping-add')?.value || '';
    const method = document.getElementById('payment-method')?.value || 'cash';
    try {
      await fetchJSON('/api/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({ shipping_add: shippingAdd, payment_method: method })
      });
      notify('Order placed!');
      await loadCart();
      window.location.href = '/orders';
    } catch (err) {
      notify(err.message, true);
    }
  };

  window.fetchOrders = async () => {
    const container = document.getElementById('orders-container');
    if (!container) return;
    try {
      const data = await fetchJSON('/api/orders');
      if (!data) return;
      if (!data.orders.length) {
        container.innerHTML = '<p>You do not have any orders yet.</p>';
        return;
      }
      const html = data.orders.map(order => `
        <div class="order-card" style="border:1px solid #eee; padding:15px; margin-bottom:15px; border-radius:8px;">
          <div style="display:flex; justify-content:space-between;">
            <div>
              <strong>Order #${order.order_id}</strong><br>
              <small>${new Date(order.order_date).toLocaleDateString()}</small>
            </div>
            <div>Total: ${Number(order.total_amount).toFixed(2)} EGP</div>
          </div>
          <div style="margin-top:10px;">
            ${order.items.map(i => `<div>${i.product_name} x ${i.quantity} @ ${Number(i.unit_price).toFixed(2)} EGP</div>`).join('')}
          </div>
        </div>
      `).join('');
      container.innerHTML = html;
    } catch (err) {
      notify(err.message, true);
      container.innerHTML = '<p>Could not load orders.</p>';
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const logoutLink = document.getElementById('logout-link');
    if (logoutLink) {
      logoutLink.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await fetchJSON('/api/auth/logout', { method: 'POST' });
          notify('Logged out');
          window.location.href = '/account';
        } catch (err) {
          notify(err.message, true);
        }
      });
    }

    const inlineLogout = document.getElementById('logout-link-inline');
    if (inlineLogout) {
      inlineLogout.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await fetchJSON('/api/auth/logout', { method: 'POST' });
          notify('Logged out');
          window.location.href = '/account';
        } catch (err) {
          notify(err.message, true);
        }
      });
    }

    if (window.__user) {
      const nameNode = document.getElementById('account-name');
      const loggedBox = document.getElementById('account-logged');
      if (nameNode) nameNode.textContent = window.__user.fname || window.__user.email;
      if (loggedBox) {
        loggedBox.hidden = false;
        loggedBox.style.display = 'block';
      }
      switchForm('login');
      // hide forms when already authenticated
      const loginFormEl = document.getElementById('loginForm');
      const signupFormEl = document.getElementById('signupForm');
      const tabs = document.querySelector('.form-tabs');
      if (loginFormEl) loginFormEl.style.display = 'none';
      if (signupFormEl) signupFormEl.style.display = 'none';
      if (tabs) tabs.style.display = 'none';
    }

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => switchForm(btn.dataset.tab));
    });

    // auth forms
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(loginForm);
        const payload = Object.fromEntries(formData.entries());
        payload.email = (payload.email || '').trim();
        payload.password = (payload.password || '').trim();
        if (!passwordPattern.test(payload.password)) {
          setFormMessage('Password must include numbers and letters (min 8 chars).');
          return;
        }
        try {
          await fetchJSON('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
          notify('Logged in!');
          setFormMessage('Login successful! Redirecting...', false);
          setTimeout(() => window.location.href = '/', 600);
        } catch (err) {
          setFormMessage(err.message, true);
        }
      });
    }

    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
      signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(signupForm);
        const payload = Object.fromEntries(formData.entries());
        payload.email = (payload.email || '').trim();
        payload.password = (payload.password || '').trim();
        if (!passwordPattern.test(payload.password)) {
          setFormMessage('Password must include numbers and letters (min 8 chars).');
          return;
        }
        if (payload.phone && !phonePattern.test(payload.phone.trim())) {
          setFormMessage('Phone must be 7-11 digits.');
          return;
        }
        payload.phone = payload.phone ? payload.phone.trim() : '';
        try {
          await fetchJSON('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
          notify('Account created! Redirecting...');
          setFormMessage('Account created! Redirecting...', false);
          setTimeout(() => window.location.href = '/', 600);
        } catch (err) {
          setFormMessage(err.message, true);
        }
      });
    }

    // add-to-cart buttons
    document.querySelectorAll('.add-cart').forEach(btn => {
      btn.addEventListener('click', () => {
        const qty = Number(btn.dataset.qty || 1) || 1;
        window.addProductToCart(btn.dataset.product, qty);
      });
    });

    // cart page
    if (document.getElementById('cart-content')) {
      loadCart();
      const checkoutBtn = document.getElementById('checkout-btn');
      if (checkoutBtn) {
        checkoutBtn.addEventListener('click', checkout);
      }
    } else {
      // Fetch badge count quietly without forcing auth redirect
      fetch('/api/cart', { credentials: 'include' })
        .then(res => res.status === 401 ? null : res.json())
        .then(data => {
          if (data?.cart) {
            updateCartBadge(data.cart.items.reduce((acc, item) => acc + item.quantity, 0));
          }
        })
        .catch(() => {});
    }
  });
})();
