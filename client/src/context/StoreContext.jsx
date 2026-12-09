import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const StoreContext = createContext();

const USER_KEY = 'modimal_user';
const TOKEN_KEY = 'modimal_token';
const CART_KEY = 'modimal_cart';
const WISHLIST_KEY = 'modimal_wishlist';

const getStoredUser = () => {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getMaxStock = (item) => {
  const rawStock = item?.stock ?? item?.countInStock ?? item?.maxStock;
  const parsed = Number(rawStock);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Infinity;
};

export const StoreProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(() =>
    localStorage.getItem(TOKEN_KEY) ? getStoredUser() : null
  );
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(localStorage.getItem(TOKEN_KEY))
  );

  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  });
  const [wishlist, setWishlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(WISHLIST_KEY)) || [];
    } catch {
      return [];
    }
  });
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist]);

  useEffect(() => {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  }, [user]);

  useEffect(() => {
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    let active = true;
    setAuthLoading(true);

    api
      .get('/auth/me')
      .then((res) => {
        if (!active) return;
        const freshUser = res.data?.data || res.data?.user || res.data;
        if (freshUser && typeof freshUser === 'object') {
          setUser((prev) => ({ ...(prev || {}), ...freshUser }));
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err?.response?.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
          localStorage.removeItem(CART_KEY);
          localStorage.removeItem(WISHLIST_KEY);
          setToken('');
          setUser(null);
          setCart([]);
          setWishlist([]);
          setIsCartOpen(false);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  const loginSuccess = ({ token: newToken, user: newUser }) => {
    if (newToken) {
      localStorage.setItem(TOKEN_KEY, newToken);
      setToken(newToken);
    }
    if (newUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(newUser));
      setUser(newUser);
    }
    setAuthLoading(false);
  };

  const updateUser = (updates) => {
    setUser((prev) => {
      const next = { ...(prev || {}), ...updates };
      localStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(CART_KEY);
    localStorage.removeItem(WISHLIST_KEY);
    setToken('');
    setUser(null);
    setCart([]);
    setWishlist([]);
    setIsCartOpen(false);
    setAuthLoading(false);
  };

  const addToCart = (item) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) =>
          i.type === item.type &&
          i.productId === item.productId &&
          i.bundleId === item.bundleId &&
          i.size === item.size
      );

      const maxStock = getMaxStock(item);
      const addQty = item.quantity || 1;

      if (idx > -1) {
        const updated = [...prev];
        const currentStock = getMaxStock({ ...updated[idx], ...item });
        const nextQty = Math.min(updated[idx].quantity + addQty, currentStock);
        updated[idx] = {
          ...updated[idx],
          stock: Number.isFinite(currentStock) ? currentStock : updated[idx].stock,
          quantity: nextQty,
        };
        return updated;
      }

      return [
        ...prev,
        {
          ...item,
          stock: Number.isFinite(maxStock) ? maxStock : item.stock,
          quantity: Math.min(addQty, maxStock),
        },
      ];
    });
    setIsCartOpen(true);
  };

  const updateCartQty = (index, delta) => {
    setCart((prev) =>
      prev
        .map((item, idx) => {
          if (idx !== index) return item;
          const maxStock = getMaxStock(item);
          const nextQty = Math.min(item.quantity + delta, maxStock);
          return { ...item, quantity: nextQty };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const removeFromCart = (index) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  const clearCart = () => setCart([]);

  const toggleWishlist = (product) => {
    setWishlist((prev) => {
      const exists = prev.some((p) => p._id === product._id);
      return exists ? prev.filter((p) => p._id !== product._id) : [...prev, product];
    });
  };

  const isWishlisted = (id) => wishlist.some((p) => p._id === id);

  return (
    <StoreContext.Provider
      value={{
        user,
        token,
        authLoading,
        loginSuccess,
        updateUser,
        logout,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        wishlist,
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export const useStore = () => useContext(StoreContext);
