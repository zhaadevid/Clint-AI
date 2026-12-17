import { useEffect, useState, useCallback, useMemo } from "react";

const STORAGE_KEY = "kasirpintar.v1";

/**
 * Seed data awal agar UI tidak kosong ketika pertama kali dibuka.
 * Nilai stok dan harga realistis untuk toko kelontong sederhana.
 */
const seedData = () => ({
  products: [
    {
      id: "p_001",
      name: "Kopi Susu Gula Aren",
      sku: "KSG-250",
      category: "Minuman",
      price: 18000,
      stock: 40,
      createdAt: Date.now(),
    },
    {
      id: "p_002",
      name: "Roti Bakar Cokelat",
      sku: "RBC-01",
      category: "Makanan",
      price: 15000,
      stock: 25,
      createdAt: Date.now(),
    },
    {
      id: "p_003",
      name: "Air Mineral 600ml",
      sku: "AM-600",
      category: "Minuman",
      price: 5000,
      stock: 120,
      createdAt: Date.now(),
    },
    {
      id: "p_004",
      name: "Nasi Goreng Spesial",
      sku: "NGS-01",
      category: "Makanan",
      price: 22000,
      stock: 15,
      createdAt: Date.now(),
    },
  ],
  transactions: [],
});

function readStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedData();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return seedData();
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    return seedData();
  }
}

function writeStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* abaikan bila storage penuh */
  }
}

// Singleton state sederhana dengan subscribers agar seluruh komponen tersinkron.
let state = readStorage();
const listeners = new Set();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      /* abaikan */
    }
  });
}

function setState(updater) {
  const next = typeof updater === "function" ? updater(state) : updater;
  state = { ...state, ...next };
  writeStorage(state);
  notify();
}

export function useStore() {
  const [, force] = useState(0);

  useEffect(() => {
    const listener = () => force((n) => n + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const addProduct = useCallback((product) => {
    setState((s) => ({
      products: [
        ...s.products,
        {
          ...product,
          id: product.id || `p_${Date.now().toString(36)}`,
          createdAt: Date.now(),
        },
      ],
    }));
  }, []);

  const updateProduct = useCallback((id, patch) => {
    setState((s) => ({
      products: s.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const deleteProduct = useCallback((id) => {
    setState((s) => ({
      products: s.products.filter((p) => p.id !== id),
    }));
  }, []);

  const recordTransaction = useCallback((items, meta = {}) => {
    if (!Array.isArray(items) || items.length === 0) return null;

    const subtotal = items.reduce(
      (sum, it) => sum + Number(it.price) * Number(it.qty),
      0,
    );
    const taxRate = Number(meta.taxRate ?? 0.1);
    const discount = Number(meta.discount ?? 0);
    const tax = Math.round((subtotal - discount) * taxRate);
    const total = Math.max(0, subtotal - discount + tax);

    const transaction = {
      id: `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
      items: items.map((it) => ({
        productId: it.productId,
        name: it.name,
        price: Number(it.price),
        qty: Number(it.qty),
      })),
      subtotal,
      discount,
      tax,
      total,
      paymentMethod: meta.paymentMethod || "Tunai",
      cashier: meta.cashier || "Kasir Utama",
    };

    setState((s) => {
      const nextProducts = s.products.map((p) => {
        const match = items.find((it) => it.productId === p.id);
        if (!match) return p;
        return { ...p, stock: Math.max(0, p.stock - Number(match.qty)) };
      });
      return {
        products: nextProducts,
        transactions: [transaction, ...s.transactions],
      };
    });

    return transaction;
  }, []);

  const deleteTransaction = useCallback((id) => {
    setState((s) => ({
      transactions: s.transactions.filter((t) => t.id !== id),
    }));
  }, []);

  const resetDemo = useCallback(() => {
    setState(seedData());
  }, []);

  const metrics = useMemo(() => buildMetrics(state), [state]);

  return {
    state,
    products: state.products,
    transactions: state.transactions,
    metrics,
    addProduct,
    updateProduct,
    deleteProduct,
    recordTransaction,
    deleteTransaction,
    resetDemo,
  };
}

function startOfDay(ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function buildMetrics({ products, transactions }) {
  const todayStart = startOfDay(Date.now());

  const todayTx = transactions.filter((t) => t.createdAt >= todayStart);
  const todayRevenue = todayTx.reduce((sum, t) => sum + t.total, 0);
  const todayCount = todayTx.length;

  const totalRevenue = transactions.reduce((sum, t) => sum + t.total, 0);
  const totalItemsSold = transactions.reduce(
    (sum, t) => sum + t.items.reduce((s, it) => s + it.qty, 0),
    0,
  );

  const lowStock = products
    .filter((p) => p.stock <= 10)
    .sort((a, b) => a.stock - b.stock)
    .slice(0, 5);

  const topProducts = (() => {
    const map = new Map();
    transactions.forEach((t) => {
      t.items.forEach((it) => {
        const key = it.productId;
        const prev = map.get(key) || {
          productId: key,
          name: it.name,
          qty: 0,
          revenue: 0,
        };
        prev.qty += it.qty;
        prev.revenue += it.price * it.qty;
        map.set(key, prev);
      });
    });
    return [...map.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);
  })();

  // 7 hari terakhir (termasuk hari ini)
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const start = d.getTime();
    const end = start + 24 * 60 * 60 * 1000;
    const dayTx = transactions.filter(
      (t) => t.createdAt >= start && t.createdAt < end,
    );
    const revenue = dayTx.reduce((s, t) => s + t.total, 0);
    const count = dayTx.length;
    const label = d.toLocaleDateString("id-ID", {
      weekday: "short",
      day: "2-digit",
    });
    days.push({ label, revenue, count, start });
  }

  return {
    todayRevenue,
    todayCount,
    totalRevenue,
    totalItemsSold,
    lowStock,
    topProducts,
    days,
    productCount: products.length,
    transactionCount: transactions.length,
  };
}

export const formatRupiah = (n) => {
  const value = Math.round(Number(n) || 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
};

export const formatNumber = (n) =>
  new Intl.NumberFormat("id-ID").format(Math.round(Number(n) || 0));

export const formatDateTime = (ts) =>
  new Date(ts).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export const formatDate = (ts) =>
  new Date(ts).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });