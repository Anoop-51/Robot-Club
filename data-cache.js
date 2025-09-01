/**
 * Data Cache Module
 * 
 * This module provides a simple caching mechanism for storing and retrieving data.
 * It uses localStorage with fallback options and auto-expiry of stale data.
 */
window.dataCache = (function() {
  // Cache configuration
  const CONFIG = {
    // Cache expiry in milliseconds (default: 1 hour)
    EXPIRY: 60 * 60 * 1000,
    // Prefix for all cache keys
    PREFIX: 'rc-cache-'
  };

  /**
   * Set an item in the cache
   * @param {string} key - The cache key
   * @param {any} data - The data to cache
   * @param {number} [expiry] - Optional custom expiry in ms
   */
  function set(key, data, expiry = CONFIG.EXPIRY) {
    try {
      const cacheItem = {
        data,
        timestamp: Date.now(),
        expiry: expiry
      };
      localStorage.setItem(CONFIG.PREFIX + key, JSON.stringify(cacheItem));
      return true;
    } catch (error) {
      console.warn('Failed to cache data:', error);
      return false;
    }
  }

  /**
   * Get an item from the cache
   * @param {string} key - The cache key
   * @returns {any} The cached data or null if not found or expired
   */
  function get(key) {
    try {
      const cacheItem = JSON.parse(localStorage.getItem(CONFIG.PREFIX + key));
      
      // Check if cache exists and is not expired
      if (cacheItem && cacheItem.timestamp) {
        const age = Date.now() - cacheItem.timestamp;
        if (age < cacheItem.expiry) {
          return cacheItem.data;
        } else {
          // Remove expired item
          localStorage.removeItem(CONFIG.PREFIX + key);
        }
      }
      
      return null;
    } catch (error) {
      console.warn('Failed to retrieve cached data:', error);
      return null;
    }
  }

  /**
   * Remove an item from the cache
   * @param {string} key - The cache key
   */
  function remove(key) {
    try {
      localStorage.removeItem(CONFIG.PREFIX + key);
      return true;
    } catch (error) {
      console.warn('Failed to remove cached data:', error);
      return false;
    }
  }

  /**
   * Clear all cached items
   */
  function clear() {
    try {
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith(CONFIG.PREFIX)) {
          localStorage.removeItem(key);
        }
      });
      return true;
    } catch (error) {
      console.warn('Failed to clear cache:', error);
      return false;
    }
  }

  /**
   * Get the age of a cached item in milliseconds
   * @param {string} key - The cache key
   * @returns {number|null} The age in ms or null if not found
   */
  function getAge(key) {
    try {
      const cacheItem = JSON.parse(localStorage.getItem(CONFIG.PREFIX + key));
      if (cacheItem && cacheItem.timestamp) {
        return Date.now() - cacheItem.timestamp;
      }
      return null;
    } catch (error) {
      console.warn('Failed to get cache age:', error);
      return null;
    }
  }

  // Public API
  return {
    set,
    get,
    remove,
    clear,
    getAge
  };
})();